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
    IEmailCodes codes,
    IRecoveryQueue recovery,
    PhonePrivacySettings communications,
    IClinicSettingsStore clinicSettings,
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
        if (ControllerDetails.Required(await clinicSettings.GetAsync(ct)))
        {
            if (command.Account != LoginAccount.Patient && employee is { IsActive: true } &&
                await users.FindByIdAsync(employee.UserId, ct) is { Role: TenantRole.TenantAdmin } admin &&
                await users.CheckPasswordAsync(admin.Id, command.Password, ct))
                return await IssueAsync(admin, ct);
            throw new BusinessRuleException("Solo puede ingresar administración con su documento y contraseña hasta completar la configuración inicial.");
        }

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
            .Select(u => new { u.Role, u.FirstName, u.LastName, u.PhoneNumber, u.PendingDocument, u.ProfilePhoto, u.VerifiedEmail, u.WhatsAppPhone, u.WhatsAppNoticeVersion })
            .SingleOrDefaultAsync(ct) ?? throw new NotFoundException("Usuario no encontrado.");
        if (user.Role == TenantRole.Patient)
        {
            var whatsAppVersion = communications.WhatsAppNoticeVersion(await clinicSettings.GetAsync(ct));
            bool Accepted(string? phone) => phone != null && user.WhatsAppPhone == phone &&
                user.WhatsAppNoticeVersion == whatsAppVersion;
            if (user.PendingDocument is string document)
                return new(user.FirstName, user.LastName, document, user.PhoneNumber ?? "", user.ProfilePhoto, Accepted(user.PhoneNumber), user.VerifiedEmail);
            var client = await OwnClientAsync(ct);
            return new(client.FirstName, client.LastName, client.DocumentNumber, client.Phone, user.ProfilePhoto, Accepted(client.Phone), user.VerifiedEmail);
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
        string? contact = null;
        if (user.Role == TenantRole.Patient)
        {
            var phone = PhoneRules.Require(command.Phone);
            contact = phone;
            if (command.WhatsAppAccepted == true)
            {
                await privacy.RequireCurrentAsync(command.PrivacyVersion, ct);
                if (!communications.WhatsAppReady || !phone.Replace(" ", "").Skip(3).All(char.IsAsciiDigit))
                    throw new BusinessRuleException("Revisá la disponibilidad de WhatsApp y tu celular.");
            }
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
        await users.UpdateOwnProfileAsync(id, first, last, staffPhone, command.Photo, ct, command.WhatsAppAccepted, contact,
            command.Origin is PrivacyOrigin.Web or PrivacyOrigin.Mobile ? command.Origin : null);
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
        await privacy.RequireCurrentAsync(command.PrivacyVersion, ct);
        var document = DocumentRules.Normalize(command.DocumentNumber);
        if (!DocumentRules.IsValid(document))
            throw new BusinessRuleException("El documento no es válido.");
        var phone = PhoneRules.Require(command.Phone);
        var notice = await privacy.NoticeAsync(ct);
        if (command.SmsNoticeId != notice.SmsNoticeId)
            throw new BusinessRuleException("Cambió el aviso de privacidad. Actualizá la página y volvé a leerlo.");
        if (command.Channel == VerificationChannel.Email)
            return await codes.SendAsync(EmailAddress(command.Email), RegistrationBinding(document, phone, notice), EmailPurpose.Register, Guid.NewGuid(), ct);
        if (command.Channel != VerificationChannel.Sms || !communications.SmsNoticeReady)
            throw new SmsUnavailableException();
        if (!command.SmsAccepted || command.Source is not { } source || !Enum.IsDefined(source))
            throw new BusinessRuleException("Autorizá el envío de este código por SMS para seguir.");
        var consent = new SmsConsent(notice.Version, notice.SmsNoticeId, notice.SmsConsentText, source);
        return await sms.SendAsync(document, phone, consent, ct);
    }

    public async Task<IssuedSession> RegisterPatientAsync(RegisterPatientCommand command, CancellationToken ct)
    {
        var result = await registrationValidator.ValidateAsync(command, ct);
        if (!result.IsValid)
            throw new ValidationException(result.Errors);
        var document = DocumentRules.Normalize(command.DocumentNumber);
        if (!DocumentRules.IsValid(document))
            throw new BusinessRuleException("El documento no es válido.");
        await privacy.RequireCurrentAsync(command.PrivacyVersion, ct);
        var email = AccountEmail.ForPatient(document);
        var firstName = command.FirstName.Trim();
        var lastName = command.LastName.Trim();
        var phone = PhoneRules.Require(command.Phone);
        // Count even failed attempts and consume approval before opening the account transaction.
        var notice = await privacy.NoticeAsync(ct);
        PrivacyService.RequireTerms(notice, command.TermsAccepted, command.TermsVersion);
        var origin = PrivacyService.PatientOrigin(command.Origin);
        if (command.WhatsAppAccepted && (!communications.WhatsAppReady || !phone.Replace(" ", "").Skip(3).All(char.IsAsciiDigit)))
            throw new BusinessRuleException("No se puede activar WhatsApp para este número.");
        string? verifiedEmail = null;
        if (command.Channel == VerificationChannel.Email)
        {
            verifiedEmail = EmailAddress(command.Email);
            await codes.VerifyAsync(verifiedEmail, RegistrationBinding(document, phone, notice), EmailPurpose.Register, command.ChallengeId, command.Code, ct);
        }
        else if (command.Channel == VerificationChannel.Sms && communications.SmsNoticeReady)
            await sms.VerifyAsync(document, phone, command.ChallengeId, command.Code, notice.SmsNoticeId, ct);
        else throw new SmsUnavailableException();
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

            if (verifiedEmail != null && await users.Users.AnyAsync(u => u.VerifiedEmail == verifiedEmail, ct))
                throw new ConflictException("Este correo ya está en uso. Ingresá o recuperá tu contraseña.");
            var user = await users.CreateAsync(email, command.Password, firstName, lastName, TenantRole.Patient, false, ct);
            await users.SetPendingDocumentAsync(user.Id, document, phone, ct, phoneConfirmed: verifiedEmail == null, verifiedEmail: verifiedEmail);
            // The account holds its own declarations. Never replace an existing contact or claim prior visits here.
            if (existing is null)
                await clients.AddAsync(new Client
                {
                    Id = Guid.NewGuid(), FirstName = firstName, LastName = lastName,
                    DocumentNumber = document, Phone = phone
                }, ct);

            await privacy.RecordTermsAsync(user.Id, notice, origin, ct);
            if (command.WhatsAppAccepted)
                await users.UpdateOwnProfileAsync(user.Id, firstName, lastName, phone, null, ct, true, phone, origin);
            await audit.RecordAsync(user.Id, "registro", "Paciente", user.Id.ToString(), null, ct);
            return await IssueAsync(user, ct);
        }, ct);
    }

    private static string EmailAddress(string? value)
    {
        var email = value?.Trim().ToLowerInvariant();
        if (email is not { Length: > 3 and <= 254 } ||
            !System.Net.Mail.MailAddress.TryCreate(email, out var address) || address.Address != email ||
            !address.Host.Contains('.') || address.Host.EndsWith(".local") || email.Any(char.IsWhiteSpace))
            throw new BusinessRuleException("Ingresá un correo electrónico válido.");
        return email;
    }

    private static string RegistrationBinding(string document, string phone, PrivacyNoticeDto notice) =>
        $"{document.ToUpperInvariant()}|{phone}|{notice.SmsNoticeId}";

    private async Task<RecoveryAccount> AccountWithoutEmailAsync(CancellationToken ct) =>
        await users.Users.Where(u => u.Id == AccountId && u.Role == TenantRole.Patient &&
                u.VerifiedEmail == null && u.PasswordHash != null && !u.MustChangePassword)
            .Select(u => new RecoveryAccount(u.Id, u.SecurityStamp)).SingleOrDefaultAsync(ct)
            ?? throw new ConflictException("Esta cuenta no admite agregar otro correo.");

    public async Task<RegistrationCodeDto> AddEmailAsync(AddEmailCommand command, CancellationToken ct)
    {
        await privacy.RequireCurrentAsync(command.PrivacyVersion, ct);
        var account = await AccountWithoutEmailAsync(ct);
        if (!await users.CheckPasswordAsync(account.Id, command.Password, ct))
            throw new BusinessRuleException("La contraseña no es correcta.");
        return await codes.SendAsync(EmailAddress(command.Email), account.Binding, EmailPurpose.AddEmail, Guid.NewGuid(), ct);
    }

    public async Task ConfirmEmailAsync(ConfirmEmailCommand command, CancellationToken ct)
    {
        await privacy.RequireCurrentAsync(command.PrivacyVersion, ct);
        var email = EmailAddress(command.Email);
        var account = await AccountWithoutEmailAsync(ct);
        await codes.VerifyAsync(email, account.Binding, EmailPurpose.AddEmail, command.ChallengeId, command.Code, ct);
        await users.SetVerifiedEmailAsync(account.Id, email, account.Stamp, ct);
        await audit.RecordAsync(account.Id, "correo verificado", "Usuario", account.Id.ToString(), null, ct);
    }

    public RegistrationCodeDto RequestRecovery(RequestRecoveryCommand command)
    {
        if (!communications.EmailReady) throw new EmailUnavailableException();
        var id = Guid.NewGuid();
        recovery.Enqueue(EmailAddress(command.Email), id);
        return new(id, 60, communications.EmailSimulated);
    }

    private Task<RecoveryAccount?> RecoveryAccountAsync(string email, CancellationToken ct) =>
        users.Users.Where(u => u.VerifiedEmail == email && u.Role == TenantRole.Patient &&
                u.PasswordHash != null && !u.MustChangePassword && (u.PendingDocument != null || u.Client != null))
            .Select(u => new RecoveryAccount(u.Id, u.SecurityStamp)).SingleOrDefaultAsync(ct);

    private record RecoveryAccount(Guid Id, string? Stamp)
    {
        public string Binding => $"{Id:N}|{Stamp}";
    }

    public async Task SendRecoveryAsync(string email, Guid id, CancellationToken ct)
    {
        if (ControllerDetails.Required(await clinicSettings.GetAsync(ct))) return;
        if (await RecoveryAccountAsync(email, ct) is { } account)
            await codes.SendAsync(email, account.Binding, EmailPurpose.Recovery, id, ct);
    }

    public async Task RecoverPasswordAsync(RecoverPasswordCommand command, CancellationToken ct)
    {
        var email = EmailAddress(command.Email);
        if (PasswordRules.Issue(command.Password) is string issue)
            throw new BusinessRuleException(issue);
        var user = await RecoveryAccountAsync(email, ct);
        await codes.VerifyAsync(email, user?.Binding ?? "", EmailPurpose.Recovery, command.ChallengeId, command.Code, ct);
        if (user == null) throw new BusinessRuleException("El código es incorrecto o venció.");
        await unitOfWork.InTransactionAsync(async () =>
        {
            if (await RecoveryAccountAsync(email, ct) != user)
                throw new ConflictException("La cuenta cambió. Pedí otro código.");
            await users.SetPasswordAsync(user.Id, command.Password, ct, user.Stamp);
            await sessions.RevokeUserAsync(user.Id, ct);
            await audit.RecordAsync(user.Id, "recuperación por correo", "Usuario", user.Id.ToString(), null, ct);
            return true;
        }, ct);
    }

    public async Task<IssuedSession> RefreshAsync(string? rawToken, CancellationToken ct)
    {
        var grant = await sessions.RotateAsync(rawToken, ct)
            ?? throw new UnauthorizedException("La sesión expiró. Volvé a ingresar.");
        var user = await users.FindByIdAsync(grant.UserId, ct)
            ?? throw new UnauthorizedException("La sesión expiró. Volvé a ingresar.");
        if (user.Role != TenantRole.TenantAdmin && ControllerDetails.Required(await clinicSettings.GetAsync(ct)))
        {
            await sessions.RevokeAsync(grant.RawToken, ct);
            throw new UnauthorizedException(ClinicSettingsService.PendingSetup);
        }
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
