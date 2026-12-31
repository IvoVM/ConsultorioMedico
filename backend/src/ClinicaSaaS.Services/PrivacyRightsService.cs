using System.Text.Json;
using ClinicaSaaS.Domain;
using Microsoft.EntityFrameworkCore;

namespace ClinicaSaaS.Services;

public record PrivacySchedule(DateOnly[] Holidays, int? WhatsAppHistoryDays, int? ResolvedRequestDays)
{
    public DateTimeOffset? Cutoff(DateTimeOffset now, int? days) => days is > 0 and <= 36500 ? now.AddDays(-days.Value) : null;

    // Fixed Argentine national holidays. Configure movable, local and exceptional dates by year.
    private bool Holiday(DateOnly day) => Holidays.Contains(day) || (day.Month, day.Day) is
        (1, 1) or (3, 24) or (4, 2) or (5, 1) or (5, 25) or (6, 20) or (7, 9) or (12, 8) or (12, 25);

    public DateOnly Due(DateOnly start, PrivacyRequestKind kind)
    {
        if (kind == PrivacyRequestKind.Access) return start.AddDays(10);
        var day = start;
        for (var left = 5; left > 0;)
        {
            day = day.AddDays(1);
            if (day.DayOfWeek is not (DayOfWeek.Saturday or DayOfWeek.Sunday) && !Holiday(day)) left--;
        }
        return day;
    }
}

public class PrivacyRightsService(
    IConsentStore store, IClientStore clients, ICurrentUser actor, ITenantUserStore users, PrivacyService privacy,
    IAuditStore audit, TimeProvider clock, ITimeZoneProvider zone, PrivacySchedule schedule)
{
    private Guid UserId => actor.Id ?? throw new UnauthorizedException("Iniciá sesión para continuar.");
    private DateOnly Today => DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(clock.GetUtcNow(), zone.Zone).DateTime);

    public async Task<IReadOnlyList<PrivacyRequestDto>> ListAsync(bool staff, CancellationToken ct)
    {
        var id = UserId;
        var today = Today;
        var linked = clients.Clients;
        return await store.Requests.AsNoTracking().Where(r => staff || r.UserId == id)
            .OrderBy(r => r.AnsweredAt != null).ThenBy(r => r.Due).ThenByDescending(r => r.SubmittedAt)
            .Select(r => new PrivacyRequestDto(r.Id, r.Kind, r.State, r.Origin, r.Applicant, r.Detail, r.SubmittedAt,
                r.Due, r.AnsweredAt == null && r.Due < today, r.Response, r.AnsweredAt,
                staff && r.UserId != null && r.State == PrivacyRequestState.Reviewing
                    ? linked.Where(c => c.UserId == r.UserId).Select(c => (Guid?)c.Id).FirstOrDefault()
                    : null)).ToListAsync(ct);
    }

    private static string Required(string? text, int max)
    {
        if (string.IsNullOrWhiteSpace(text) || text.Trim().Length > max)
            throw new BusinessRuleException($"Completá el texto con un máximo de {max} caracteres.");
        return text.Trim();
    }

    public async Task CreateAsync(NewPrivacyRequest command, bool staff, CancellationToken ct)
    {
        if (!Enum.IsDefined(command.Kind)) throw new BusinessRuleException("Elegí un tipo de solicitud.");
        string applicant;
        if (staff)
        {
            if (command.Origin is not (PrivacyOrigin.Email or PrivacyOrigin.Reception))
                throw new BusinessRuleException("Indicá cómo llegó la solicitud.");
            applicant = Required(command.Applicant, 180);
        }
        else
        {
            PrivacyService.PatientOrigin(command.Origin);
            var account = await users.FindByIdAsync(UserId, ct) ?? throw new UnauthorizedException("Cuenta no disponible.");
            applicant = account.Name;
        }
        var received = staff ? command.Received ?? Today : Today;
        if (received > Today || received == DateOnly.MinValue) throw new BusinessRuleException("Revisá la fecha de recepción.");
        var row = new PrivacyRequest
        {
            Id = Guid.NewGuid(), UserId = staff ? null : UserId, Applicant = applicant,
            Kind = command.Kind, Origin = command.Origin, State = PrivacyRequestState.Pending,
            Detail = Required(command.Detail, 1000), SubmittedAt = received == Today ? clock.GetUtcNow() :
                new DateTimeOffset(TimeZoneInfo.ConvertTimeToUtc(received.ToDateTime(new TimeOnly(12, 0)), zone.Zone)),
            Due = schedule.Due(received, command.Kind)
        };
        store.AddRequest(row);
        // AuditStore saves the tracked case and the audit entry together. Never copy the free text into the log.
        await audit.RecordAsync(UserId, "solicitud", "Privacidad", row.Id.ToString(), command.Kind.ToString(), ct);
    }

    public async Task ReviewAsync(ReviewPrivacyRequest command, CancellationToken ct)
    {
        var row = await store.Requests.SingleOrDefaultAsync(r => r.Id == command.Id, ct)
            ?? throw new NotFoundException("Solicitud no encontrada.");
        if (row.AnsweredAt != null) throw new ConflictException("La solicitud ya fue respondida.");
        if (command.State == PrivacyRequestState.Reviewing && row.State == PrivacyRequestState.Pending)
        {
            if (!command.IdentityVerified) throw new BusinessRuleException("Verificá la identidad o representación antes de avanzar.");
            row.VerifiedAt = clock.GetUtcNow();
            row.VerifiedBy = UserId;
        }
        else if (command.State is PrivacyRequestState.Resolved or PrivacyRequestState.Rejected)
        {
            if (command.State == PrivacyRequestState.Resolved && row.VerifiedAt == null)
                throw new BusinessRuleException("Primero verificá la identidad del solicitante.");
            row.Response = Required(command.Response, 1000);
            row.AnsweredAt = clock.GetUtcNow();
            row.AnsweredBy = UserId;
        }
        else throw new ConflictException("La solicitud cambió. Actualizá la bandeja.");
        row.State = command.State;
        try
        {
            await audit.RecordAsync(UserId, "gestión de solicitud", "Privacidad", row.Id.ToString(), row.State.ToString(), ct);
        }
        catch (DbUpdateConcurrencyException) { throw new ConflictException("Otro administrador actualizó la solicitud."); }
    }

    public async Task<PrivacyNoticeDto> EditionAsync(string version, bool admin, CancellationToken ct)
    {
        if (!admin && !await store.Events.AnyAsync(e => e.UserId == UserId && e.Version == version, ct))
        {
            var client = await clients.GetByUserAsync(UserId, ct);
            var personal = store.Consents.Where(c => c.NoticeVersion == version);
            var canRead = client == null ? await personal.AnyAsync(c => c.RecordedBy == UserId, ct)
                : await personal.AnyAsync(c => c.RecordedBy == UserId || c.ClientId == client.Id ||
                    (c.ClientId == null && c.DocumentNumber == client.DocumentNumber), ct);
            if (!canRead) throw new NotFoundException("Versión no disponible en esta cuenta.");
        }
        var doc = await store.Editions.SingleOrDefaultAsync(d => d.Version == version, ct)
            ?? throw new NotFoundException("No existe una copia archivada de esta versión.");
        return JsonSerializer.Deserialize<PrivacyNoticeDto>(doc.Content)!;
    }

    public async Task<PrivacyDeskDto> DeskAsync(CancellationToken ct)
    {
        await privacy.NoticeAsync(ct);
        var documents = await store.Editions.OrderByDescending(d => d.ArchivedAt)
            .Select(d => new EditionDto(d.Version, d.ArchivedAt)).ToListAsync(ct);
        var reviews = await store.Reviews.OrderByDescending(x => x.At).ToListAsync(ct);
        var retention = Enum.GetValues<RetentionArea>().Select(area =>
        {
            var last = reviews.FirstOrDefault(x => x.Area == area);
            return new RetentionDto(area, Policy(area), last?.NextReview, last?.Evidence, last == null || last.NextReview <= Today);
        }).ToList();
        return new PrivacyDeskDto(await ListAsync(true, ct), documents, retention);
    }

    private string Rule(int? days) => schedule.Cutoff(clock.GetUtcNow(), days) == null
        ? "Sin borrado automático. Definí y documentá el plazo aplicable."
        : $"Depuración diaria a los {days} días.";

    private string Policy(RetentionArea area) => area switch
    {
        RetentionArea.ClinicalRecords => "Mínimo diez años desde la última actuación. Revisar custodia y disposición final. Sin borrado automático.",
        RetentionArea.Invoices => "Verificar plazos fiscales, obligaciones y reclamos abiertos antes de cualquier disposición.",
        RetentionArea.AccessLogs => "Revisar plazo, accesos autorizados, evidencia de integridad e incidentes abiertos.",
        RetentionArea.Backups => "Comprobar rotación, destino, restauración y reaplicación de bajas. Registrar evidencia del proveedor.",
        RetentionArea.Termination => "Antes del cierre, entregar y validar una copia íntegra. Revocar accesos y documentar destrucción o excepción autorizada.",
        RetentionArea.Permissions => "Historial de WhatsApp de cuentas sin permisos activos ni pedidos abiertos. " + Rule(schedule.WhatsAppHistoryDays),
        RetentionArea.RightsRequests => "Solicitudes respondidas, desde su resolución. " + Rule(schedule.ResolvedRequestDays),
        _ => throw new ArgumentOutOfRangeException(nameof(area))
    };

    public async Task RecordReviewAsync(ReviewRetention command, CancellationToken ct)
    {
        if (!Enum.IsDefined(command.Area) || command.NextReview <= Today)
            throw new BusinessRuleException("Elegí una categoría y una próxima revisión futura.");
        var row = new RetentionReview { Id = Guid.NewGuid(), By = UserId, Area = command.Area, At = clock.GetUtcNow(),
            Evidence = Required(command.Evidence, 600), NextReview = command.NextReview };
        store.AddReview(row);
        await audit.RecordAsync(UserId, "revisión de conservación", "Privacidad", row.Id.ToString(), row.Area.ToString(), ct);
    }
}
