using ClinicaSaaS.Infrastructure.Identity;

namespace ClinicaSaaS.Domain;

public class Client
{
    public Guid Id { get; set; }
    public Guid? UserId { get; set; }
    public string FirstName { get; set; } = "";
    public string LastName { get; set; } = "";
    public string DocumentNumber { get; set; } = "";
    public DateOnly BirthDate { get; set; }
    public string Phone { get; set; } = "";
    // A registration or booking creates an administrative file only.
    public int? HistoryNumber { get; set; }
    public DateTimeOffset? HistoryOpenedAt { get; set; }
    public Guid? HistoryOpenedBy { get; set; }
    public DateTimeOffset? IdentityVerifiedAt { get; set; }
    public Guid? IdentityVerifiedBy { get; set; }
    public Guid? ActivationUserId { get; set; }
    public string? ActivationHash { get; set; }
    public DateTimeOffset? ActivationExpiresAt { get; set; }
    public int ActivationAttempts { get; set; }

    public void ClearActivation()
    {
        ActivationUserId = null;
        ActivationHash = null;
        ActivationExpiresAt = null;
        ActivationAttempts = 0;
    }


    public virtual TenantUser? User { get; set; }
    public virtual MedicalRecord? Record { get; set; }
    public virtual ICollection<Appointment> Appointments { get; set; } = [];
    public virtual ICollection<WaitlistEntry> WaitlistEntries { get; set; } = [];
    public virtual ICollection<Encounter> Encounters { get; set; } = [];
    public virtual ICollection<Prescription> Prescriptions { get; set; } = [];
    public virtual ICollection<Invoice> Invoices { get; set; } = [];
    public virtual ICollection<ClinicalEntry> ClinicalEntries { get; set; } = [];
}
