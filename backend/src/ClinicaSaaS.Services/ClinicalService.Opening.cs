using System.Globalization;
using System.Security.Cryptography;
using ClinicaSaaS.Domain;
using Microsoft.EntityFrameworkCore;

namespace ClinicaSaaS.Services;

public record HistoryStatusDto(bool Opened, bool Linked, string? Name = null, string? DocumentNumber = null, DateOnly? BirthDate = null);
public record OpenHistoryCommand(Guid PatientId, string DocumentNumber, bool IdentityVerified, bool ConfirmCreation, string? EmergencyReason = null);
public record IssueActivationCommand(Guid PatientId, string DocumentNumber, bool IdentityVerified);
public record ActivationDto(string Code, DateTimeOffset ExpiresAt);
public record ActivateHistoryCommand(string Code);

public partial class ClinicalService
{
    private const int MaxAttempts = 5;

    public async Task<HistoryStatusDto> HistoryStatusAsync(Guid? patientId, CancellationToken ct)
    {
        if (!IsDoctor)
        {
            // A pending account must not even discover whether the claimed document has a chart.
            var linked = await clients.Clients.AnyAsync(c => c.UserId == (currentUser.Id ?? Guid.Empty)
                && c.HistoryNumber != null, ct);
            return new(linked, linked);
        }
        if (patientId is not Guid id) throw new BusinessRuleException("Elegí un paciente.");
        await EnsureTreatsAsync(id, ct);
        var client = await clients.GetAsync(id, ct) ?? throw new NotFoundException("Paciente no encontrado.");
        return new(client.HistoryNumber != null, await HasAccountAsync(client, ct),
            $"{client.FirstName} {client.LastName}", client.DocumentNumber, client.BirthDate.Year > 1 ? client.BirthDate : null);
    }

    private async Task<bool> HasAccountAsync(Client client, CancellationToken ct) =>
        client.UserId is Guid id && !AuthService.IsPlaceholder((await users.FindByIdAsync(id, ct))?.Email);

    private async Task<Client> ForOpeningAsync(Guid patientId, string document, CancellationToken ct)
    {
        var doctor = DoctorId();
        if (!await employees.Employees.AnyAsync(e => e.UserId == doctor && e.IsActive
            && e.LicenseNumber != null && e.LicenseNumber.Trim() != "", ct))
            throw new ForbiddenException("Se requiere un profesional activo con matrícula.");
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
            if (!command.IdentityVerified && emergency?.Length is not (>= 10 and <= 180))
                throw new BusinessRuleException("Verificá la identidad o documentá la urgencia.");
            var client = await ForOpeningAsync(command.PatientId, command.DocumentNumber, ct);
            if (client.HistoryNumber != null) throw new ConflictException("La historia clínica ya existe.");
            var number = await clients.NextHistoryNumberAsync(ct);
            client.HistoryNumber = number;
            client.HistoryOpenedAt = clock.GetUtcNow();
            client.HistoryOpenedBy = DoctorId();
            if (command.IdentityVerified)
            {
                client.IdentityVerifiedAt = client.HistoryOpenedAt;
                client.IdentityVerifiedBy = client.HistoryOpenedBy;
            }
            await clients.SaveAsync(ct);
            await LogAsync(client.Id, ClinicalAccessAction.OpenHistory,
                command.IdentityVerified ? "Identidad verificada" : $"Urgencia: {emergency}", ct);
            await audit.RecordAsync(currentUser.Id, "apertura", "Historia", client.Id.ToString(),
                command.IdentityVerified ? "Identidad verificada" : "Urgencia sin vinculación", ct);
            return number;
        }, ct);

    public Task<ActivationDto> IssueActivationAsync(IssueActivationCommand command, CancellationToken ct) =>
        unitOfWork.InTransactionAsync(async () =>
        {
            if (!command.IdentityVerified) throw new BusinessRuleException("Verificá la identidad antes de entregar el código.");
            var client = await ForOpeningAsync(command.PatientId, command.DocumentNumber, ct);
            if (client.HistoryNumber == null || await HasAccountAsync(client, ct))
                throw new ConflictException("La historia debe estar abierta y sin una cuenta vinculada.");
            // Emergency access by itself is never authority to grant portal access.
            if (!await appointments.Appointments.AnyAsync(a => a.ClientId == client.Id && a.ProfessionalId == currentUser.Id
                && a.Status != AppointmentStatus.Cancelled && a.Status != AppointmentStatus.NoShow, ct))
                throw new ForbiddenException("Debe emitir el código un profesional con un turno de este paciente.");

            var code = RandomNumberGenerator.GetInt32(100_000_000).ToString("D8", CultureInfo.InvariantCulture);
            var now = clock.GetUtcNow();
            var expiry = now.AddMinutes(15);
            client.IdentityVerifiedAt = now;
            client.IdentityVerifiedBy = DoctorId();
            client.ActivationAttempts = 0;
            client.ActivationExpiresAt = expiry;
            client.ActivationHash = ActivationDigest(code);
            await clients.SaveAsync(ct);
            await audit.RecordAsync(currentUser.Id, "emisión de código", "Historia", client.Id.ToString(), null, ct);
            return new ActivationDto(code, expiry);
        }, ct);

    // A new random salt on each issue also invalidates any previous code. Store no plaintext.
    private static string ActivationDigest(string code, byte[]? salt = null)
    {
        salt ??= RandomNumberGenerator.GetBytes(16);
        var digest = Rfc2898DeriveBytes.Pbkdf2(code, salt, 600_000, HashAlgorithmName.SHA256, 16);
        return Convert.ToHexString(salt) + Convert.ToHexString(digest);
    }

    public async Task ActivateHistoryAsync(ActivateHistoryCommand command, CancellationToken ct)
    {
        if (currentUser.Role != nameof(TenantRole.Patient) || currentUser.Id is not Guid userId)
            throw new ForbiddenException("Ingresá con tu cuenta de paciente.");
        var code = command.Code?.Trim() ?? "";
        if (code.Length != 8 || !code.All(char.IsAsciiDigit))
            throw new BusinessRuleException("Ingresá los ocho dígitos del código.");
        var accepted = await unitOfWork.InTransactionAsync(async () =>
        {
            var document = await users.Users.Where(u => u.Id == userId && !u.MustChangePassword)
                .Select(u => u.PendingDocument).SingleOrDefaultAsync(ct);
            if (document == null) return false;
            var id = await clients.Clients.Where(c => c.DocumentNumber.ToUpper() == document)
                .Select(c => (Guid?)c.Id).SingleOrDefaultAsync(ct);
            if (id == null) return false;
            var client = await clients.LockAsync(id.Value, ct);
            if (!await users.Users.AnyAsync(u => u.Id == userId && u.PendingDocument == document && !u.MustChangePassword, ct)) return false;
            if (client.DocumentNumber.ToUpperInvariant() != document || client.HistoryNumber == null ||
                client.IdentityVerifiedAt == null || client.ActivationHash is not string hash ||
                client.ActivationExpiresAt is not DateTimeOffset expires || expires <= clock.GetUtcNow() ||
                await HasAccountAsync(client, ct)) return false;

            var candidate = ActivationDigest(code, Convert.FromHexString(hash[..32]));
            if (!CryptographicOperations.FixedTimeEquals(Convert.FromHexString(hash), Convert.FromHexString(candidate)))
            {
                if (++client.ActivationAttempts >= MaxAttempts) client.ClearActivation();
                await clients.SaveAsync(ct);
                await audit.RecordAsync(userId, "código rechazado", "Historia", client.Id.ToString(), null, ct);
                return false; // Commit the failed attempt before reporting the error.
            }
            client.UserId = userId;
            client.ClearActivation();
            await users.SetPendingDocumentAsync(userId, null, null, ct);
            await users.UpdateNameAsync(userId, client.FirstName, client.LastName, ct);
            await clients.SaveAsync(ct);
            await bookingRequests.LinkDocumentAsync(client.DocumentNumber, client.Id, ct);
            await audit.RecordAsync(userId, "vinculación", "Historia", client.Id.ToString(), null, ct);
            return true;
        }, ct);
        if (!accepted) throw new BusinessRuleException("Código incorrecto, vencido o no disponible. Revisalo o pedí uno nuevo al profesional.");
    }

    private async Task RequireHistoryAsync(Guid id, CancellationToken ct)
    {
        if (!await clients.Clients.AnyAsync(c => c.Id == id && c.HistoryNumber != null, ct))
            throw new BusinessRuleException("El profesional debe crear la historia clínica antes de continuar.");
    }
}
