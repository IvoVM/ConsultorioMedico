using ClinicaSaaS.Domain;
using ClinicaSaaS.Services.Utilities;
using Microsoft.EntityFrameworkCore;

namespace ClinicaSaaS.Services;

public record ResetAccessCommand(string? VerifiedDocument);
public record ResetAccessDto(string? TemporaryPassword);

public class UsersService(
    ITenantUserStore users,
    IEmployeeStore employees,
    IClientStore clients,
    IRefreshSessionStore sessions,
    IAuditStore audit,
    IUnitOfWork unitOfWork,
    ICurrentUser currentUser)
{
    public async Task<PageDto<AccountUserDto>> ListAsync(ListQuery query, CancellationToken ct)
    {
        var source = users.Users.Where(user => user.PasswordHash != null);
        if (query.Term is string term)
            source = source.Where(user =>
                user.FirstName.ToLower().Contains(term) ||
                user.LastName.ToLower().Contains(term) ||
                (user.Email ?? "").ToLower().Contains(term) ||
                (user.Employee != null && (user.Employee.DocumentNumber ?? "").ToLower().Contains(term)) ||
                (user.PendingDocument != null && user.PendingDocument.ToLower().Contains(term)) ||
                (user.Client != null && user.Client.DocumentNumber.ToLower().Contains(term)) ||
                (user.Role == TenantRole.Doctor ? "médico" : user.Role == TenantRole.Secretary ? "secretario" : user.Role == TenantRole.TenantAdmin ? "administrador" : "paciente").Contains(term));

        var ordered = (query.Sort, query.Desc) switch
        {
            ("email", false) => source.OrderBy(user => user.Email).ThenBy(user => user.LastName),
            ("email", true) => source.OrderByDescending(user => user.Email).ThenBy(user => user.LastName),
            ("role", false) => source.OrderBy(user => user.Role == TenantRole.TenantAdmin ? "Administrador" : user.Role == TenantRole.Doctor ? "Médico" : user.Role == TenantRole.Secretary ? "Secretario" : "Paciente").ThenBy(user => user.LastName),
            ("role", true) => source.OrderByDescending(user => user.Role == TenantRole.TenantAdmin ? "Administrador" : user.Role == TenantRole.Doctor ? "Médico" : user.Role == TenantRole.Secretary ? "Secretario" : "Paciente").ThenBy(user => user.LastName),
            ("document", false) => source.OrderBy(user => user.Employee != null ? user.Employee.DocumentNumber ?? "" : user.Client != null ? user.Client.DocumentNumber : user.PendingDocument ?? "").ThenBy(user => user.LastName),
            ("document", true) => source.OrderByDescending(user => user.Employee != null ? user.Employee.DocumentNumber ?? "" : user.Client != null ? user.Client.DocumentNumber : user.PendingDocument ?? "").ThenBy(user => user.LastName),
            ("name", true) => source.OrderByDescending(user => user.LastName).ThenByDescending(user => user.FirstName),
            _ => source.OrderBy(user => user.LastName).ThenBy(user => user.FirstName)
        };

        var rows = ordered.Select(user => new AccountUserDto(
            user.Id,
            user.FirstName,
            user.LastName,
            user.Email ?? "",
            user.Role,
            user.Employee != null ? user.Employee.DocumentNumber : user.Client != null ? user.Client.DocumentNumber : user.PendingDocument));
        return await Pages.Materialize(rows, query, ct);
    }

    public async Task<ResetAccessDto> ResetPasswordAsync(Guid id, ResetAccessCommand command, CancellationToken ct)
    {
        var account = await users.FindByIdAsync(id, ct) ?? throw new NotFoundException("Usuario no encontrado.");
        if (account.Role == TenantRole.Patient)
            return await RecoverPatientAsync(id, command.VerifiedDocument, ct);
        var document = await DocumentOfAsync(id, ct);
        if (string.IsNullOrWhiteSpace(document))
            throw new BusinessRuleException("Este usuario no tiene documento. Cargalo en la ficha antes de reiniciar la contraseña.");
        var temporary = TemporaryPassword.Generate();
        await users.SetTemporaryPasswordAsync(id, temporary, ct);
        await sessions.RevokeUserAsync(id, ct);
        await audit.RecordAsync(currentUser.Id, "reinicio", "Usuario", id.ToString(), null, ct);
        return new(temporary);
    }

    private Task<ResetAccessDto> RecoverPatientAsync(Guid id, string? verifiedDocument, CancellationToken ct) =>
        unitOfWork.InTransactionAsync(async () =>
        {
            var document = DocumentRules.Normalize(verifiedDocument);
            if (!DocumentRules.IsValid(document))
                throw new BusinessRuleException("Verificá la identidad en persona e ingresá el documento.");
            var patientId = await clients.Clients.Where(c => c.DocumentNumber.ToUpper() == document.ToUpper())
                .Select(c => (Guid?)c.Id).SingleOrDefaultAsync(ct);
            if (patientId == null) throw new ConflictException("Revisá el documento y la ficha del paciente.");
            var client = await clients.LockAsync(patientId.Value, ct);
            var pending = await users.Users.AnyAsync(u => u.Id == id && u.PendingDocument == document.ToUpper(), ct);
            if (!string.Equals(client.DocumentNumber, document, StringComparison.OrdinalIgnoreCase) ||
                (client.UserId != id && !pending))
                throw new ConflictException("El documento no corresponde a esta cuenta.");

            // A previous claimant might not be this patient. Never reuse that login or transfer its profile.
            if (client.UserId == id) client.UserId = null;
            client.ClearActivation();
            await clients.SaveAsync(ct);
            await users.SuspendPatientAsync(id, ct);
            await sessions.RevokeUserAsync(id, ct);
            var temporary = TemporaryPassword.Generate();
            var account = await users.CreateAsync(AccountEmail.ForPatient(document), temporary,
                "Paciente", "", TenantRole.Patient, true, ct);
            await users.SetPendingDocumentAsync(account.Id, document, null, ct);
            await audit.RecordAsync(currentUser.Id, "recuperación presencial", "Usuario", id.ToString(),
                $"Nueva cuenta pendiente {account.Id}", ct);
            return new ResetAccessDto(temporary);
        }, ct);

    private async Task<string?> DocumentOfAsync(Guid id, CancellationToken ct)
    {
        var employee = await employees.Employees.Where(item => item.UserId == id).Select(item => item.DocumentNumber).FirstOrDefaultAsync(ct);
        if (!string.IsNullOrWhiteSpace(employee))
            return employee;
        return await clients.Clients.Where(client => client.UserId == id).Select(client => client.DocumentNumber).FirstOrDefaultAsync(ct);
    }
}
