using ClinicaSaaS.Domain;
using ClinicaSaaS.Services.Utilities;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace ClinicaSaaS.Services;

public class AuthService(
    ITenantUserStore users,
    IClientStore clients,
    IUnitOfWork unitOfWork,
    ITokenService tokens,
    ICurrentTenant tenant,
    IRefreshSessionStore sessions,
    IValidator<RegisterPatientCommand> registrationValidator,
    IAuditStore audit,
    IEmployeeStore employees,
    ICurrentUser currentUser,
    IRegistrationSms sms,
    PrivacyService privacy)
{
    // One sign-in for everyone. A document can hold a staff account and a patient account (a secretary who is also
    // treated here); the password decides which one opens, and only when it opens both does the person choose.
    public async Task<IssuedSession> LoginTenantAsync(LoginCommand command, CancellationToken ct)
    {
        var document = DocumentRules.Normalize(command.DocumentNumber);
        if (!DocumentRules.IsValid(document))
            throw new BusinessRuleException("El documento no es válido.");

        var employee = await employees.Employees
            .Where(e => e.DocumentNumber == document || (e.DocumentNumber != null && e.DocumentNumber.ToLower() == document.ToLower()))
            .Select(e => new { e.UserId, e.IsActive })
            .FirstOrDefaultAsync(ct);
        var client = await clients.Clients
            .Where(c => c.DocumentNumber == document || c.DocumentNumber.ToLower() == document.ToLower())
            .Select(c => new { c.UserId, Email = c.User != null ? c.User.Email : null })
            .FirstOrDefaultAsync(ct);

        var staff = employee is { IsActive: true } ? await users.FindByIdAsync(employee.UserId, ct) : null;
        var patient = client is { UserId: Guid patientId } && !IsPlaceholder(client.Email) ? await users.FindByIdAsync(patientId, ct) : null;
        if (patient is null)
        {
            var pendingId = await users.Users.Where(u => u.PendingDocument == document.ToUpper() && u.Role == TenantRole.Patient)
                .Select(u => (Guid?)u.Id).SingleOrDefaultAsync(ct);
            if (pendingId is Guid pending)
                patient = await users.FindByIdAsync(pending, ct);
        }
        if (patient is not null && (patient.Role != TenantRole.Patient || patient.Id == staff?.Id))
            patient = null;

        var opened = new List<(LoginAccount Account, TenantAccount User)>();
        if (staff is not null && command.Account != LoginAccount.Patient && await users.CheckPasswordAsync(staff.Id, command.Password, ct))
            opened.Add((LoginAccount.Staff, staff));
        if (patient is not null && command.Account != LoginAccount.Staff && await users.CheckPasswordAsync(patient.Id, command.Password, ct))
            opened.Add((LoginAccount.Patient, patient));

        if (opened.Count > 1)
            throw new AccountChoiceException("Con este documento tenés una cuenta del equipo y otra de paciente. Elegí con cuál entrar.");
        if (opened.Count == 1)
            return await IssueAsync(opened[0].User, ct);

        if (employee is { IsActive: false } && patient is null)
            throw new BusinessRuleException("Esta cuenta está dada de baja.");
        throw new BusinessRuleException("El documento o la contraseña no coinciden.");
    }

    private Guid AccountId => currentUser.Id ?? throw new UnauthorizedException("La sesión expiró. Volvé a ingresar.");

    public async Task<PatientProfileDto> ProfileAsync(CancellationToken ct)
    {
        var id = AccountId;
        var user = await users.Users.Where(u => u.Id == id)
            .Select(u => new { u.Role, u.FirstName, u.LastName, u.PhoneNumber, u.PendingDocument, u.ProfilePhoto })
            .SingleOrDefaultAsync(ct) ?? throw new NotFoundException("Usuario no encontrado.");
        if (user.Role == TenantRole.Patient)
        {
            if (user.PendingDocument is string document)
                return new(user.FirstName, user.LastName, document, user.PhoneNumber ?? "", user.ProfilePhoto);
            var client = await OwnClientAsync(ct);
            return new(client.FirstName, client.LastName, client.DocumentNumber, client.Phone, user.ProfilePhoto);
        }
        var employee = await employees.GetByUserAsync(id, ct) ?? throw new NotFoundException("Empleado no encontrado.");
        return new(user.FirstName, user.LastName, employee.DocumentNumber ?? "", user.PhoneNumber ?? "", user.ProfilePhoto);
    }

    public async Task<PatientProfileDto> UpdateProfileAsync(UpdatePatientProfileCommand command, CancellationToken ct)
    {
        var id = AccountId;
        var first = command.FirstName.Trim();
        var last = command.LastName.Trim();
        if (first.Length is < 1 or > 80 || last.Length is < 1 or > 80)
            throw new BusinessRuleException("Escribí tu nombre y tu apellido.");
        if (command.Photo is { Length: > 0 } photo && !IsAvatar(photo))
            throw new BusinessRuleException("La foto no es válida. Elegí otra imagen.");

        var user = await users.FindByIdAsync(id, ct) ?? throw new NotFoundException("Usuario no encontrado.");
        string? staffPhone = null;
        if (user.Role == TenantRole.Patient)
        {
            var phone = PhoneRules.Require(command.Phone);
            if (await users.Users.AnyAsync(u => u.Id == id && u.PendingDocument != null, ct))
                staffPhone = phone;
            else
            {
                var client = await OwnClientAsync(ct);
                client.FirstName = first;
                client.LastName = last;
                client.Phone = phone;
            }
        }
        else
        {
            if (await employees.GetByUserAsync(id, ct) is not { IsActive: true })
                throw new BusinessRuleException("Esta cuenta no está activa.");
            staffPhone = PhoneRules.Optional(command.Phone);
        }

        // Identity saves the tracked patient and the account in the same database transaction.
        await users.UpdateOwnProfileAsync(id, first, last, staffPhone, command.Photo, ct);
        return await ProfileAsync(ct);
    }

    // The portal exports a square JPEG thumbnail. Check the frame size before storing it.
    private static bool IsAvatar(ReadOnlySpan<byte> data)
    {
        if (data.Length is < 32 or > 100_000 || data[0] != 0xff || data[1] != 0xd8 ||
            data[^2] != 0xff || data[^1] != 0xd9) return false;
        var frame = false;
        for (var i = 2; i + 4 < data.Length && data[i] == 0xff;)
        {
            var marker = data[i + 1];
            var length = (data[i + 2] << 8) | data[i + 3];
            if (length < 2 || i + 2 + length >= data.Length) return false;
            if (marker == 0xda) return frame;
            if (marker is 0xc0 or 0xc2)
            {
                if (frame || length < 11 || data[i + 5] != 1 || data[i + 6] != 0 ||
                    data[i + 7] != 1 || data[i + 8] != 0) return false;
                frame = true;
            }
            i += 2 + length;
        }
        return false;
    }

    private async Task<Client> OwnClientAsync(CancellationToken ct)
    {
        var userId = currentUser.Id ?? throw new UnauthorizedException("La sesión expiró. Volvé a ingresar.");
        return await clients.GetByUserAsync(userId, ct)
            ?? throw new NotFoundException("No hay una ficha para esta cuenta.");
    }

    public async Task<IssuedSession> ChangePasswordAsync(ChangePasswordCommand command, CancellationToken ct)
    {
        if (currentUser.Id is not Guid id)
            throw new UnauthorizedException("La sesión expiró. Volvé a ingresar.");
        var password = command.Password ?? "";
        if (PasswordRules.Issue(password) is string issue)
            throw new BusinessRuleException(issue);
        await users.SetPasswordAsync(id, password, ct);
        await sessions.RevokeUserAsync(id, ct);
        var user = await users.FindByIdAsync(id, ct)
            ?? throw new NotFoundException("Usuario no encontrado.");
        return await IssueAsync(user, ct);
    }

    public async Task<RegistrationCodeDto> SendRegistrationCodeAsync(SendRegistrationCodeCommand command, CancellationToken ct)
    {
        PrivacyService.RequireAccepted(command.PrivacyVersion);
        var document = DocumentRules.Normalize(command.DocumentNumber);
        if (!DocumentRules.IsValid(document))
            throw new BusinessRuleException("El documento no es válido.");
        if (!command.SmsAccepted || command.Source is not { } source || !Enum.IsDefined(source))
            throw new BusinessRuleException("Autorizá el envío de este código por SMS para seguir.");
        var notice = await privacy.NoticeAsync(ct);
        if (command.SmsNoticeId != notice.SmsNoticeId)
            throw new BusinessRuleException("Cambió el aviso de privacidad. Actualizá la página y volvé a leerlo.");
        var consent = new SmsConsent(notice.SmsNoticeId, notice.SmsConsentText, source);
        return await sms.SendAsync(document, PhoneRules.Require(command.Phone), consent, ct);
    }

    public async Task<IssuedSession> RegisterPatientAsync(RegisterPatientCommand command, CancellationToken ct)
    {
        var result = await registrationValidator.ValidateAsync(command, ct);
        if (!result.IsValid)
            throw new ValidationException(result.Errors);
        var document = DocumentRules.Normalize(command.DocumentNumber);
        if (!DocumentRules.IsValid(document))
            throw new BusinessRuleException("El documento no es válido.");
        PrivacyService.RequireAccepted(command.PrivacyVersion);
        var email = AccountEmail.ForPatient(document);
        var firstName = command.FirstName.Trim();
        var lastName = command.LastName.Trim();
        var phone = PhoneRules.Require(command.Phone);
        // Count even failed attempts and consume approval before opening the account transaction.
        var notice = await privacy.NoticeAsync(ct);
        await sms.VerifyAsync(document, phone, command.ChallengeId, command.Code, notice.SmsNoticeId, ct);
        return await unitOfWork.InTransactionAsync(async () =>
        {
            var existing = await clients.Clients
                .Where(c => c.DocumentNumber.ToLower() == document.ToLower())
                .Select(c => new { c.UserId, Email = c.User != null ? c.User.Email : null })
                .FirstOrDefaultAsync(ct);
            if ((existing?.UserId != null && !IsPlaceholder(existing.Email)) ||
                await users.FindByEmailAsync(email, ct) is not null ||
                await users.Users.AnyAsync(u => u.PendingDocument == document.ToUpper(), ct))
                throw new ConflictException("Ya hay una cuenta con ese documento. Ingresá o consultá en recepción.");

            var user = await users.CreateAsync(email, command.Password, firstName, lastName, TenantRole.Patient, false, ct);
            await users.SetPendingDocumentAsync(user.Id, document, phone, ct, phoneConfirmed: true);
            // The account holds its own declarations. Never replace an existing contact or claim prior visits here.
            if (existing is null)
                await clients.AddAsync(new Client
                {
                    Id = Guid.NewGuid(), FirstName = firstName, LastName = lastName,
                    DocumentNumber = document, Phone = phone
                }, ct);

            await privacy.RecordAsync(document, null, ConsentChannel.SignUp, ct, user.Id);
            await audit.RecordAsync(user.Id, "registro", "Paciente", user.Id.ToString(), null, ct);
            return await IssueAsync(user, ct);
        }, ct);
    }

    public async Task<IssuedSession> RefreshAsync(string? rawToken, CancellationToken ct)
    {
        var grant = await sessions.RotateAsync(rawToken, ct)
            ?? throw new UnauthorizedException("La sesión expiró. Volvé a ingresar.");
        var user = await users.FindByIdAsync(grant.UserId, ct)
            ?? throw new UnauthorizedException("La sesión expiró. Volvé a ingresar.");
        if (await IsInactiveEmployeeAsync(user.Id, ct))
            throw new UnauthorizedException("Esta cuenta está dada de baja.");
        return new IssuedSession(Access(user, user.Name), grant.RawToken, grant.Expires);
    }

    public Task LogoutAsync(string? rawToken, CancellationToken ct) => sessions.RevokeAsync(rawToken, ct);

    internal static bool IsPlaceholder(string? email) =>
        email is not null && email.StartsWith("solicitud.", StringComparison.OrdinalIgnoreCase) && email.EndsWith("@pacientes.local", StringComparison.OrdinalIgnoreCase);

    private async Task<bool> IsInactiveEmployeeAsync(Guid userId, CancellationToken ct)
    {
        var active = await employees.Employees.Where(e => e.UserId == userId).Select(e => (bool?)e.IsActive).FirstOrDefaultAsync(ct);
        return active == false;
    }

    private async Task<IssuedSession> IssueAsync(TenantAccount user, CancellationToken ct)
    {
        var grant = await sessions.IssueAsync(user.Id, ct);
        return new IssuedSession(Access(user, user.Name), grant.RawToken, grant.Expires);
    }

    private TokenDto Access(TenantAccount user, string name) => new(
        tokens.CreateTenantToken(user.Id, user.Email, name, tenant.Slug, [user.Role.ToString()], user.MustChangePassword, AuthClaims.VersionOf(user.SecurityStamp)),
        user.Email,
        name,
        user.Role.ToString(),
        tenant.Slug,
        user.MustChangePassword);
}
