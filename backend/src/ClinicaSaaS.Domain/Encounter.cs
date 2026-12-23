using ClinicaSaaS.Infrastructure.Identity;

namespace ClinicaSaaS.Domain;

public class Encounter
{
    public Guid Id { get; set; }
    public Guid AppointmentId { get; set; }
    public Guid ClientId { get; set; }
    public Guid ProfessionalId { get; set; }
    public Guid? SpecialtyId { get; set; }
    public string? Note { get; set; }
    // What was indicated: treatment, medication, studies (Ley 26.529, art. 15 f).
    public string? Plan { get; set; }
    public string? BloodPressure { get; set; }
    public int? HeartRate { get; set; }
    public decimal? Temperature { get; set; }
    public decimal? WeightKg { get; set; }
    public DateOnly? TreatmentThrough { get; set; }
    public DateTimeOffset? TreatmentEndedAt { get; set; }
    public bool IsClosed { get; set; }
    public DateTimeOffset CreatedAt { get; set; }


    public virtual Appointment Appointment { get; set; } = null!;
    public virtual Client Client { get; set; } = null!;
    public virtual TenantUser Professional { get; set; } = null!;
    public virtual Specialty? Specialty { get; set; }
    public virtual List<EncounterDiagnosis> Diagnoses { get; set; } = [];
    public virtual ICollection<Prescription> Prescriptions { get; set; } = [];
}
