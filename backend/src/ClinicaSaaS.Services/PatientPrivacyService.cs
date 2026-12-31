using System.Text.Json;
using System.Text.Json.Serialization;
using ClinicaSaaS.Domain;
using Microsoft.EntityFrameworkCore;

namespace ClinicaSaaS.Services;

// The patient's rights over their data (Ley 25.326, art. 14 to 16) from their own account: see what they agreed to,
// download everything the clinic keeps about them, and close the account. The clinical record and the invoices are
// not deleted: the law keeps the record for ten years (Ley 26.529, art. 18) and the invoices for the tax authority.
public class PatientPrivacyService(
    IClientStore clients,
    IUnitOfWork unitOfWork,
    IMedicalRecordStore records,
    IConsentStore consents,
    IAppointmentStore appointments,
    IBookingRequestStore requests,
    IWaitlistStore waitlist,
    ITenantUserStore users,
    IRefreshSessionStore sessions,
    ICurrentUser currentUser,
    IAuditStore audit,
    PrivacyService privacy,
    PrivacyRightsService rights,
    PhonePrivacySettings communications,
    IClinicSettingsStore settings,
    ScheduleService schedule,
    InvoiceService invoices,
    ClinicalService clinical,
    TimeProvider clock)
{
    private static readonly JsonSerializerOptions ExportJson = new(JsonSerializerDefaults.Web)
    {
        WriteIndented = true,
        Converters = { new JsonStringEnumConverter() }
    };

    // An appointment still to happen: closing the account would leave it with nobody to tell.
    private static readonly AppointmentStatus[] Upcoming =
        [AppointmentStatus.Booked, AppointmentStatus.CheckedIn, AppointmentStatus.InProgress, AppointmentStatus.Rescheduled];

    public async Task<PrivacyCenterDto> CenterAsync(CancellationToken ct)
    {
        var client = await clients.GetByUserAsync(UserId, ct);
        var given = await ConsentsOfAsync(client, ct);
        var notice = await privacy.NoticeAsync(ct);
        var events = await EventsAsync(ct);
        var accepted = await AcceptedTermsAsync(notice, ct);
        var version = communications.WhatsAppNoticeVersion(await settings.GetAsync(ct));
        var active = communications.WhatsAppReady && await users.Users.AnyAsync(u => u.Id == UserId &&
            u.WhatsAppPhone != null && u.WhatsAppNoticeVersion == version, ct);
        return new PrivacyCenterDto(notice.Version, accepted, given, events, await rights.ListAsync(false, ct), active);
    }

    private async Task<bool> AcceptedTermsAsync(PrivacyNoticeDto notice, CancellationToken ct)
    {
        var versions = consents.Events.Where(e => e.UserId == UserId && e.Action == PrivacyAction.TermsAccepted)
            .Select(e => e.Version);
        var editions = await consents.Editions.Where(d => versions.Contains(d.Version)).Select(d => d.Content).ToListAsync(ct);
        return editions.Any(json => JsonSerializer.Deserialize<PrivacyNoticeDto>(json)?.TermsVersion == notice.TermsVersion);
    }

    public async Task<PrivacyCenterDto> WithdrawAsync(WithdrawWhatsAppCommand command, CancellationToken ct)
    {
        await users.RevokeWhatsAppAsync(UserId, ct, PrivacyService.PatientOrigin(command.Origin));
        return await CenterAsync(ct);
    }

    private Task<List<PrivacyEventDto>> EventsAsync(CancellationToken ct) =>
        consents.Events.Where(e => e.UserId == UserId).OrderByDescending(e => e.At)
            .Select(e => new PrivacyEventDto(e.Action, e.Version, e.Origin, e.At, e.LastDigits)).ToListAsync(ct);

    public async Task<PrivacyCenterDto> AcceptAsync(AcceptPrivacyCommand command, CancellationToken ct)
    {
        await privacy.RequireCurrentAsync(command.PrivacyVersion, ct);
        var notice = await privacy.NoticeAsync(ct);
        PrivacyService.RequireTerms(notice, command.TermsAccepted, command.TermsVersion);
        var origin = PrivacyService.PatientOrigin(command.Origin);
        if (!await AcceptedTermsAsync(notice, ct)) await privacy.RecordTermsAsync(UserId, notice, origin, ct);
        return await CenterAsync(ct);
    }

    public async Task<FileDto> ExportAsync(CancellationToken ct)
    {
        var client = await clients.GetByUserAsync(UserId, ct);
        if (client is null) throw new ForbiddenException("Vinculá tu cuenta antes de descargar la ficha. También podés solicitar tus datos en recepción.");
        var file = await records.GetByClientAsync(client.Id, ct);
        var export = new
        {
            exportedAt = clock.GetUtcNow(),
            note = "La historia clínica completa se descarga en PDF desde Historia clínica.",
            profile = new
            {
                client.FirstName,
                client.LastName,
                client.DocumentNumber,
                birthDate = client.BirthDate.Year > 1 ? client.BirthDate : (DateOnly?)null,
                client.Phone,
                client.HistoryNumber
            },
            communications = await users.Users.Where(u => u.Id == UserId)
                .Select(u => new { u.VerifiedEmail, u.WhatsAppPhone, u.WhatsAppAcceptedAt, u.WhatsAppNoticeVersion })
                .SingleAsync(ct),
            administrativeFile = file is null ? null : new
            {
                file.HealthInsurance,
                file.MemberNumber,
                file.EmergencyContact,
                file.EmergencyPhone,
                file.EmergencyContactAgreedAt
            },
            consents = await ConsentsOfAsync(client, ct),
            privacyEvents = await EventsAsync(ct),
            privacyRequests = await rights.ListAsync(false, ct),
            appointments = await schedule.MineAsync(ct),
            requests = await schedule.MyRequestsAsync(ct),
            waitlist = await waitlist.Entries
                .Where(w => w.ClientId == client.Id)
                .Select(w => new { w.CreatedAt, Specialty = w.Specialty.Name, Location = w.Location.Name, w.Status })
                .ToListAsync(ct),
            invoices = await invoices.MineAsync(ct),
            clinicalRecordAccesses = await clinical.MyAccessesAsync(ct)
        };
        await audit.RecordAsync(currentUser.Id, "exportacion", "Paciente", client.Id.ToString(), null, ct);
        return new FileDto(JsonSerializer.SerializeToUtf8Bytes(export, ExportJson), "application/json", $"mis-datos-{client.DocumentNumber}.json");
    }

    // Closes the sign-in and deletes what only served the account: requests that never became an appointment and
    // the waitlist. The patient's file, appointments, record and invoices stay, as the law requires.
    public Task CloseAccountAsync(CloseAccountCommand command, CancellationToken ct) =>
        unitOfWork.InTransactionAsync(async () =>
        {
            var userId = currentUser.Id ?? throw new UnauthorizedException("La sesión expiró. Volvé a ingresar.");
            if (!await users.CheckPasswordAsync(userId, command.Password ?? "", ct))
                throw new BusinessRuleException("La contraseña no es correcta.");
            var owned = await clients.Clients.AsNoTracking().SingleOrDefaultAsync(c => c.UserId == userId, ct);
            if (owned == null)
            {
                var document = await PendingDocumentAsync(ct);
                var id = await clients.Clients.Where(c => c.DocumentNumber.ToUpper() == document)
                    .Select(c => (Guid?)c.Id).SingleOrDefaultAsync(ct);
                if (id is Guid pendingId)
                {
                    var pending = await clients.LockAsync(pendingId, ct);
                    if (pending.UserId == userId) throw new ConflictException("La cuenta cambió. Volvé a ingresar.");
                    if (pending.DocumentNumber.ToUpperInvariant() == document) pending.ClearActivation();
                }
                await requests.RemovePendingAsync(userId, ct);
                await users.CloseAsync(userId, ct);
                await sessions.RevokeUserAsync(userId, ct);
                await audit.RecordAsync(userId, "baja de cuenta sin vincular", "Paciente", null, null, ct);
                return true;
            }
            var client = await clients.LockAsync(owned.Id, ct);
            if (client.UserId != userId) throw new ConflictException("La cuenta cambió. Volvé a ingresar.");
            var now = clock.GetUtcNow();
            if (await appointments.Appointments.AnyAsync(a => a.ClientId == owned.Id && a.Start > now && Upcoming.Contains(a.Status), ct))
                throw new BusinessRuleException("Tenés turnos por venir. Cancelalos antes de cerrar la cuenta.");

            var removedRequests = await requests.RemoveOpenAsync(owned.Id, owned.DocumentNumber, ct);
            var removedWaitlist = await waitlist.RemoveForClientAsync(owned.Id, ct);
            client.ClearActivation();
            client.UserId = null;
            await clients.SaveAsync(ct);
            await users.CloseAsync(userId, ct);
            await sessions.RevokeUserAsync(userId, ct);
            await audit.RecordAsync(userId, "baja de cuenta", "Paciente", client.Id.ToString(), $"{removedRequests} solicitudes y {removedWaitlist} esperas borradas", ct);
            return true;
        }, ct);

    private async Task<List<ConsentDto>> ConsentsOfAsync(Client? client, CancellationToken ct) =>
        await (client == null ? consents.Consents.Where(c => c.RecordedBy == UserId)
            : consents.Consents.Where(c => c.ClientId == client.Id || c.RecordedBy == UserId || (c.ClientId == null && c.DocumentNumber == client.DocumentNumber)))
            .OrderByDescending(c => c.At)
            .Select(c => new ConsentDto(c.Kind, c.Channel, c.NoticeVersion, c.At))
            .ToListAsync(ct);

    private Guid UserId => currentUser.Id ?? throw new UnauthorizedException("La sesión expiró. Volvé a ingresar.");

    private async Task<string> PendingDocumentAsync(CancellationToken ct) =>
        await users.Users.Where(u => u.Id == UserId).Select(u => u.PendingDocument).SingleOrDefaultAsync(ct)
            ?? throw new ForbiddenException("Volvé a ingresar a tu cuenta.");
}
