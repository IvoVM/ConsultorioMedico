using ClinicaSaaS.Domain;
using ClinicaSaaS.Infrastructure.Identity;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage.ValueConversion;

namespace ClinicaSaaS.Infrastructure.Persistence;

public class TenantDbContext(DbContextOptions<TenantDbContext> options)
    : IdentityDbContext<TenantUser, IdentityRole<Guid>, Guid>(options)
{
    public DbSet<Location> Locations => Set<Location>();
    public DbSet<MedicalService> MedicalServices => Set<MedicalService>();
    public DbSet<Room> Rooms => Set<Room>();
    public DbSet<Equipment> Equipment => Set<Equipment>();
    public DbSet<Supply> Supplies => Set<Supply>();
    public DbSet<AppointmentTypeSupply> AppointmentTypeSupplies => Set<AppointmentTypeSupply>();
    public DbSet<SupplyMovement> SupplyMovements => Set<SupplyMovement>();
    public DbSet<Specialty> Specialties => Set<Specialty>();
    public DbSet<AppointmentType> AppointmentTypes => Set<AppointmentType>();
    public DbSet<ScheduleBlock> ScheduleBlocks => Set<ScheduleBlock>();
    public DbSet<ScheduleBlockout> ScheduleBlockouts => Set<ScheduleBlockout>();
    public DbSet<Employee> Employees => Set<Employee>();
    public DbSet<Insurer> Insurers => Set<Insurer>();
    public DbSet<Client> Clients => Set<Client>();
    public DbSet<MedicalRecord> MedicalRecords => Set<MedicalRecord>();
    public DbSet<Appointment> Appointments => Set<Appointment>();
    public DbSet<AppointmentChange> AppointmentChanges => Set<AppointmentChange>();
    public DbSet<BookingRequest> BookingRequests => Set<BookingRequest>();
    public DbSet<WaitlistEntry> WaitlistEntries => Set<WaitlistEntry>();
    public DbSet<Diagnosis> Diagnoses => Set<Diagnosis>();
    public DbSet<Encounter> Encounters => Set<Encounter>();
    public DbSet<EncounterDiagnosis> EncounterDiagnoses => Set<EncounterDiagnosis>();
    public DbSet<Prescription> Prescriptions => Set<Prescription>();
    public DbSet<PrescriptionItem> PrescriptionItems => Set<PrescriptionItem>();
    public DbSet<ClinicalEntry> ClinicalEntries => Set<ClinicalEntry>();
    public DbSet<ClinicalAttachment> ClinicalAttachments => Set<ClinicalAttachment>();
    public DbSet<ProfessionalSignature> ProfessionalSignatures => Set<ProfessionalSignature>();
    public DbSet<ClinicalAccess> ClinicalAccesses => Set<ClinicalAccess>();
    public DbSet<Fee> Fees => Set<Fee>();
    public DbSet<Invoice> Invoices => Set<Invoice>();
    public DbSet<InvoiceItem> InvoiceItems => Set<InvoiceItem>();
    public DbSet<InvoicePayment> InvoicePayments => Set<InvoicePayment>();
    public DbSet<Receipt> Receipts => Set<Receipt>();
    public DbSet<PaymentPlan> PaymentPlans => Set<PaymentPlan>();
    public DbSet<PlanInstallment> PlanInstallments => Set<PlanInstallment>();
    public DbSet<CashSession> CashSessions => Set<CashSession>();
    public DbSet<CashMovement> CashMovements => Set<CashMovement>();
    public DbSet<CardSettlement> CardSettlements => Set<CardSettlement>();
    public DbSet<CardSettlementLine> CardSettlementLines => Set<CardSettlementLine>();
    public DbSet<AuditEntry> AuditEntries => Set<AuditEntry>();
    internal DbSet<SmsConsentReceipt> SmsConsentReceipts => Set<SmsConsentReceipt>();
    internal DbSet<EmailChallenge> EmailChallenges => Set<EmailChallenge>();
    internal DbSet<RegistrationChallenge> RegistrationChallenges => Set<RegistrationChallenge>();
    public DbSet<RefreshSession> RefreshSessions => Set<RefreshSession>();
    public DbSet<ClinicSettings> ClinicSettings => Set<ClinicSettings>();
    public DbSet<LegalEdition> LegalEditions => Set<LegalEdition>();
    public DbSet<PrivacyEvent> PrivacyEvents => Set<PrivacyEvent>();
    public DbSet<PrivacyRequest> PrivacyRequests => Set<PrivacyRequest>();
    public DbSet<RetentionReview> RetentionReviews => Set<RetentionReview>();
    public DbSet<PrivacyConsent> PrivacyConsents => Set<PrivacyConsent>();

    protected override void ConfigureConventions(ModelConfigurationBuilder configurationBuilder)
    {
        UtcDates.Apply(configurationBuilder);
    }

    protected override void OnModelCreating(ModelBuilder builder)
    {
        base.OnModelCreating(builder);
        builder.Entity<SmsConsentReceipt>(e =>
        {
            e.HasIndex(x => x.AcceptedAt);
            e.HasIndex(x => x.PhoneKey);
            e.Property(x => x.PhoneKey).HasMaxLength(64);
            e.Property(x => x.NoticeVersion).HasMaxLength(20);
            e.Property(x => x.NoticeId).HasMaxLength(64);
            e.Property(x => x.Source).HasConversion<string>().HasMaxLength(16);
        });
        builder.Entity<EmailChallenge>(e =>
        {
            e.HasKey(x => x.DestinationKey);
            e.HasIndex(x => x.SentAt);
            e.Property(x => x.DestinationKey).HasMaxLength(64);
            e.Property(x => x.Proof).HasMaxLength(64);
        });
        builder.Entity<RegistrationChallenge>(e =>
        {
            e.HasKey(x => x.PhoneKey);
            e.HasIndex(x => x.SentAt);
            e.Property(x => x.PhoneKey).HasMaxLength(64);
            e.Property(x => x.DocumentKey).HasMaxLength(64);
            e.Property(x => x.ProviderId).HasMaxLength(64);
        });
        builder.Entity<TenantUser>(e =>
        {
            e.Property(u => u.VerifiedEmail).HasMaxLength(254);
            e.HasIndex(u => u.VerifiedEmail).IsUnique();
            e.Property(u => u.PendingDocument).HasMaxLength(20);
            e.HasIndex(u => u.PendingDocument).IsUnique();
            e.ToTable("Users");
            e.Property(u => u.FirstName).HasMaxLength(80);
            e.Property(u => u.LastName).HasMaxLength(80);
            e.Property(u => u.Role).HasConversion<string>().HasMaxLength(20);
            e.Ignore(u => u.Name);
            e.HasOne(u => u.Client).WithOne(c => c.User).HasForeignKey<Client>(c => c.UserId).IsRequired(false).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(u => u.Employee).WithOne(x => x.User).HasForeignKey<Employee>(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
        });
        builder.Entity<IdentityRole<Guid>>().ToTable("Roles");
        builder.Entity<IdentityUserRole<Guid>>().ToTable("UserRoles");
        builder.Entity<IdentityUserClaim<Guid>>().ToTable("UserClaims");
        builder.Entity<IdentityUserLogin<Guid>>().ToTable("UserLogins");
        builder.Entity<IdentityUserToken<Guid>>().ToTable("UserTokens");
        builder.Entity<IdentityRoleClaim<Guid>>().ToTable("RoleClaims");
        builder.Entity<ClinicSettings>(e =>
        {
            e.Property(c => c.Name).HasMaxLength(120);
            e.Property(c => c.TaxId).HasMaxLength(11);
            e.Property(c => c.TaxCondition).HasConversion<string>().HasMaxLength(30);
            e.Property(c => c.ControllerName).HasMaxLength(160);
            e.Property(c => c.ControllerTaxId).HasMaxLength(11);
            e.Property(c => c.ControllerAddress).HasMaxLength(200);
            e.Property(c => c.ControllerLocality).HasMaxLength(100);
            e.Property(c => c.ControllerProvince).HasMaxLength(100);
            e.Property(c => c.ControllerEmail).HasMaxLength(254);
            e.Property(c => c.ControllerRevision).IsConcurrencyToken();
            e.Property(c => c.PrivacyContact).HasMaxLength(160);
        });
        builder.Entity<LegalEdition>().HasKey(x => x.Version);
        builder.Entity<PrivacyEvent>(e =>
        {
            e.Property(x => x.Action).HasConversion<string>();
            e.Property(x => x.Origin).HasConversion<string>();
            e.HasIndex(x => new { x.UserId, x.At });
            e.HasOne<LegalEdition>().WithMany().HasForeignKey(x => x.Version).OnDelete(DeleteBehavior.Restrict);
        });
        builder.Entity<PrivacyRequest>(e =>
        {
            e.Property(x => x.State).HasConversion<string>().IsConcurrencyToken();
            e.Property(x => x.Kind).HasConversion<string>();
            e.Property(x => x.Origin).HasConversion<string>();
            e.HasIndex(x => x.UserId);
            e.HasIndex(x => new { x.State, x.Due });
        });
        builder.Entity<RetentionReview>().Property(x => x.Area).HasConversion<string>();
        builder.Entity<PrivacyConsent>(e =>
        {
            e.Property(x => x.DocumentNumber).HasMaxLength(20);
            e.Property(x => x.Kind).HasConversion<string>().HasMaxLength(30);
            e.Property(x => x.Channel).HasConversion<string>().HasMaxLength(20);
            e.Property(x => x.NoticeVersion).HasMaxLength(20);
            e.HasIndex(x => x.DocumentNumber);
            e.HasIndex(x => x.ClientId);
        });
        builder.Entity<Location>(e =>
        {
            e.Property(l => l.Name).HasMaxLength(120);
            e.Property(l => l.Address).HasMaxLength(200);
        });
        builder.Entity<MedicalService>(e =>
        {
            e.Property(s => s.Name).HasMaxLength(120);
            e.HasOne(s => s.Location).WithMany(l => l.Services).HasForeignKey(s => s.LocationId).OnDelete(DeleteBehavior.Restrict);
        });
        builder.Entity<Room>(e =>
        {
            e.Property(r => r.Name).HasMaxLength(80);
            e.HasIndex(r => new { r.LocationId, r.Name }).IsUnique();
            e.HasOne(r => r.Location).WithMany(l => l.Rooms).HasForeignKey(r => r.LocationId).OnDelete(DeleteBehavior.Restrict);
        });
        builder.Entity<Equipment>(e =>
        {
            e.Property(x => x.Name).HasMaxLength(80);
            e.HasIndex(x => new { x.LocationId, x.Name }).IsUnique();
            e.HasOne(x => x.Location).WithMany(l => l.Equipment).HasForeignKey(x => x.LocationId).OnDelete(DeleteBehavior.Restrict);
        });
        builder.Entity<Supply>(e =>
        {
            e.Property(s => s.Name).HasMaxLength(120);
            e.Property(s => s.Unit).HasMaxLength(20);
            e.Property(s => s.Stock).HasPrecision(12, 2);
            e.Property(s => s.MinStock).HasPrecision(12, 2);
            e.HasIndex(s => s.Name).IsUnique();
        });
        builder.Entity<AppointmentTypeSupply>(e =>
        {
            e.HasKey(x => new { x.AppointmentTypeId, x.SupplyId });
            e.Property(x => x.Quantity).HasPrecision(12, 2);
            e.HasOne(x => x.AppointmentType).WithMany(t => t.Supplies).HasForeignKey(x => x.AppointmentTypeId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(x => x.Supply).WithMany().HasForeignKey(x => x.SupplyId).OnDelete(DeleteBehavior.Restrict);
        });
        builder.Entity<SupplyMovement>(e =>
        {
            e.Property(m => m.Kind).HasConversion<string>().HasMaxLength(20);
            e.Property(m => m.Quantity).HasPrecision(12, 2);
            e.Property(m => m.Note).HasMaxLength(200);
            e.HasIndex(m => new { m.SupplyId, m.At });
            e.HasIndex(m => m.AppointmentId);
            e.HasOne(m => m.Supply).WithMany(s => s.Movements).HasForeignKey(m => m.SupplyId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(m => m.Appointment).WithMany().HasForeignKey(m => m.AppointmentId).OnDelete(DeleteBehavior.SetNull);
            e.HasOne(m => m.User).WithMany().HasForeignKey(m => m.UserId).OnDelete(DeleteBehavior.SetNull);
        });
        builder.Entity<Specialty>(e =>
        {
            e.Property(s => s.Name).HasMaxLength(120);
            e.HasIndex(s => s.Name).IsUnique();
        });
        builder.Entity<AppointmentType>(e =>
        {
            e.Property(t => t.Name).HasMaxLength(120);
            e.Property(t => t.Code).HasMaxLength(20);
            e.HasOne(t => t.Specialty).WithMany(s => s.AppointmentTypes).HasForeignKey(t => t.SpecialtyId).OnDelete(DeleteBehavior.SetNull);
            e.HasOne(t => t.Equipment).WithMany().HasForeignKey(t => t.EquipmentId).OnDelete(DeleteBehavior.Restrict);
        });
        builder.Entity<ScheduleBlock>(e =>
        {
            e.Property(b => b.Day).HasConversion<string>().HasMaxLength(12);
            e.HasIndex(b => b.ProfessionalId);
            e.HasOne(b => b.Professional).WithMany(u => u.ScheduleBlocks).HasForeignKey(b => b.ProfessionalId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(b => b.Location).WithMany(l => l.ScheduleBlocks).HasForeignKey(b => b.LocationId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(b => b.AppointmentType).WithMany(t => t.ScheduleBlocks).HasForeignKey(b => b.AppointmentTypeId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(b => b.Room).WithMany().HasForeignKey(b => b.RoomId).OnDelete(DeleteBehavior.Restrict);
        });
        builder.Entity<ScheduleBlockout>(e =>
            e.HasOne(b => b.Professional).WithMany(u => u.ScheduleBlockouts).HasForeignKey(b => b.ProfessionalId).OnDelete(DeleteBehavior.Restrict));
        builder.Entity<Employee>(e =>
        {
            e.Property(x => x.LicenseNumber).HasMaxLength(40);
            e.Property(x => x.DocumentNumber).HasMaxLength(20);
            e.HasIndex(x => x.UserId).IsUnique();
            e.HasIndex(x => x.DocumentNumber).IsUnique();
            e.HasOne(x => x.Specialty).WithMany(s => s.Employees).HasForeignKey(x => x.SpecialtyId).OnDelete(DeleteBehavior.SetNull);
            e.HasMany(x => x.Insurers).WithMany().UsingEntity(join => join.ToTable("EmployeeInsurers"));
            e.HasOne<ProfessionalSignature>().WithMany().HasForeignKey(x => x.SignatureId).OnDelete(DeleteBehavior.Restrict);
        });
        builder.Entity<Insurer>(e =>
        {
            e.Property(i => i.Name).HasMaxLength(120);
            e.HasIndex(i => i.Name).IsUnique();
        });
        builder.Entity<Client>(e =>
        {
            e.Property(c => c.FirstName).HasMaxLength(80);
            e.Property(c => c.LastName).HasMaxLength(80);
            e.Property(c => c.DocumentNumber).HasMaxLength(20);
            e.Property(c => c.Phone).HasMaxLength(30);
            e.HasIndex(c => c.UserId).IsUnique();
            e.HasIndex(c => c.DocumentNumber).IsUnique();
            e.Property(c => c.ActivationHash).HasMaxLength(64);
            e.Property(c => c.DocumentNumber).IsConcurrencyToken();
            e.Property(c => c.UserId).IsConcurrencyToken();
            e.HasIndex(c => c.HistoryNumber).IsUnique();
        });
        builder.Entity<MedicalRecord>(e =>
        {
            e.Property(r => r.HealthInsurance).HasMaxLength(120);
            e.Property(r => r.MemberNumber).HasMaxLength(40);
            e.Property(r => r.EmergencyContact).HasMaxLength(120);
            e.Property(r => r.EmergencyPhone).HasMaxLength(30);
            e.HasIndex(r => r.ClientId).IsUnique();
            e.HasOne(r => r.Client).WithOne(c => c.Record).HasForeignKey<MedicalRecord>(r => r.ClientId).OnDelete(DeleteBehavior.Cascade);
        });
        builder.Entity<AppointmentChange>(e =>
        {
            Audited(e);
            e.Property(c => c.Status).HasConversion<string>().HasMaxLength(20);
            e.HasIndex(c => c.AppointmentId);
            e.HasOne(c => c.Appointment).WithMany(a => a.Changes).HasForeignKey(c => c.AppointmentId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(c => c.Professional).WithMany().HasForeignKey(c => c.ProfessionalId).OnDelete(DeleteBehavior.Restrict);
        });
        builder.Entity<Appointment>(e =>
        {
            Audited(e);
            e.Property(a => a.Status).HasConversion<string>().HasMaxLength(20);
            e.Property(a => a.VisitReason).HasMaxLength(500);
            e.Property(a => a.MemberNumber).HasMaxLength(40);
            e.HasOne(a => a.Insurer).WithMany().HasForeignKey(a => a.InsurerId).OnDelete(DeleteBehavior.SetNull);
            e.HasIndex(a => new { a.ProfessionalId, a.Start });
            e.HasOne(a => a.Client).WithMany(c => c.Appointments).HasForeignKey(a => a.ClientId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(a => a.Professional).WithMany(u => u.Appointments).HasForeignKey(a => a.ProfessionalId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(a => a.Location).WithMany(l => l.Appointments).HasForeignKey(a => a.LocationId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(a => a.AppointmentType).WithMany(t => t.Appointments).HasForeignKey(a => a.AppointmentTypeId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(a => a.Room).WithMany().HasForeignKey(a => a.RoomId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(a => a.Equipment).WithMany().HasForeignKey(a => a.EquipmentId).OnDelete(DeleteBehavior.Restrict);
        });
        builder.Entity<BookingRequest>(e =>
        {
            e.HasIndex(r => r.RequestedById);
            Audited(e);
            e.Property(r => r.Status).HasConversion<string>().HasMaxLength(20);
            e.Property(r => r.Name).HasMaxLength(160);
            e.Property(r => r.Phone).HasMaxLength(30);
            e.Property(r => r.DocumentNumber).HasMaxLength(20);
            e.Property(r => r.MemberNumber).HasMaxLength(40);
            e.Property(r => r.RejectionReason).HasMaxLength(400);
            e.HasIndex(r => r.DocumentNumber);
            e.HasIndex(r => new { r.Status, r.Start });
            e.HasOne(r => r.Specialty).WithMany().HasForeignKey(r => r.SpecialtyId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(r => r.Professional).WithMany().HasForeignKey(r => r.ProfessionalId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(r => r.Location).WithMany().HasForeignKey(r => r.LocationId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(r => r.AppointmentType).WithMany().HasForeignKey(r => r.AppointmentTypeId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(r => r.Insurer).WithMany().HasForeignKey(r => r.InsurerId).OnDelete(DeleteBehavior.SetNull);
            e.HasOne(r => r.Client).WithMany().HasForeignKey(r => r.ClientId).OnDelete(DeleteBehavior.SetNull);
            e.HasOne(r => r.Appointment).WithMany().HasForeignKey(r => r.AppointmentId).OnDelete(DeleteBehavior.SetNull);
        });
        builder.Entity<WaitlistEntry>(e =>
        {
            e.Property(w => w.Status).HasConversion<string>().HasMaxLength(20);
            e.HasOne(w => w.Client).WithMany(c => c.WaitlistEntries).HasForeignKey(w => w.ClientId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(w => w.Professional).WithMany(u => u.WaitlistEntries).HasForeignKey(w => w.ProfessionalId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(w => w.Location).WithMany(l => l.WaitlistEntries).HasForeignKey(w => w.LocationId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(w => w.Specialty).WithMany(s => s.WaitlistEntries).HasForeignKey(w => w.SpecialtyId).OnDelete(DeleteBehavior.Restrict);
        });
        builder.Entity<Diagnosis>(e =>
        {
            e.Property(d => d.Code).HasMaxLength(10);
            e.Property(d => d.Name).HasMaxLength(300);
            e.HasIndex(d => d.Code).IsUnique();
        });
        builder.Entity<Encounter>(e =>
        {
            e.Property(x => x.IsClosed).IsConcurrencyToken();
            e.Property(x => x.Note).HasMaxLength(4000);
            e.Property(x => x.Plan).HasMaxLength(4000);
            e.Property(x => x.BloodPressure).HasMaxLength(20);
            e.Property(x => x.Temperature).HasPrecision(4, 1);
            e.Property(x => x.WeightKg).HasPrecision(5, 2);
            e.HasIndex(x => x.AppointmentId).IsUnique();
            e.HasOne(x => x.Appointment).WithOne(a => a.Encounter).HasForeignKey<Encounter>(x => x.AppointmentId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(x => x.Client).WithMany(c => c.Encounters).HasForeignKey(x => x.ClientId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(x => x.Professional).WithMany(u => u.Encounters).HasForeignKey(x => x.ProfessionalId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(x => x.Specialty).WithMany(s => s.Encounters).HasForeignKey(x => x.SpecialtyId).OnDelete(DeleteBehavior.Restrict);
        });
        builder.Entity<EncounterDiagnosis>(e =>
        {
            e.HasKey(x => new { x.EncounterId, x.DiagnosisId });
            e.HasOne(x => x.Encounter).WithMany(x => x.Diagnoses).HasForeignKey(x => x.EncounterId);
            e.HasOne(x => x.Diagnosis).WithMany(d => d.EncounterDiagnoses).HasForeignKey(x => x.DiagnosisId);
        });
        builder.Entity<Prescription>(e =>
        {
            e.Property(p => p.Instructions).HasMaxLength(1000);
            e.HasOne(p => p.Encounter).WithMany(x => x.Prescriptions).HasForeignKey(p => p.EncounterId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(p => p.Client).WithMany(c => c.Prescriptions).HasForeignKey(p => p.ClientId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(p => p.Professional).WithMany(u => u.Prescriptions).HasForeignKey(p => p.ProfessionalId).OnDelete(DeleteBehavior.Restrict);
        });
        builder.Entity<PrescriptionItem>(e =>
        {
            e.Property(i => i.Medication).HasMaxLength(120);
            e.Property(i => i.Dose).HasMaxLength(60);
            e.Property(i => i.Frequency).HasMaxLength(60);
            e.Property(i => i.Duration).HasMaxLength(60);
            e.HasOne(i => i.Prescription).WithMany(p => p.Items).HasForeignKey(i => i.PrescriptionId);
        });
        builder.Entity<Fee>(e =>
        {
            e.Property(f => f.Amount).HasPrecision(12, 2);
            e.Property(f => f.Copay).HasPrecision(12, 2);
            e.Property(f => f.Payer).HasMaxLength(120);
            e.HasOne(f => f.AppointmentType).WithMany(t => t.Fees).HasForeignKey(f => f.AppointmentTypeId).OnDelete(DeleteBehavior.Restrict);
        });
        builder.Entity<Invoice>(e =>
        {
            e.Property(i => i.Total).HasPrecision(12, 2);
            e.Property(i => i.Discount).HasPrecision(12, 2);
            e.Property(i => i.InsurerAmount).HasPrecision(12, 2);
            e.Property(i => i.Insurer).HasMaxLength(120);
            e.Property(i => i.Status).HasConversion<string>().HasMaxLength(20);
            e.Property(i => i.VoucherType).HasConversion<string>().HasMaxLength(20);
            e.Property(i => i.CreditNoteType).HasConversion<string>().HasMaxLength(20);
            e.Property(i => i.Cae).HasMaxLength(14);
            e.Property(i => i.CreditNoteCae).HasMaxLength(14);
            e.Property(i => i.VoidReason).HasMaxLength(300);
            e.HasIndex(i => i.AppointmentId).IsUnique();
            // The tax authority numbers each voucher type per point of sale, so a number is never repeated there.
            e.HasIndex(i => new { i.PointOfSale, i.VoucherType, i.Number }).IsUnique().HasFilter("\"Number\" IS NOT NULL");
            e.HasIndex(i => new { i.PointOfSale, i.CreditNoteType, i.CreditNoteNumber }).IsUnique().HasFilter("\"CreditNoteNumber\" IS NOT NULL");
            e.HasOne(i => i.Appointment).WithOne(a => a.Invoice).HasForeignKey<Invoice>(i => i.AppointmentId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(i => i.Client).WithMany(c => c.Invoices).HasForeignKey(i => i.ClientId).OnDelete(DeleteBehavior.Restrict);
        });
        builder.Entity<InvoiceItem>(e =>
        {
            e.Property(i => i.Description).HasMaxLength(160);
            e.Property(i => i.UnitPrice).HasPrecision(12, 2);
            e.Property(i => i.Amount).HasPrecision(12, 2);
            e.HasOne(i => i.Invoice).WithMany(i => i.Items).HasForeignKey(i => i.InvoiceId);
        });
        builder.Entity<InvoicePayment>(e =>
        {
            e.Property(p => p.Amount).HasPrecision(12, 2);
            e.Property(p => p.Method).HasConversion<string>().HasMaxLength(20);
            e.HasIndex(p => p.PaidAt);
            e.HasOne(p => p.Invoice).WithMany(i => i.Payments).HasForeignKey(p => p.InvoiceId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(p => p.Receipt).WithMany(r => r.Allocations).HasForeignKey(p => p.ReceiptId).OnDelete(DeleteBehavior.Restrict);
        });
        builder.Entity<Receipt>(e =>
        {
            e.Property(r => r.Amount).HasPrecision(12, 2);
            e.Property(r => r.Method).HasConversion<string>().HasMaxLength(20);
            e.Property(r => r.CardBrand).HasConversion<string>().HasMaxLength(20);
            e.Property(r => r.CardBatch).HasMaxLength(20);
            e.Property(r => r.CardCoupon).HasMaxLength(20);
            e.Property(r => r.Note).HasMaxLength(200);
            e.HasIndex(r => new { r.ClientId, r.PaidAt });
            e.HasIndex(r => r.PaidAt);
            e.HasIndex(r => new { r.CardBrand, r.CardBatch, r.CardCoupon });
            e.HasOne(r => r.Client).WithMany().HasForeignKey(r => r.ClientId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(r => r.Location).WithMany().HasForeignKey(r => r.LocationId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(r => r.CashSession).WithMany().HasForeignKey(r => r.CashSessionId).OnDelete(DeleteBehavior.Restrict);
        });
        builder.Entity<PaymentPlan>(e =>
        {
            e.Property(p => p.Amount).HasPrecision(12, 2);
            e.Property(p => p.PaidBefore).HasPrecision(12, 2);
            e.HasOne(p => p.Invoice).WithMany(i => i.Plans).HasForeignKey(p => p.InvoiceId).OnDelete(DeleteBehavior.Cascade);
        });
        builder.Entity<PlanInstallment>(e =>
        {
            e.Property(i => i.Amount).HasPrecision(12, 2);
            e.HasOne(i => i.Plan).WithMany(p => p.Installments).HasForeignKey(i => i.PlanId).OnDelete(DeleteBehavior.Cascade);
        });
        builder.Entity<CashSession>(e =>
        {
            e.Property(s => s.Status).HasConversion<string>().HasMaxLength(20);
            e.Property(s => s.OpeningCash).HasPrecision(12, 2);
            e.Property(s => s.ExpectedCash).HasPrecision(12, 2);
            e.Property(s => s.CountedCash).HasPrecision(12, 2);
            e.Property(s => s.Notes).HasMaxLength(500);
            // One open register per site, so every payment there lands in the same drawer.
            e.HasIndex(s => s.LocationId).IsUnique().HasFilter("\"Status\" = 'Open'");
            e.HasIndex(s => s.OpenedAt);
            e.HasOne(s => s.Location).WithMany().HasForeignKey(s => s.LocationId).OnDelete(DeleteBehavior.Restrict);
        });
        builder.Entity<CashMovement>(e =>
        {
            e.Property(m => m.Kind).HasConversion<string>().HasMaxLength(20);
            e.Property(m => m.Method).HasConversion<string>().HasMaxLength(20);
            e.Property(m => m.Amount).HasPrecision(12, 2);
            e.Property(m => m.Description).HasMaxLength(200);
            e.HasOne(m => m.CashSession).WithMany(s => s.Movements).HasForeignKey(m => m.CashSessionId).OnDelete(DeleteBehavior.Cascade);
        });
        builder.Entity<CardSettlement>(e =>
        {
            e.Property(s => s.Brand).HasConversion<string>().HasMaxLength(20);
        });
        builder.Entity<CardSettlementLine>(e =>
        {
            e.Property(l => l.Batch).HasMaxLength(20);
            e.Property(l => l.Coupon).HasMaxLength(20);
            e.Property(l => l.Gross).HasPrecision(12, 2);
            e.Property(l => l.Fee).HasPrecision(12, 2);
            e.Property(l => l.Net).HasPrecision(12, 2);
            e.HasOne(l => l.Settlement).WithMany(s => s.Lines).HasForeignKey(l => l.SettlementId).OnDelete(DeleteBehavior.Cascade);
        });
        builder.HasSequence<int>("HistoryNumbers");
        builder.Entity<ClinicalEntry>(e =>
        {
            e.Property(x => x.Kind).HasConversion<string>().HasMaxLength(20);
            e.Property(x => x.BackgroundKind).HasConversion<string>().HasMaxLength(20);
            e.Property(x => x.ConsentDecision).HasConversion<string>().HasMaxLength(20);
            e.Property(x => x.SpecialtyName).HasMaxLength(120);
            e.Property(x => x.AuthorName).HasMaxLength(160);
            e.Property(x => x.AuthorLicense).HasMaxLength(40);
            e.Property(x => x.Text).HasMaxLength(8000);
            e.Property(x => x.Plan).HasMaxLength(4000);
            e.Property(x => x.BloodPressure).HasMaxLength(20);
            e.Property(x => x.Temperature).HasPrecision(4, 1);
            e.Property(x => x.WeightKg).HasPrecision(5, 2);
            e.Property(x => x.Diagnoses).HasMaxLength(4000);
            e.Property(x => x.AttachmentSha256).HasMaxLength(64);
            e.Property(x => x.PreviousHash).HasMaxLength(64);
            e.Property(x => x.Hash).HasMaxLength(64);
            // One folio per page of a patient's record; two writers racing for the same number cannot both win.
            e.HasIndex(x => new { x.ClientId, x.Folio }).IsUnique();
            e.HasIndex(x => x.EncounterId).IsUnique();
            e.HasIndex(x => x.AmendsId);
            e.HasOne(x => x.Client).WithMany(c => c.ClinicalEntries).HasForeignKey(x => x.ClientId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(x => x.Amends).WithMany().HasForeignKey(x => x.AmendsId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(x => x.Attachment).WithMany().HasForeignKey(x => x.AttachmentId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne<Encounter>().WithMany().HasForeignKey(x => x.EncounterId).OnDelete(DeleteBehavior.Restrict);
            e.Property(x => x.SignatureSha256).HasMaxLength(64);
            e.HasOne<ProfessionalSignature>().WithMany().HasForeignKey(x => x.SignatureId).OnDelete(DeleteBehavior.Restrict);
        });
        builder.Entity<ProfessionalSignature>(e =>
        {
            e.Property(x => x.Sha256).HasMaxLength(64);
            e.HasIndex(x => x.UserId);
            e.HasOne<TenantUser>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Restrict);
        });
        builder.Entity<ClinicalAttachment>(e =>
        {
            e.Property(x => x.Name).HasMaxLength(200);
            e.Property(x => x.ContentType).HasMaxLength(60);
            e.Property(x => x.Sha256).HasMaxLength(64);
            e.HasOne<Client>().WithMany().HasForeignKey(x => x.ClientId).OnDelete(DeleteBehavior.Restrict);
        });
        builder.Entity<ClinicalAccess>(e =>
        {
            e.Property(x => x.UserName).HasMaxLength(160);
            e.Property(x => x.Role).HasConversion<string>().HasMaxLength(20);
            e.Property(x => x.Action).HasConversion<string>().HasMaxLength(20);
            e.Property(x => x.Detail).HasMaxLength(200);
            e.HasIndex(x => new { x.ClientId, x.At });
            e.HasOne<Client>().WithMany().HasForeignKey(x => x.ClientId).OnDelete(DeleteBehavior.Restrict);
        });
        builder.Entity<AuditEntry>(e =>
        {
            e.Property(a => a.Action).HasMaxLength(40);
            e.Property(a => a.Entity).HasMaxLength(40);
            e.Property(a => a.Detail).HasMaxLength(500);
            e.HasIndex(a => a.Timestamp);
        });
        builder.Entity<RefreshSession>(e =>
        {
            e.Property(s => s.TokenHash).HasMaxLength(64);
            e.HasIndex(s => s.UserId);
            e.HasOne(s => s.User).WithMany(u => u.RefreshSessions).HasForeignKey(s => s.UserId).OnDelete(DeleteBehavior.Cascade);
        });
    }

    private static void Audited<T>(Microsoft.EntityFrameworkCore.Metadata.Builders.EntityTypeBuilder<T> e) where T : Auditable
    {
        e.HasOne(x => x.CreatedByUser).WithMany().HasForeignKey(x => x.CreatedBy).OnDelete(DeleteBehavior.SetNull);
        e.HasOne(x => x.UpdatedByUser).WithMany().HasForeignKey(x => x.UpdatedBy).OnDelete(DeleteBehavior.SetNull);
    }
}

file static class UtcDates
{
    public static void Apply(ModelConfigurationBuilder configurationBuilder)
    {
        configurationBuilder.Properties<DateTimeOffset>().HaveConversion<UtcDateConverter>();
        configurationBuilder.Properties<DateTimeOffset?>().HaveConversion<NullableUtcDateConverter>();
    }

    private sealed class UtcDateConverter()
        : ValueConverter<DateTimeOffset, DateTimeOffset>(v => v.ToUniversalTime(), v => v);

    private sealed class NullableUtcDateConverter()
        : ValueConverter<DateTimeOffset?, DateTimeOffset?>(v => v.HasValue ? v.Value.ToUniversalTime() : v, v => v);
}
