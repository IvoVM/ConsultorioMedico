using ClinicaSaaS.Services;
using ClinicaSaaS.Services.MappingExtensions;
using ClinicaSaaS.Domain;
using ClinicaSaaS.Domain.QueryViews;
using ClinicaSaaS.Infrastructure.Identity;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace ClinicaSaaS.Infrastructure.Persistence;

public class TenantUserStore(UserManager<TenantUser> users, PhonePrivacySettings settings, TimeProvider clock, IClinicSettingsStore clinic, PrivacyService privacy, IConsentStore consents) : ITenantUserStore
{
    public IQueryable<TenantUser> Users => users.Users.AsNoTracking();

    public Task<TenantAccount?> FindByEmailAsync(string email, CancellationToken ct)
    {
        var normalized = users.NormalizeEmail(email);
        return Users.Where(u => u.NormalizedEmail == normalized).ToAccounts().FirstOrDefaultAsync(ct);
    }

    public Task<TenantAccount?> FindByIdAsync(Guid id, CancellationToken ct) =>
        Users.Where(u => u.Id == id).ToAccounts().FirstOrDefaultAsync(ct);

    public async Task<bool> CheckPasswordAsync(Guid userId, string password, CancellationToken ct)
    {
        var user = await users.FindByIdAsync(userId.ToString());
        return user is not null && await users.CheckPasswordAsync(user, password);
    }

    public async Task<TenantAccount> CreateAsync(string email, string password, string firstName, string lastName, TenantRole role, bool mustChangePassword, CancellationToken ct)
    {
        var user = new TenantUser
        {
            Id = Guid.NewGuid(),
            UserName = email,
            Email = email,
            EmailConfirmed = true,
            FirstName = firstName,
            LastName = lastName,
            Role = role,
            MustChangePassword = mustChangePassword
        };
        var result = await users.CreateAsync(user, password);
        if (!result.Succeeded)
            throw new BusinessRuleException(string.Join(' ', result.Errors.Select(IdentityMessage)));
        return Map(user);
    }

    public async Task SetPendingDocumentAsync(Guid id, string? document, string? phone, CancellationToken ct, bool phoneConfirmed = false, string? verifiedEmail = null)
    {
        var user = await users.FindByIdAsync(id.ToString()) ?? throw new NotFoundException("Usuario no encontrado.");
        if (verifiedEmail != null) user.VerifiedEmail = verifiedEmail;
        user.PendingDocument = document?.ToUpperInvariant();
        user.PhoneNumber = phone;
        user.PhoneNumberConfirmed = phoneConfirmed && phone is not null;
        var result = await users.UpdateAsync(user);
        if (!result.Succeeded)
            throw new ConflictException("No se pudo actualizar la vinculación de la cuenta.");
    }

    public async Task UpdateOwnProfileAsync(Guid id, string firstName, string lastName, string? staffPhone, byte[]? photo, CancellationToken ct, bool? whatsApp = null, string? contact = null, PrivacyOrigin? origin = null)
    {
        var user = await users.FindByIdAsync(id.ToString()) ?? throw new NotFoundException("Usuario no encontrado.");
        if (user.Role != TenantRole.Patient || user.PendingDocument is not null)
        {
            if (user.PhoneNumber != staffPhone) user.PhoneNumberConfirmed = false;
            user.PhoneNumber = staffPhone;
        }
        if (user.Role == TenantRole.Patient)
        {
            var version = settings.WhatsAppNoticeVersion(await clinic.GetAsync(ct));
            if (whatsApp == true && (user.WhatsAppPhone != contact || user.WhatsAppNoticeVersion != version))
            {
                await ClearWhatsAppAsync(user, ct, origin);
                user.WhatsAppPhone = contact;
                user.WhatsAppAcceptedAt = clock.GetUtcNow();
                user.WhatsAppNoticeVersion = version;
                await TrackPermissionAsync(user, PrivacyAction.WhatsAppEnabled, origin, ct);
            }
            else if (whatsApp == false || user.WhatsAppPhone != contact)
                await ClearWhatsAppAsync(user, ct, origin);
        }
        // A client that omits the photo keeps it. An empty value explicitly clears it.
        if (photo is not null)
            user.ProfilePhoto = photo.Length == 0 ? null : photo;
        await SaveNameAsync(user, firstName, lastName);
    }

    public async Task UpdateNameAsync(Guid id, string firstName, string lastName, CancellationToken ct)
    {
        var user = await users.FindByIdAsync(id.ToString()) ?? throw new NotFoundException("Usuario no encontrado.");
        await SaveNameAsync(user, firstName, lastName);
    }

    public async Task RevokeWhatsAppAsync(Guid id, CancellationToken ct, PrivacyOrigin? origin = null)
    {
        var user = await users.FindByIdAsync(id.ToString());
        if (user?.WhatsAppPhone == null) return;
        await ClearWhatsAppAsync(user, ct, origin);
        if (!(await users.UpdateAsync(user)).Succeeded)
            throw new ConflictException("La cuenta cambió. Volvé a abrir la ficha.");
    }

    private async Task TrackPermissionAsync(TenantUser user, PrivacyAction action, PrivacyOrigin? origin, CancellationToken ct)
    {
        var number = user.WhatsAppPhone?.Replace(" ", "");
        consents.Track(new PrivacyEvent
        {
            Id = Guid.NewGuid(), UserId = user.Id, Action = action, Origin = origin ?? PrivacyOrigin.Administration,
            Version = await privacy.VersionAsync(ct),
            LastDigits = number is { Length: >= 4 } ? number[^4..] : null,
            At = action == PrivacyAction.WhatsAppEnabled ? user.WhatsAppAcceptedAt!.Value : clock.GetUtcNow()
        });
    }

    private async Task ClearWhatsAppAsync(TenantUser user, CancellationToken ct, PrivacyOrigin? origin = null)
    {
        if (user.WhatsAppPhone != null)
            await TrackPermissionAsync(user, PrivacyAction.WhatsAppDisabled, origin, ct);
        user.WhatsAppPhone = null;
        user.WhatsAppAcceptedAt = null;
        user.WhatsAppNoticeVersion = null;
    }

    private async Task SaveNameAsync(TenantUser user, string firstName, string lastName)
    {
        user.FirstName = firstName;
        user.LastName = lastName;
        var result = await users.UpdateAsync(user);
        if (!result.Succeeded)
            throw new BusinessRuleException(string.Join(' ', result.Errors.Select(IdentityMessage)));
    }

    public async Task UpdateProfileAsync(Guid id, string firstName, string lastName, string email, TenantRole role, CancellationToken ct)
    {
        var user = await users.FindByIdAsync(id.ToString()) ?? throw new NotFoundException("Usuario no encontrado.");
        user.FirstName = firstName;
        user.LastName = lastName;
        user.Role = role;
        var emailResult = await users.SetEmailAsync(user, email);
        if (!emailResult.Succeeded)
            throw new BusinessRuleException(string.Join(' ', emailResult.Errors.Select(IdentityMessage)));
        var nameResult = await users.SetUserNameAsync(user, email);
        if (!nameResult.Succeeded)
            throw new BusinessRuleException(string.Join(' ', nameResult.Errors.Select(IdentityMessage)));
    }

    public async Task SetVerifiedEmailAsync(Guid id, string email, string? stamp, CancellationToken ct)
    {
        var user = await users.FindByIdAsync(id.ToString()) ?? throw new NotFoundException("Usuario no encontrado.");
        if (user.VerifiedEmail != null || user.SecurityStamp != stamp || user.PasswordHash == null || user.Role != TenantRole.Patient)
            throw new ConflictException("La cuenta cambió. Volvé a ingresar.");
        if (await Users.AnyAsync(u => u.VerifiedEmail == email, ct))
            throw new ConflictException("Ese correo ya está asociado a otra cuenta.");
        user.VerifiedEmail = email;
        if (!(await users.UpdateAsync(user)).Succeeded)
            throw new ConflictException("No se pudo guardar el correo. Volvé a intentarlo.");
    }

    public async Task SetPasswordAsync(Guid id, string password, CancellationToken ct, string? expectedStamp = null)
    {
        var user = await users.FindByIdAsync(id.ToString()) ?? throw new NotFoundException("Usuario no encontrado.");
        if (expectedStamp != null && (user.SecurityStamp != expectedStamp || user.PasswordHash == null))
            throw new ConflictException("La cuenta cambió. Pedí otro código.");
        foreach (var validator in users.PasswordValidators)
        {
            var valid = await validator.ValidateAsync(users, user, password);
            if (!valid.Succeeded)
                throw new BusinessRuleException(string.Join(' ', valid.Errors.Select(IdentityMessage)));
        }
        user.PasswordHash = users.PasswordHasher.HashPassword(user, password);
        user.MustChangePassword = false;
        var update = await users.UpdateAsync(user);
        if (!update.Succeeded)
            throw new BusinessRuleException(string.Join(' ', update.Errors.Select(IdentityMessage)));
        if (!(await users.UpdateSecurityStampAsync(user)).Succeeded)
            throw new ConflictException("La cuenta cambió. Volvé a ingresar.");
    }

    // Keep the former principal and its audit trail separate from a replacement login.
    public async Task SuspendPatientAsync(Guid id, CancellationToken ct)
    {
        var user = await users.FindByIdAsync(id.ToString()) ?? throw new NotFoundException("Usuario no encontrado.");
        if (user.Role != TenantRole.Patient || user.PasswordHash == null)
            throw new ConflictException("Esta cuenta no se puede recuperar.");
        user.Email = user.UserName = $"suspendida.{id:N}@pacientes.local";
        user.PendingDocument = null;
        user.VerifiedEmail = null;
        await ClearWhatsAppAsync(user, ct);
        user.PasswordHash = null;
        user.LockoutEnabled = true;
        user.LockoutEnd = DateTimeOffset.MaxValue;
        if (!(await users.UpdateAsync(user)).Succeeded)
            throw new ConflictException("La cuenta cambió. Volvé a abrirla.");
    }

    public async Task CloseAsync(Guid id, CancellationToken ct)
    {
        var user = await users.FindByIdAsync(id.ToString()) ?? throw new NotFoundException("Usuario no encontrado.");
        var closed = $"baja.{id:N}@pacientes.local";
        user.Email = closed;
        user.UserName = closed;
        user.NormalizedEmail = closed.ToUpperInvariant();
        user.NormalizedUserName = closed.ToUpperInvariant();
        user.FirstName = "Cuenta";
        user.LastName = "cerrada";
        user.PendingDocument = null;
        user.PhoneNumber = null;
        user.PhoneNumberConfirmed = false;
        user.ProfilePhoto = null;
        user.VerifiedEmail = null;
        await ClearWhatsAppAsync(user, ct);
        user.PasswordHash = null;
        user.LockoutEnabled = true;
        user.LockoutEnd = DateTimeOffset.MaxValue;
        var update = await users.UpdateAsync(user);
        if (!update.Succeeded)
            throw new BusinessRuleException(string.Join(' ', update.Errors.Select(IdentityMessage)));
        await users.UpdateSecurityStampAsync(user);
    }

    public async Task SetTemporaryPasswordAsync(Guid id, string password, CancellationToken ct)
    {
        var user = await users.FindByIdAsync(id.ToString()) ?? throw new NotFoundException("Usuario no encontrado.");
        user.PasswordHash = users.PasswordHasher.HashPassword(user, password);
        user.MustChangePassword = true;
        var update = await users.UpdateAsync(user);
        if (!update.Succeeded)
            throw new BusinessRuleException(string.Join(' ', update.Errors.Select(IdentityMessage)));
        await users.UpdateSecurityStampAsync(user);
    }

    private static string IdentityMessage(IdentityError error) => error.Code switch
    {
        "PasswordTooShort" => "La contraseña tiene que tener al menos 8 caracteres.",
        "PasswordRequiresDigit" => "La contraseña tiene que incluir un número.",
        "PasswordRequiresUpper" => "La contraseña tiene que incluir una mayúscula.",
        "PasswordRequiresLower" => "La contraseña tiene que incluir una minúscula.",
        "PasswordRequiresNonAlphanumeric" => "La contraseña tiene que incluir un símbolo.",
        "DuplicateUserName" or "DuplicateEmail" => "Ese email ya está cargado.",
        "InvalidEmail" or "InvalidUserName" => "El email no es válido.",
        _ => "No se pudo guardar la cuenta."
    };

    private static TenantAccount Map(TenantUser user) =>
        new(user.Id, user.Email ?? "", user.FirstName, user.LastName, user.Role, user.MustChangePassword, user.SecurityStamp);
}

public class EmployeeStore(TenantDbContext db) : IEmployeeStore
{
    public IQueryable<Employee> Employees => db.Employees.AsNoTracking();

    public Task<Employee?> GetByUserAsync(Guid userId, CancellationToken ct) =>
        db.Employees.FirstOrDefaultAsync(e => e.UserId == userId, ct);

    public async Task<Employee> AddAsync(Employee employee, CancellationToken ct)
    {
        db.Employees.Add(employee);
        await db.SaveChangesAsync(ct);
        return employee;
    }

    public async Task AssignSpecialtyAsync(Guid userId, Guid? specialtyId, CancellationToken ct)
    {
        var employee = await db.Employees.FirstOrDefaultAsync(e => e.UserId == userId, ct)
            ?? throw new NotFoundException("Empleado no encontrado.");
        employee.SpecialtyId = specialtyId;
        await db.SaveChangesAsync(ct);
    }

    public async Task UpdateAsync(Guid userId, string? licenseNumber, Guid? specialtyId, string documentNumber, CancellationToken ct)
    {
        var employee = await db.Employees.FirstOrDefaultAsync(e => e.UserId == userId, ct)
            ?? throw new NotFoundException("Empleado no encontrado.");
        employee.LicenseNumber = licenseNumber;
        employee.SpecialtyId = specialtyId;
        employee.DocumentNumber = documentNumber;
        await db.SaveChangesAsync(ct);
    }

    public async Task SetActiveAsync(Guid userId, bool active, CancellationToken ct)
    {
        var employee = await db.Employees.FirstOrDefaultAsync(e => e.UserId == userId, ct)
            ?? throw new NotFoundException("Empleado no encontrado.");
        employee.IsActive = active;
        await db.SaveChangesAsync(ct);
    }

    public async Task SetInsurersAsync(Guid userId, IReadOnlyList<Guid> insurerIds, CancellationToken ct)
    {
        var employee = await db.Employees.Include(e => e.Insurers).FirstOrDefaultAsync(e => e.UserId == userId, ct)
            ?? throw new NotFoundException("Empleado no encontrado.");
        var wanted = insurerIds.Distinct().ToList();
        var insurers = await db.Insurers.Where(i => wanted.Contains(i.Id) && i.Enabled).ToListAsync(ct);
        if (insurers.Count != wanted.Count)
            throw new BusinessRuleException("Alguna obra social no está permitida.");
        employee.Insurers.Clear();
        foreach (var insurer in insurers)
            employee.Insurers.Add(insurer);
        await db.SaveChangesAsync(ct);
    }
}

public class OrganizationStore(TenantDbContext db) : IOrganizationStore
{
    public IQueryable<Location> Locations => db.Locations.AsNoTracking();

    public async Task<Location> AddLocationAsync(Location location, CancellationToken ct)
    {
        db.Locations.Add(location);
        await db.SaveChangesAsync(ct);
        return location;
    }

    public Task<Location?> GetLocationAsync(Guid id, CancellationToken ct) => db.Locations.FirstOrDefaultAsync(l => l.Id == id, ct);

    public IQueryable<MedicalService> MedicalServices => db.MedicalServices.AsNoTracking();

    public async Task<MedicalService> AddMedicalServiceAsync(MedicalService service, CancellationToken ct)
    {
        db.MedicalServices.Add(service);
        await db.SaveChangesAsync(ct);
        return service;
    }

    public Task<MedicalService?> GetMedicalServiceAsync(Guid id, CancellationToken ct) => db.MedicalServices.FirstOrDefaultAsync(s => s.Id == id, ct);

    public IQueryable<Specialty> Specialties => db.Specialties.AsNoTracking();

    public Task<Specialty?> GetSpecialtyByNameAsync(string name, CancellationToken ct) =>
        db.Specialties.FirstOrDefaultAsync(s => s.Name.ToLower() == name.ToLower(), ct);

    public async Task<Specialty> AddSpecialtyAsync(Specialty specialty, CancellationToken ct)
    {
        db.Specialties.Add(specialty);
        await db.SaveChangesAsync(ct);
        return specialty;
    }

    public Task<Specialty?> GetSpecialtyAsync(Guid id, CancellationToken ct) =>
        db.Specialties.FirstOrDefaultAsync(s => s.Id == id, ct);

    public IQueryable<AppointmentType> AppointmentTypes => db.AppointmentTypes.AsNoTracking();

    public Task<AppointmentType?> GetAppointmentTypeAsync(Guid id, CancellationToken ct) =>
        db.AppointmentTypes.FirstOrDefaultAsync(t => t.Id == id, ct);

    public async Task<AppointmentType> AddAppointmentTypeAsync(AppointmentType type, CancellationToken ct)
    {
        db.AppointmentTypes.Add(type);
        await db.SaveChangesAsync(ct);
        return type;
    }

    public IQueryable<Insurer> Insurers => db.Insurers.AsNoTracking();

    public async Task<Insurer> AddInsurerAsync(Insurer insurer, CancellationToken ct)
    {
        db.Insurers.Add(insurer);
        await db.SaveChangesAsync(ct);
        return insurer;
    }

    public Task<Insurer?> GetInsurerAsync(Guid id, CancellationToken ct) =>
        db.Insurers.FirstOrDefaultAsync(i => i.Id == id, ct);

    public IQueryable<Room> Rooms => db.Rooms.AsNoTracking();

    public void AddRoom(Room room) => db.Rooms.Add(room);

    public Task<Room?> GetRoomAsync(Guid id, CancellationToken ct) => db.Rooms.FirstOrDefaultAsync(r => r.Id == id, ct);

    public IQueryable<Equipment> Equipment => db.Equipment.AsNoTracking();

    public void AddEquipment(Equipment equipment) => db.Equipment.Add(equipment);

    public Task<Equipment?> GetEquipmentAsync(Guid id, CancellationToken ct) => db.Equipment.FirstOrDefaultAsync(e => e.Id == id, ct);

    public IQueryable<AppointmentTypeSupply> TypeSupplies => db.AppointmentTypeSupplies.AsNoTracking();

    public async Task ReplaceTypeSuppliesAsync(Guid appointmentTypeId, IReadOnlyList<AppointmentTypeSupply> supplies, CancellationToken ct)
    {
        var current = await db.AppointmentTypeSupplies.Where(s => s.AppointmentTypeId == appointmentTypeId).ToListAsync(ct);
        db.AppointmentTypeSupplies.RemoveRange(current);
        db.AppointmentTypeSupplies.AddRange(supplies);
    }

    public Task SaveAsync(CancellationToken ct) => db.SaveChangesAsync(ct);
}

public class SupplyStore(TenantDbContext db) : ISupplyStore
{
    public IQueryable<Supply> Supplies => db.Supplies.AsNoTracking();

    public IQueryable<SupplyMovement> Movements => db.SupplyMovements.AsNoTracking();

    public void Add(Supply supply) => db.Supplies.Add(supply);

    public Task<Supply?> GetAsync(Guid id, CancellationToken ct) => db.Supplies.FirstOrDefaultAsync(s => s.Id == id, ct);

    public Task<List<Supply>> GetManyAsync(IReadOnlyCollection<Guid> ids, CancellationToken ct) =>
        db.Supplies.Where(s => ids.Contains(s.Id)).ToListAsync(ct);

    public void AddMovement(SupplyMovement movement) => db.SupplyMovements.Add(movement);

    public Task SaveAsync(CancellationToken ct) => db.SaveChangesAsync(ct);
}

public class ScheduleStore(TenantDbContext db) : IScheduleStore
{
    public IQueryable<ScheduleBlock> Blocks => db.ScheduleBlocks.AsNoTracking();

    public async Task ReplaceBlocksAsync(Guid professionalId, IReadOnlyList<ScheduleBlock> blocks, CancellationToken ct)
    {
        var current = await db.ScheduleBlocks.Where(b => b.ProfessionalId == professionalId).ToListAsync(ct);
        db.ScheduleBlocks.RemoveRange(current);
        db.ScheduleBlocks.AddRange(blocks);
        await db.SaveChangesAsync(ct);
    }

    public IQueryable<ScheduleBlockout> Blockouts => db.ScheduleBlockouts.AsNoTracking();

    public async Task<ScheduleBlockout> AddBlockoutAsync(ScheduleBlockout blockout, CancellationToken ct)
    {
        db.ScheduleBlockouts.Add(blockout);
        await db.SaveChangesAsync(ct);
        return blockout;
    }

    public async Task DeleteBlockoutAsync(Guid id, CancellationToken ct)
    {
        var blockout = await db.ScheduleBlockouts.FirstOrDefaultAsync(b => b.Id == id, ct)
            ?? throw new NotFoundException("Bloqueo no encontrado.");
        db.ScheduleBlockouts.Remove(blockout);
        await db.SaveChangesAsync(ct);
    }
}

public class UnitOfWork(TenantDbContext db) : IUnitOfWork
{
    public async Task<T> InTransactionAsync<T>(Func<Task<T>> work, CancellationToken ct)
    {
        if (db.Database.CurrentTransaction is not null)
            return await work();
        await using var tx = await db.Database.BeginTransactionAsync(ct);
        var result = await work();
        await tx.CommitAsync(ct);
        return result;
    }
}

public class AppointmentStore(TenantDbContext db) : IAppointmentStore
{
    public IQueryable<Appointment> Appointments => db.Appointments.AsNoTracking();

    public IQueryable<AppointmentChange> Changes => db.AppointmentChanges.AsNoTracking();

    public Task<Appointment?> GetAsync(Guid id, CancellationToken ct) => db.Appointments.FirstOrDefaultAsync(a => a.Id == id, ct);


    public async Task<Appointment> BookAsync(Appointment appointment, CancellationToken ct)
    {
        // Joins the use case's transaction when there is one; the overlap constraint in the database is the final guard either way.
        var own = db.Database.CurrentTransaction is null;
        await using var tx = own ? await db.Database.BeginTransactionAsync(ct) : null;
        var existing = await db.Appointments
            .AsNoTracking()
            .Where(a => a.ProfessionalId == appointment.ProfessionalId && a.Start < appointment.End && a.End > appointment.Start)
            .Select(a => new BusyInterval { Start = a.Start, End = a.End, Status = a.Status })
            .ToListAsync(ct);
        var candidate = new TimeRange(appointment.Start, appointment.End);
        if (SchedulingRules.HasOverlap(existing.Select(a => (new TimeRange(a.Start, a.End), a.Status!.Value)), candidate))
            throw new ConflictException("El horario ya no está disponible.");
        db.Appointments.Add(appointment);
        await db.SaveChangesAsync(ct);
        if (tx is not null)
            await tx.CommitAsync(ct);
        return appointment;
    }

    public Task SaveAsync(CancellationToken ct) => db.SaveChangesAsync(ct);
}

public class ClientStore(TenantDbContext db) : IClientStore
{
    public IQueryable<Client> Clients => db.Clients.AsNoTracking();

    // Serialize issue, reissue and redemption for one patient within the caller's transaction.
    public async Task<Client> LockAsync(Guid id, CancellationToken ct) =>
        await db.Clients.FromSqlInterpolated($"SELECT * FROM \"Clients\" WHERE \"Id\" = {id} FOR UPDATE")
            .SingleOrDefaultAsync(ct) ?? throw new NotFoundException("Paciente no encontrado.");

    public Task<int> NextHistoryNumberAsync(CancellationToken ct) =>
        db.Database.SqlQueryRaw<int>("SELECT nextval('\"HistoryNumbers\"')::integer AS \"Value\"").SingleAsync(ct);

    public Task<Client?> GetByUserAsync(Guid userId, CancellationToken ct) =>
        db.Clients.FirstOrDefaultAsync(c => c.UserId == userId, ct);

    public Task<Client?> GetAsync(Guid id, CancellationToken ct) => db.Clients.FirstOrDefaultAsync(c => c.Id == id, ct);

    public async Task<Client> AddAsync(Client client, CancellationToken ct)
    {
        db.Clients.Add(client);
        await db.SaveChangesAsync(ct);
        return client;
    }

    public Task SaveAsync(CancellationToken ct) => db.SaveChangesAsync(ct);
}

public class MedicalRecordStore(TenantDbContext db) : IMedicalRecordStore
{
    public Task<MedicalRecord?> GetByClientAsync(Guid clientId, CancellationToken ct) =>
        db.MedicalRecords.FirstOrDefaultAsync(r => r.ClientId == clientId, ct);

    public void Add(MedicalRecord record) => db.MedicalRecords.Add(record);

    public Task SaveAsync(CancellationToken ct) => db.SaveChangesAsync(ct);
}

public class BookingRequestStore(TenantDbContext db) : IBookingRequestStore
{
    public IQueryable<BookingRequest> Entries => db.BookingRequests.AsNoTracking();

    public async Task<BookingRequest> AddAsync(BookingRequest request, CancellationToken ct)
    {
        db.BookingRequests.Add(request);
        await db.SaveChangesAsync(ct);
        return request;
    }

    public Task<BookingRequest?> GetAsync(Guid id, CancellationToken ct) =>
        db.BookingRequests.FirstOrDefaultAsync(r => r.Id == id, ct);

    public Task SaveAsync(CancellationToken ct) => db.SaveChangesAsync(ct);

    public async Task LinkDocumentAsync(string documentNumber, Guid clientId, CancellationToken ct)
    {
        var rows = await db.BookingRequests
            .Where(request => request.DocumentNumber == documentNumber && request.ClientId == null)
            .ToListAsync(ct);
        foreach (var row in rows)
            row.ClientId = clientId;
        if (rows.Count > 0)
            await db.SaveChangesAsync(ct);
    }

    public Task<int> RemovePendingAsync(Guid userId, CancellationToken ct) =>
        db.BookingRequests.Where(r => r.RequestedById == userId && r.AppointmentId == null).ExecuteDeleteAsync(ct);

    public Task<int> RemoveOpenAsync(Guid clientId, string documentNumber, CancellationToken ct) =>
        db.BookingRequests
            .Where(r => (r.ClientId == clientId || (r.ClientId == null && r.DocumentNumber == documentNumber)) && r.AppointmentId == null)
            .ExecuteDeleteAsync(ct);

    public Task<int> RemoveExpiredAsync(DateTimeOffset before, CancellationToken ct) =>
        db.BookingRequests.Where(r => r.AppointmentId == null && r.Start < before).ExecuteDeleteAsync(ct);
}

public class WaitlistStore(TenantDbContext db) : IWaitlistStore
{
    public IQueryable<WaitlistEntry> Entries => db.WaitlistEntries.AsNoTracking();

    public async Task<WaitlistEntry> AddAsync(WaitlistEntry entry, CancellationToken ct)
    {
        db.WaitlistEntries.Add(entry);
        await db.SaveChangesAsync(ct);
        return entry;
    }

    public Task<WaitlistEntry?> GetAsync(Guid id, CancellationToken ct) => db.WaitlistEntries.FirstOrDefaultAsync(w => w.Id == id, ct);

    public Task SaveAsync(CancellationToken ct) => db.SaveChangesAsync(ct);

    public Task<int> RemoveForClientAsync(Guid clientId, CancellationToken ct) =>
        db.WaitlistEntries.Where(w => w.ClientId == clientId).ExecuteDeleteAsync(ct);

    public Task<int> RemoveClosedAsync(DateTimeOffset before, CancellationToken ct) =>
        db.WaitlistEntries
            .Where(w => (w.Status == WaitlistStatus.Cancelled || w.Status == WaitlistStatus.Accepted) && w.CreatedAt < before)
            .ExecuteDeleteAsync(ct);
}

public class ClinicalStore(TenantDbContext db) : IClinicalStore
{
    public IQueryable<Diagnosis> Diagnoses => db.Diagnoses.AsNoTracking();

    public Task<Encounter?> GetEncounterByAppointmentAsync(Guid appointmentId, CancellationToken ct) =>
        db.Encounters.FirstOrDefaultAsync(e => e.AppointmentId == appointmentId, ct);

    public Task<Encounter?> GetEncounterAsync(Guid id, CancellationToken ct) =>
        db.Encounters.FirstOrDefaultAsync(e => e.Id == id, ct);

    public async Task<Encounter> AddEncounterAsync(Encounter encounter, CancellationToken ct)
    {
        db.Encounters.Add(encounter);
        await db.SaveChangesAsync(ct);
        return encounter;
    }

    public async Task ReplaceDiagnosesAsync(Guid encounterId, IReadOnlyList<Guid> diagnosisIds, CancellationToken ct)
    {
        var current = await db.EncounterDiagnoses.Where(x => x.EncounterId == encounterId).ToListAsync(ct);
        db.EncounterDiagnoses.RemoveRange(current);
        foreach (var diagnosisId in diagnosisIds.Distinct())
            db.EncounterDiagnoses.Add(new EncounterDiagnosis { EncounterId = encounterId, DiagnosisId = diagnosisId });
    }

    public IQueryable<Encounter> Encounters => db.Encounters.AsNoTracking();

    public IQueryable<ClinicalEntry> Entries => db.ClinicalEntries.AsNoTracking();

    public IQueryable<ClinicalAccess> Accesses => db.ClinicalAccesses.AsNoTracking();

    public Task<ClinicalAttachment?> GetAttachmentAsync(Guid id, CancellationToken ct) =>
        db.ClinicalAttachments.AsNoTracking().FirstOrDefaultAsync(a => a.Id == id, ct);

    // Writes the next page of the patient's record, together with any pending change (the visit it closes).
    // A per-patient lock keeps two signatures from taking the same folio or the same previous hash.
    public async Task AppendAsync(ClinicalEntry entry, ClinicalAttachment? attachment, CancellationToken ct)
    {
        var own = db.Database.CurrentTransaction is null;
        await using var tx = own ? await db.Database.BeginTransactionAsync(ct) : null;
        var key = entry.ClientId.ToString();
        await db.Database.ExecuteSqlInterpolatedAsync($"SELECT pg_advisory_xact_lock(hashtextextended({key}, 0))", ct);
        var previous = await db.ClinicalEntries.AsNoTracking()
            .Where(e => e.ClientId == entry.ClientId && e.Hash != null)
            .OrderByDescending(e => e.Folio)
            .FirstOrDefaultAsync(ct);
        if (attachment is not null)
            db.ClinicalAttachments.Add(attachment);
        ClinicalLedger.Seal(entry, previous);
        db.ClinicalEntries.Add(entry);
        await db.SaveChangesAsync(ct);
        if (tx is not null)
            await tx.CommitAsync(ct);
    }

    public Task<ProfessionalSignature?> GetSignatureAsync(Guid id, CancellationToken ct) =>
        db.ProfessionalSignatures.AsNoTracking().FirstOrDefaultAsync(s => s.Id == id, ct);

    public async Task SetSignatureAsync(Guid userId, ProfessionalSignature? signature, CancellationToken ct)
    {
        var employee = await db.Employees.FirstOrDefaultAsync(e => e.UserId == userId, ct)
            ?? throw new InvalidOperationException("The professional has no employee file.");
        if (signature is not null)
            db.ProfessionalSignatures.Add(signature);
        employee.SignatureId = signature?.Id;
        await db.SaveChangesAsync(ct);
    }

    public async Task RecordAccessAsync(ClinicalAccess access, CancellationToken ct)
    {
        db.ClinicalAccesses.Add(access);
        await db.SaveChangesAsync(ct);
    }

    // Loads an official catalog: new codes are added and known ones renamed. Codes are never removed, since
    // signed visits may cite them.
    public async Task<int> ImportDiagnosesAsync(IReadOnlyList<(string Code, string Name)> rows, CancellationToken ct)
    {
        var known = await db.Diagnoses.ToDictionaryAsync(d => d.Code, ct);
        var added = 0;
        foreach (var (code, name) in rows)
        {
            if (known.TryGetValue(code, out var diagnosis))
            {
                diagnosis.Name = name;
                continue;
            }
            diagnosis = new Diagnosis { Id = Guid.NewGuid(), Code = code, Name = name };
            db.Diagnoses.Add(diagnosis);
            known[code] = diagnosis;
            added++;
        }
        await db.SaveChangesAsync(ct);
        return added;
    }

    public Task SaveAsync(CancellationToken ct) => db.SaveChangesAsync(ct);
}

public class BillingStore(TenantDbContext db) : IBillingStore
{
    public IQueryable<Fee> Fees => db.Fees.AsNoTracking();

    public IQueryable<FeeRow> FeeRows(DateOnly today) =>
        db.AppointmentTypes.AsNoTracking().Select(t => new FeeRow
        {
            AppointmentTypeId = t.Id,
            Service = t.Name,
            Amount = t.Fees.Where(f => f.Payer == null && f.EffectiveFrom <= today).OrderByDescending(f => f.EffectiveFrom).ThenByDescending(f => f.Id).Select(f => (decimal?)f.Amount).FirstOrDefault(),
            EffectiveFrom = t.Fees.Where(f => f.Payer == null && f.EffectiveFrom <= today).OrderByDescending(f => f.EffectiveFrom).ThenByDescending(f => f.Id).Select(f => (DateOnly?)f.EffectiveFrom).FirstOrDefault()
        });

    public Task<Fee?> GetCurrentFeeAsync(Guid appointmentTypeId, DateOnly today, string? payer, CancellationToken ct)
    {
        var query = db.Fees.Where(f => f.AppointmentTypeId == appointmentTypeId && f.EffectiveFrom <= today);
        query = ForPayer(query, payer);
        return query.OrderByDescending(f => f.EffectiveFrom).ThenByDescending(f => f.Id).FirstOrDefaultAsync(ct);
    }

    public async Task RemoveFeesEffectiveFromAsync(Guid appointmentTypeId, DateOnly day, string? payer, Guid? keepId, CancellationToken ct)
    {
        var query = db.Fees.Where(f => f.AppointmentTypeId == appointmentTypeId && f.EffectiveFrom >= day);
        query = ForPayer(query, payer);
        if (keepId is Guid id)
            query = query.Where(f => f.Id != id);
        var rows = await query.ToListAsync(ct);
        db.Fees.RemoveRange(rows);
    }

    private static IQueryable<Fee> ForPayer(IQueryable<Fee> query, string? payer)
    {
        var canonical = BillingRules.CanonicalPayer(payer);
        if (canonical is null)
            return query.Where(f => f.Payer == null || f.Payer == "");
        var key = canonical.ToLower();
        return query.Where(f => f.Payer != null && f.Payer.ToLower() == key);
    }

    public async Task<Fee> AddFeeAsync(Fee fee, CancellationToken ct)
    {
        db.Fees.Add(fee);
        await db.SaveChangesAsync(ct);
        return fee;
    }

    public async Task<Invoice> AddInvoiceAsync(Invoice invoice, CancellationToken ct)
    {
        foreach (var item in invoice.Items)
            item.InvoiceId = invoice.Id;
        db.Invoices.Add(invoice);
        await db.SaveChangesAsync(ct);
        return invoice;
    }

    public Task<Invoice?> GetInvoiceAsync(Guid id, CancellationToken ct) =>
        db.Invoices.Include(i => i.Items).Include(i => i.Payments).Include(i => i.Plans).FirstOrDefaultAsync(i => i.Id == id, ct);

    public IQueryable<Invoice> Invoices => db.Invoices.AsNoTracking();

    public IQueryable<InvoicePayment> Payments => db.InvoicePayments.AsNoTracking();

    public void AddPayment(InvoicePayment payment) => db.InvoicePayments.Add(payment);

    public void AddItem(InvoiceItem item) => db.InvoiceItems.Add(item);

    public void RemoveItems(IEnumerable<InvoiceItem> items) => db.InvoiceItems.RemoveRange(items);

    public IQueryable<Receipt> Receipts => db.Receipts.AsNoTracking();

    public void AddReceipt(Receipt receipt) => db.Receipts.Add(receipt);

    public Task<Receipt?> GetReceiptAsync(Guid id, CancellationToken ct) => db.Receipts.FirstOrDefaultAsync(r => r.Id == id, ct);

    public Task<List<Invoice>> GetInvoicesAsync(IReadOnlyCollection<Guid> ids, CancellationToken ct) =>
        db.Invoices.Include(i => i.Items).Include(i => i.Payments).Include(i => i.Plans).Where(i => ids.Contains(i.Id)).ToListAsync(ct);

    public IQueryable<PaymentPlan> Plans => db.PaymentPlans.AsNoTracking();

    public void AddPlan(PaymentPlan plan) => db.PaymentPlans.Add(plan);

    public IQueryable<CashSession> CashSessions => db.CashSessions.AsNoTracking();

    public Task<CashSession?> GetCashSessionAsync(Guid id, CancellationToken ct) => db.CashSessions.FirstOrDefaultAsync(s => s.Id == id, ct);

    public void AddCashSession(CashSession session) => db.CashSessions.Add(session);

    public void AddCashMovement(CashMovement movement) => db.CashMovements.Add(movement);

    public IQueryable<CardSettlement> Settlements => db.CardSettlements.AsNoTracking();

    public IQueryable<CardSettlementLine> SettlementLines => db.CardSettlementLines.AsNoTracking();

    public Task<CardSettlementLine?> GetSettlementLineAsync(Guid id, CancellationToken ct) =>
        db.CardSettlementLines.Include(l => l.Settlement).FirstOrDefaultAsync(l => l.Id == id, ct);

    public void AddSettlement(CardSettlement settlement) => db.CardSettlements.Add(settlement);

    public Task SaveAsync(CancellationToken ct) => db.SaveChangesAsync(ct);
}

public class ClinicSettingsStore(TenantDbContext db, ICurrentTenant clinic) : IClinicSettingsStore
{
    private ClinicSettings? current;

    public async Task<ClinicSettings> GetAsync(CancellationToken ct)
    {
        if (current != null) return current;
        if (await db.ClinicSettings.SingleOrDefaultAsync(ct) is { } settings)
            return current = settings;

        // Competing first requests must not create two independent settings rows.
        await db.Database.ExecuteSqlInterpolatedAsync($"""
            INSERT INTO "ClinicSettings" ("Id", "Name", "BillingEnabled", "AutoInvoice", "FiscalEnabled", "AutoAuthorize", "ControllerRevision")
            VALUES ({Guid.Empty}, {clinic.Name}, TRUE, TRUE, FALSE, FALSE, 0)
            ON CONFLICT ("Id") DO NOTHING
            """, ct);
        return current = await db.ClinicSettings.SingleAsync(ct);
    }

    public Task SaveAsync(CancellationToken ct) => db.SaveChangesAsync(ct);
}

public class ConsentStore(TenantDbContext db) : IConsentStore
{
    public IQueryable<LegalEdition> Editions => db.LegalEditions.AsNoTracking();
    public IQueryable<PrivacyEvent> Events => db.PrivacyEvents.AsNoTracking();
    public IQueryable<PrivacyRequest> Requests => db.PrivacyRequests;
    public IQueryable<RetentionReview> Reviews => db.RetentionReviews.AsNoTracking();
    public void Track(PrivacyEvent receipt) => db.PrivacyEvents.Add(receipt);
    public void AddRequest(PrivacyRequest request) => db.PrivacyRequests.Add(request);
    public void AddReview(RetentionReview review) => db.RetentionReviews.Add(review);

    public async Task ArchiveAsync(LegalEdition edition, CancellationToken ct)
    {
        await db.Database.ExecuteSqlInterpolatedAsync($"""
            INSERT INTO "LegalEditions" ("Version", "Content", "ArchivedAt")
            VALUES ({edition.Version}, {edition.Content}, {edition.ArchivedAt})
            ON CONFLICT ("Version") DO NOTHING
            """, ct);
    }

    public async Task<int> PurgeAsync(DateTimeOffset? permissions, DateTimeOffset? requests, CancellationToken ct)
    {
        var removed = 0;
        if (requests is { } before)
            removed += await db.PrivacyRequests.Where(r => r.AnsweredAt < before &&
                (r.State == PrivacyRequestState.Resolved || r.State == PrivacyRequestState.Rejected)).ExecuteDeleteAsync(ct);
        if (permissions is { } cutoff)
            removed += await db.PrivacyEvents.Where(e => e.At < cutoff &&
                (e.Action == PrivacyAction.WhatsAppDisabled || e.Action == PrivacyAction.WhatsAppEnabled) &&
                !db.Users.Any(u => u.Id == e.UserId && u.WhatsAppAcceptedAt != null) &&
                !db.PrivacyRequests.Any(r => r.UserId == e.UserId && r.AnsweredAt == null)).ExecuteDeleteAsync(ct);
        return removed;
    }

    public IQueryable<PrivacyConsent> Consents => db.PrivacyConsents.AsNoTracking();

    public async Task AddAsync(PrivacyConsent consent, CancellationToken ct)
    {
        db.PrivacyConsents.Add(consent);
        await db.SaveChangesAsync(ct);
    }
}

public class AuditStore(TenantDbContext db) : IAuditStore
{
    public async Task RecordAsync(Guid? userId, string action, string entity, string? entityId, string? detail, CancellationToken ct)
    {
        db.AuditEntries.Add(new AuditEntry
        {
            Id = Guid.NewGuid(),
            UserId = userId,
            Action = action,
            Entity = entity,
            EntityId = entityId,
            Detail = detail,
            Timestamp = DateTimeOffset.UtcNow
        });
        await db.SaveChangesAsync(ct);
    }

    public IQueryable<AuditEntry> Entries => db.AuditEntries.AsNoTracking();
}
