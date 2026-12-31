using ClinicaSaaS.Domain;
using ClinicaSaaS.Domain.QueryViews;
using ClinicaSaaS.Infrastructure.Identity;

namespace ClinicaSaaS.Services;

public interface ICurrentUser
{
    Guid? Id { get; }
    string? Role { get; }
    IReadOnlyList<string> Roles { get; }
    string? TenantSlug { get; }
}

public interface ICurrentTenant
{
    string Slug { get; }
    string Name { get; }
}

public interface ITimeZoneProvider
{
    TimeZoneInfo Zone { get; }
}

public interface ITokenService
{
    string CreateTenantToken(Guid userId, string email, string name, string slug, IReadOnlyList<string> roles, bool mustChangePassword, string sessionVersion);
}

public record RefreshGrant(Guid UserId, string RawToken, DateTimeOffset Expires);

public interface IRefreshSessionStore
{
    Task<RefreshGrant> IssueAsync(Guid userId, CancellationToken ct);
    Task<RefreshGrant?> RotateAsync(string? rawToken, CancellationToken ct);
    Task RevokeAsync(string? rawToken, CancellationToken ct);
    Task RevokeUserAsync(Guid userId, CancellationToken ct);
}

public enum EmailPurpose { Register, Recovery, AddEmail }

public interface IEmailCodes
{
    Task<RegistrationCodeDto> SendAsync(string email, string binding, EmailPurpose purpose, Guid id, CancellationToken ct);
    Task VerifyAsync(string email, string binding, EmailPurpose purpose, Guid id, string code, CancellationToken ct);
    Task PurgeAsync(CancellationToken ct);
}

public interface IRecoveryQueue
{
    void Enqueue(string email, Guid id);
}

public interface IRegistrationSms
{
    Task PurgeExpiredAsync(CancellationToken ct);
    Task<RegistrationCodeDto> SendAsync(string document, string phone, SmsConsent consent, CancellationToken ct);
    Task VerifyAsync(string document, string phone, Guid challengeId, string code, string noticeId, CancellationToken ct);
}

public interface ITenantUserStore
{
    IQueryable<TenantUser> Users { get; }
    Task<TenantAccount?> FindByEmailAsync(string email, CancellationToken ct);
    Task<TenantAccount?> FindByIdAsync(Guid id, CancellationToken ct);
    Task<bool> CheckPasswordAsync(Guid userId, string password, CancellationToken ct);
    Task<TenantAccount> CreateAsync(string email, string password, string firstName, string lastName, TenantRole role, bool mustChangePassword, CancellationToken ct);
    Task SetPendingDocumentAsync(Guid id, string? document, string? phone, CancellationToken ct, bool phoneConfirmed = false, string? verifiedEmail = null);
    Task UpdateOwnProfileAsync(Guid id, string firstName, string lastName, string? staffPhone, byte[]? photo, CancellationToken ct, bool? whatsApp = null, string? contact = null, PrivacyOrigin? origin = null);
    Task UpdateNameAsync(Guid id, string firstName, string lastName, CancellationToken ct);
    Task UpdateProfileAsync(Guid id, string firstName, string lastName, string email, TenantRole role, CancellationToken ct);
    Task RevokeWhatsAppAsync(Guid id, CancellationToken ct, PrivacyOrigin? origin = null);
    Task SetVerifiedEmailAsync(Guid id, string email, string? stamp, CancellationToken ct);
    Task SetPasswordAsync(Guid id, string password, CancellationToken ct, string? expectedStamp = null);
    Task SetTemporaryPasswordAsync(Guid id, string password, CancellationToken ct);
    // Leaves the account unusable and without the person's name, so the document can sign up again from scratch.
    Task CloseAsync(Guid id, CancellationToken ct);
    Task SuspendPatientAsync(Guid id, CancellationToken ct);
}

public interface IEmployeeStore
{
    IQueryable<Employee> Employees { get; }
    Task<Employee?> GetByUserAsync(Guid userId, CancellationToken ct);
    Task<Employee> AddAsync(Employee employee, CancellationToken ct);
    Task AssignSpecialtyAsync(Guid userId, Guid? specialtyId, CancellationToken ct);
    Task UpdateAsync(Guid userId, string? licenseNumber, Guid? specialtyId, string documentNumber, CancellationToken ct);
    Task SetActiveAsync(Guid userId, bool active, CancellationToken ct);
    Task SetInsurersAsync(Guid userId, IReadOnlyList<Guid> insurerIds, CancellationToken ct);
}

public interface IOrganizationStore
{
    IQueryable<Location> Locations { get; }
    Task<Location> AddLocationAsync(Location location, CancellationToken ct);
    Task<Location?> GetLocationAsync(Guid id, CancellationToken ct);
    IQueryable<MedicalService> MedicalServices { get; }
    Task<MedicalService> AddMedicalServiceAsync(MedicalService service, CancellationToken ct);
    Task<MedicalService?> GetMedicalServiceAsync(Guid id, CancellationToken ct);
    IQueryable<Specialty> Specialties { get; }
    Task<Specialty?> GetSpecialtyByNameAsync(string name, CancellationToken ct);
    Task<Specialty> AddSpecialtyAsync(Specialty specialty, CancellationToken ct);
    Task<Specialty?> GetSpecialtyAsync(Guid id, CancellationToken ct);
    IQueryable<AppointmentType> AppointmentTypes { get; }
    Task<AppointmentType?> GetAppointmentTypeAsync(Guid id, CancellationToken ct);
    Task<AppointmentType> AddAppointmentTypeAsync(AppointmentType type, CancellationToken ct);
    IQueryable<Insurer> Insurers { get; }
    Task<Insurer> AddInsurerAsync(Insurer insurer, CancellationToken ct);
    Task<Insurer?> GetInsurerAsync(Guid id, CancellationToken ct);
    IQueryable<Room> Rooms { get; }
    void AddRoom(Room room);
    Task<Room?> GetRoomAsync(Guid id, CancellationToken ct);
    IQueryable<Equipment> Equipment { get; }
    void AddEquipment(Equipment equipment);
    Task<Equipment?> GetEquipmentAsync(Guid id, CancellationToken ct);
    IQueryable<AppointmentTypeSupply> TypeSupplies { get; }
    // Replaces what one appointment of the practice uses up.
    Task ReplaceTypeSuppliesAsync(Guid appointmentTypeId, IReadOnlyList<AppointmentTypeSupply> supplies, CancellationToken ct);
    Task SaveAsync(CancellationToken ct);
}

public interface ISupplyStore
{
    IQueryable<Supply> Supplies { get; }
    IQueryable<SupplyMovement> Movements { get; }
    void Add(Supply supply);
    // Tracked, so its stock can change.
    Task<Supply?> GetAsync(Guid id, CancellationToken ct);
    Task<List<Supply>> GetManyAsync(IReadOnlyCollection<Guid> ids, CancellationToken ct);
    void AddMovement(SupplyMovement movement);
    Task SaveAsync(CancellationToken ct);
}

public interface IScheduleStore
{
    IQueryable<ScheduleBlock> Blocks { get; }
    Task ReplaceBlocksAsync(Guid professionalId, IReadOnlyList<ScheduleBlock> blocks, CancellationToken ct);
    IQueryable<ScheduleBlockout> Blockouts { get; }
    Task<ScheduleBlockout> AddBlockoutAsync(ScheduleBlockout blockout, CancellationToken ct);
    Task DeleteBlockoutAsync(Guid id, CancellationToken ct);
}

// Runs a use case in one database transaction, so a failure halfway leaves nothing half-saved.
public interface IUnitOfWork
{
    Task<T> InTransactionAsync<T>(Func<Task<T>> work, CancellationToken ct);
}

public interface IAppointmentStore
{
    IQueryable<Appointment> Appointments { get; }
    IQueryable<AppointmentChange> Changes { get; }
    Task<Appointment?> GetAsync(Guid id, CancellationToken ct);

    Task<Appointment> BookAsync(Appointment appointment, CancellationToken ct);
    Task SaveAsync(CancellationToken ct);
}

public interface IClientStore
{
    IQueryable<Client> Clients { get; }
    Task<Client> LockAsync(Guid id, CancellationToken ct);
    Task<int> NextHistoryNumberAsync(CancellationToken ct);
    Task<Client?> GetByUserAsync(Guid userId, CancellationToken ct);
    Task<Client?> GetAsync(Guid id, CancellationToken ct);
    Task<Client> AddAsync(Client client, CancellationToken ct);
    Task SaveAsync(CancellationToken ct);
}

public interface IMedicalRecordStore
{
    Task<MedicalRecord?> GetByClientAsync(Guid clientId, CancellationToken ct);
    void Add(MedicalRecord record);
    Task SaveAsync(CancellationToken ct);
}

public interface IBookingRequestStore
{
    IQueryable<BookingRequest> Entries { get; }
    Task<BookingRequest> AddAsync(BookingRequest request, CancellationToken ct);
    Task<BookingRequest?> GetAsync(Guid id, CancellationToken ct);
    Task SaveAsync(CancellationToken ct);
    Task LinkDocumentAsync(string documentNumber, Guid clientId, CancellationToken ct);
    // Deletes the patient's requests that never became an appointment; returns how many.
    Task<int> RemovePendingAsync(Guid userId, CancellationToken ct);
    Task<int> RemoveOpenAsync(Guid clientId, string documentNumber, CancellationToken ct);
    // Deletes requests that never became an appointment and whose time passed before the given moment.
    Task<int> RemoveExpiredAsync(DateTimeOffset before, CancellationToken ct);
}

public interface IWaitlistStore
{
    IQueryable<WaitlistEntry> Entries { get; }
    Task<WaitlistEntry> AddAsync(WaitlistEntry entry, CancellationToken ct);
    Task<WaitlistEntry?> GetAsync(Guid id, CancellationToken ct);
    Task SaveAsync(CancellationToken ct);
    Task<int> RemoveForClientAsync(Guid clientId, CancellationToken ct);
    // Deletes cancelled or accepted entries created before the given moment.
    Task<int> RemoveClosedAsync(DateTimeOffset before, CancellationToken ct);
}

public interface IClinicalStore
{
    IQueryable<Diagnosis> Diagnoses { get; }
    Task<Encounter?> GetEncounterByAppointmentAsync(Guid appointmentId, CancellationToken ct);
    Task<Encounter?> GetEncounterAsync(Guid id, CancellationToken ct);
    Task<Encounter> AddEncounterAsync(Encounter encounter, CancellationToken ct);
    Task ReplaceDiagnosesAsync(Guid encounterId, IReadOnlyList<Guid> diagnosisIds, CancellationToken ct);
    IQueryable<Encounter> Encounters { get; }
    IQueryable<ClinicalEntry> Entries { get; }
    IQueryable<ClinicalAccess> Accesses { get; }
    Task<ClinicalAttachment?> GetAttachmentAsync(Guid id, CancellationToken ct);
    Task AppendAsync(ClinicalEntry entry, ClinicalAttachment? attachment, CancellationToken ct);
    Task<ProfessionalSignature?> GetSignatureAsync(Guid id, CancellationToken ct);
    // Stores a new handwritten signature (never overwriting an old one, which signed pages may cite) and makes it
    // the professional's current one; null just stops using one.
    Task SetSignatureAsync(Guid userId, ProfessionalSignature? signature, CancellationToken ct);
    Task RecordAccessAsync(ClinicalAccess access, CancellationToken ct);
    Task<int> ImportDiagnosesAsync(IReadOnlyList<(string Code, string Name)> rows, CancellationToken ct);
    Task SaveAsync(CancellationToken ct);
}

public interface IBillingStore
{
    IQueryable<Fee> Fees { get; }
    IQueryable<FeeRow> FeeRows(DateOnly today);
    Task<Fee?> GetCurrentFeeAsync(Guid appointmentTypeId, DateOnly today, string? payer, CancellationToken ct);
    Task RemoveFeesEffectiveFromAsync(Guid appointmentTypeId, DateOnly day, string? payer, Guid? keepId, CancellationToken ct);
    Task<Fee> AddFeeAsync(Fee fee, CancellationToken ct);
    Task<Invoice> AddInvoiceAsync(Invoice invoice, CancellationToken ct);
    // Tracked, with its items and payments.
    Task<Invoice?> GetInvoiceAsync(Guid id, CancellationToken ct);
    IQueryable<Invoice> Invoices { get; }
    IQueryable<InvoicePayment> Payments { get; }
    void AddPayment(InvoicePayment payment);
    void AddItem(InvoiceItem item);
    void RemoveItems(IEnumerable<InvoiceItem> items);
    IQueryable<Receipt> Receipts { get; }
    void AddReceipt(Receipt receipt);
    Task<Receipt?> GetReceiptAsync(Guid id, CancellationToken ct);
    // Tracked invoices with their items, payments and plans.
    Task<List<Invoice>> GetInvoicesAsync(IReadOnlyCollection<Guid> ids, CancellationToken ct);
    IQueryable<PaymentPlan> Plans { get; }
    void AddPlan(PaymentPlan plan);
    IQueryable<CashSession> CashSessions { get; }
    Task<CashSession?> GetCashSessionAsync(Guid id, CancellationToken ct);
    void AddCashSession(CashSession session);
    void AddCashMovement(CashMovement movement);
    IQueryable<CardSettlement> Settlements { get; }
    IQueryable<CardSettlementLine> SettlementLines { get; }
    Task<CardSettlementLine?> GetSettlementLineAsync(Guid id, CancellationToken ct);
    void AddSettlement(CardSettlement settlement);
    Task SaveAsync(CancellationToken ct);
}

// The card processor that settles card payments (Prisma, Fiserv…), or a simulation of it.
public interface ICardProcessor
{
    bool Simulated { get; }
    // False while the clinic has no processor connected: there is no settlement to import.
    bool Available { get; }
    Task<IReadOnlyList<SettlementLineData>> SettlementAsync(CardBrand brand, DateOnly from, DateOnly to, CancellationToken ct);
}

public record SettlementLineData(string Batch, string Coupon, int Installments, DateOnly ChargedOn, DateOnly PaidOn, decimal Gross, decimal Fee);

// The tax authority that numbers and authorizes fiscal vouchers (AFIP/ARCA web services, or a simulation).
public interface IFiscalAuthority
{
    // False while the clinic has no ARCA certificate connected: invoices cannot be authorized.
    bool Available { get; }
    Task<FiscalAuthorization> AuthorizeAsync(FiscalRequest request, CancellationToken ct);
}

public record FiscalRequest(string TaxId, int PointOfSale, FiscalVoucherType Type, decimal Amount, string CustomerDocument, DateOnly Date);
public record FiscalAuthorization(int Number, string Cae, DateOnly CaeDueDate, bool Simulated);

public interface IClinicSettingsStore
{
    // Returns the tracked settings row, creating it from the configured clinic the first time.
    Task<ClinicSettings> GetAsync(CancellationToken ct);
    Task SaveAsync(CancellationToken ct);
}

public interface IConsentStore
{
    IQueryable<LegalEdition> Editions { get; }
    IQueryable<PrivacyEvent> Events { get; }
    IQueryable<PrivacyRequest> Requests { get; }
    IQueryable<RetentionReview> Reviews { get; }
    Task ArchiveAsync(LegalEdition edition, CancellationToken ct);
    void Track(PrivacyEvent receipt);
    void AddRequest(PrivacyRequest request);
    void AddReview(RetentionReview review);
    Task<int> PurgeAsync(DateTimeOffset? permissions, DateTimeOffset? requests, CancellationToken ct);
    IQueryable<PrivacyConsent> Consents { get; }
    Task AddAsync(PrivacyConsent consent, CancellationToken ct);
}

public interface IAuditStore
{
    Task RecordAsync(Guid? userId, string action, string entity, string? entityId, string? detail, CancellationToken ct);
    IQueryable<AuditEntry> Entries { get; }
}
