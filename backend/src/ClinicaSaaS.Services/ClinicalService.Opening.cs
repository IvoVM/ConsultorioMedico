using System.Globalization;
using System.Security.Cryptography;
using ClinicaSaaS.Domain;
using Microsoft.EntityFrameworkCore;

namespace ClinicaSaaS.Services;

public record HistoryStatusDto(bool Opened, bool Linked, string? Name = null, string? DocumentNumber = null, DateOnly? BirthDate = null,
    bool Verified = false, bool CanLink = false, DateOnly? TreatmentThrough = null);
public record OpenHistoryCommand(Guid PatientId, string DocumentNumber, bool IdentityVerified, bool ConfirmCreation, string? EmergencyReason = null);
public record LinkStatusDto(Guid PatientId, string Name, string DocumentNumber, bool Linked);
public record ActivationDto(string Code, DateTimeOffset ExpiresAt);
public record ActivateHistoryCommand(Guid PatientId, string DocumentNumber, bool IdentityVerified, string Code, Guid? AppointmentId = null);

public partial class ClinicalService
{
    private const int MaxAttempts = 5;

    public async Task<HistoryStatusDto> HistoryStatusAsync(Guid? patientId, CancellationToken ct)
    {
        if (!IsDoctor)
        {
            // A pending account must not even discover whether the claimed document has a chart.
            var own = await clients.Clients.Where(c => c.UserId == currentUser.Id && c.UserId != null)
                .Select(c => new { c.HistoryNumber }).SingleOrDefaultAsync(ct);
            return new(own?.HistoryNumber != null, own != null);
        }
        if (patientId is not Guid id) throw new BusinessRuleException("Elegí un paciente.");
        await EnsureTreatsAsync(id, ct);
        var client = await clients.GetAsync(id, ct) ?? throw new NotFoundException("Paciente no encontrado.");
        var linked = await HasAccountAsync(client, ct);
        var through = await ActiveTreatments(id).MaxAsync(e => e.TreatmentThrough, ct);
        return new(client.HistoryNumber != null, linked,
            $"{client.FirstName} {client.LastName}", client.DocumentNumber, client.BirthDate.Year > 1 ? client.BirthDate : null,
            linked && client.IdentityVerifiedAt != null, !linked && await HasCareAsync(id, ct), through);
    }

    private async Task<bool> HasAccountAsync(Client client, CancellationToken ct) =>
        client.UserId is Guid id && !AuthService.IsPlaceholder((await users.FindByIdAsync(id, ct))?.Email);

    private async Task<Client> ForOpeningAsync(Guid patientId, string document, CancellationToken ct)
    {
        await EnsureTreatsAsync(patientId, ct);
        var client = await clients.LockAsync(patientId, ct);
        if (client.DocumentNumber != document)
            throw new ConflictException("Cambió el documento. Volvé a abrir la ficha y verificá la identidad.");
        return client;
    }

    public Task<int> OpenHistoryAsync(OpenHistoryCommand command, CancellationToken ct) =>
        unitOfWork.InTransactionAsync(async () =>
        {
            if (!command.ConfirmCreation)
                throw new BusinessRuleException("Confirmá la creación de la historia clínica.");
            var emergency = command.EmergencyReason?.Trim();
            var client = await ForOpeningAsync(command.PatientId, command.DocumentNumber, ct);
            if (client.HistoryNumber != null) throw new ConflictException("La historia clínica ya existe.");
            var verified = client.IdentityVerifiedAt != null && await HasAccountAsync(client, ct);
            if (!verified && !command.IdentityVerified && emergency?.Length is not (>= 10 and <= 180))
                throw new BusinessRuleException("Verificá la identidad o documentá la urgencia.");
            var number = await clients.NextHistoryNumberAsync(ct);
            client.HistoryNumber = number;
            client.HistoryOpenedAt = clock.GetUtcNow();
            client.HistoryOpenedBy = DoctorId();
            if (!verified && command.IdentityVerified)
            {
                client.IdentityVerifiedAt = client.HistoryOpenedAt;
                client.IdentityVerifiedBy = client.HistoryOpenedBy;
            }
            await clients.SaveAsync(ct);
            await LogAsync(client.Id, ClinicalAccessAction.OpenHistory,
                verified || command.IdentityVerified ? "Identidad verificada" : $"Urgencia: {emergency}", ct);
            await audit.RecordAsync(currentUser.Id, "apertura", "Historia", client.Id.ToString(),
                verified || command.IdentityVerified ? "Identidad verificada" : "Urgencia sin vinculación", ct);
            return number;
        }, ct);

    // Only the account holder can request a code. Its owner and file are fixed until expiry.
    public Task<ActivationDto> IssueActivationAsync(CancellationToken ct) =>
        unitOfWork.InTransactionAsync(async () =>
        {
            if (currentUser.Role != nameof(TenantRole.Patient) || currentUser.Id is not Guid userId)
                throw new ForbiddenException("Ingresá con tu cuenta de paciente.");
            var document = await users.Users.Where(u => u.Id == userId && !u.MustChangePassword)
                .Select(u => u.PendingDocument).SingleOrDefaultAsync(ct);
            if (document == null) throw new ConflictException("Revisá el estado de tu cuenta.");
            var id = await clients.Clients.Where(c => c.DocumentNumber.ToUpper() == document)
                .Select(c => (Guid?)c.Id).SingleOrDefaultAsync(ct);
            if (id == null) throw new ConflictException("Pedí a recepción que revise tu documento.");
            var client = await clients.LockAsync(id.Value, ct);
            if (client.DocumentNumber.ToUpperInvariant() != document || await HasAccountAsync(client, ct) ||
                !await users.Users.AnyAsync(u => u.Id == userId && u.PendingDocument == document && !u.MustChangePassword, ct))
                throw new ConflictException("Revisá el estado de tu cuenta.");
            var code = RandomNumberGenerator.GetInt32(100_000_000).ToString("D8", CultureInfo.InvariantCulture);
            var expiry = clock.GetUtcNow().AddMinutes(15);
            client.ActivationUserId = userId;
            client.ActivationAttempts = 0;
            client.ActivationExpiresAt = expiry;
            client.ActivationHash = ActivationDigest(code);
            await clients.SaveAsync(ct);
            await audit.RecordAsync(userId, "emisión de código", "Cuenta", userId.ToString(), null, ct);
            return new ActivationDto(code, expiry);
        }, ct);

    private async Task<Guid> DeskPatientAsync(Guid? appointmentId, CancellationToken ct)
    {
        if (currentUser.Role is not (nameof(TenantRole.Secretary) or nameof(TenantRole.TenantAdmin)) ||
            !await employees.Employees.AnyAsync(e => e.UserId == currentUser.Id && e.IsActive &&
                (e.User.Role == TenantRole.Secretary || e.User.Role == TenantRole.TenantAdmin), ct))
            throw new ForbiddenException("Se requiere una cuenta activa de recepción.");
        var visit = await appointments.Appointments.Where(a => a.Id == appointmentId)
            .Select(a => new { a.ClientId, a.Start, a.Status }).SingleOrDefaultAsync(ct);
        if (visit == null || SchedulingRules.LocalDate(visit.Start, timeZone.Zone) != Today ||
            visit.Status is AppointmentStatus.Cancelled or AppointmentStatus.NoShow)
            throw new ForbiddenException("Seleccioná un turno vigente de hoy.");
        return visit.ClientId;
    }

    // Admissions must never receive chart status, folios or other clinical information.
    public async Task<LinkStatusDto> DeskLinkStatusAsync(Guid appointmentId, CancellationToken ct)
    {
        var id = await DeskPatientAsync(appointmentId, ct);
        var client = await clients.GetAsync(id, ct) ?? throw new NotFoundException("Paciente no encontrado.");
        return new(id, $"{client.FirstName} {client.LastName}", client.DocumentNumber, await HasAccountAsync(client, ct));
    }

    // A new random salt on each issue also invalidates any previous code. Store no plaintext.
    private static string ActivationDigest(string code, byte[]? salt = null)
    {
        salt ??= RandomNumberGenerator.GetBytes(16);
        var digest = Rfc2898DeriveBytes.Pbkdf2(code, salt, 600_000, HashAlgorithmName.SHA256, 16);
        return Convert.ToHexString(salt) + Convert.ToHexString(digest);
    }

    public async Task ActivateHistoryAsync(ActivateHistoryCommand command, CancellationToken ct)
    {
        if (!command.IdentityVerified)
            throw new BusinessRuleException("Comprobá la identidad en persona con el documento del paciente.");
        var code = command.Code?.Trim() ?? "";
        if (code.Length != 8 || !code.All(char.IsAsciiDigit))
            throw new BusinessRuleException("Ingresá los ocho dígitos del código del paciente.");
        var accepted = await unitOfWork.InTransactionAsync(async () =>
        {
            if (IsDoctor)
            {
                await EnsureActiveDoctorAsync(ct);
                if (!await HasCareAsync(command.PatientId, ct))
                    throw new ForbiddenException("La vinculación requiere una relación asistencial vigente.");
            }
            else if (await DeskPatientAsync(command.AppointmentId, ct) != command.PatientId)
                throw new ForbiddenException("El turno no corresponde al paciente.");

            var client = await clients.LockAsync(command.PatientId, ct);
            if (client.DocumentNumber != command.DocumentNumber)
                throw new ConflictException("Cambió el documento. Revisá la ficha antes de continuar.");
            if (client.ActivationUserId is not Guid userId || client.ActivationHash is not string hash ||
                client.ActivationExpiresAt is not DateTimeOffset expires || expires <= clock.GetUtcNow() ||
                await HasAccountAsync(client, ct)) return false;
            var document = client.DocumentNumber.ToUpperInvariant();
            if (!await users.Users.AnyAsync(u => u.Id == userId && u.PendingDocument == document &&
                u.Role == TenantRole.Patient && !u.MustChangePassword && u.PasswordHash != null, ct)) return false;

            var candidate = ActivationDigest(code, Convert.FromHexString(hash[..32]));
            if (!CryptographicOperations.FixedTimeEquals(Convert.FromHexString(hash), Convert.FromHexString(candidate)))
            {
                if (++client.ActivationAttempts >= MaxAttempts) client.ClearActivation();
                await clients.SaveAsync(ct);
                await audit.RecordAsync(currentUser.Id, "código rechazado", "Paciente", client.Id.ToString(), null, ct);
                return false;
            }

            client.UserId = userId;
            client.IdentityVerifiedAt = clock.GetUtcNow();
            client.IdentityVerifiedBy = currentUser.Id;
            client.ClearActivation();
            await users.SetPendingDocumentAsync(userId, null, null, ct);
            await users.UpdateNameAsync(userId, client.FirstName, client.LastName, ct);
            await clients.SaveAsync(ct);
            await bookingRequests.LinkDocumentAsync(client.DocumentNumber, client.Id, ct);
            await audit.RecordAsync(currentUser.Id, "vinculación presencial", "Paciente", client.Id.ToString(),
                $"Cuenta {userId}", ct);
            return true;
        }, ct);
        if (!accepted) throw new BusinessRuleException("Código incorrecto o vencido. El paciente puede generar otro desde su cuenta.");
    }

    private async Task RequireHistoryAsync(Guid id, CancellationToken ct)
    {
        if (!await clients.Clients.AnyAsync(c => c.Id == id && c.HistoryNumber != null, ct))
            throw new BusinessRuleException("El profesional debe crear la historia clínica antes de continuar.");
    }
}
