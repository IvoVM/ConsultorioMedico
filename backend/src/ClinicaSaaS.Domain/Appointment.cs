using ClinicaSaaS.Infrastructure.Identity;

namespace ClinicaSaaS.Domain;

public class Appointment : Auditable
{
    public Guid Id { get; set; }
    public Guid ClientId { get; set; }
    public Guid ProfessionalId { get; set; }
    public Guid LocationId { get; set; }
    public Guid AppointmentTypeId { get; set; }
    public DateTimeOffset Start { get; set; }
    public DateTimeOffset End { get; set; }
    public AppointmentStatus Status { get; set; } = AppointmentStatus.Booked;
    public DateTimeOffset? WhatsAppConfirmedStart { get; set; }
    public DateTimeOffset? WhatsAppRemindedStart { get; set; }
    public DateTimeOffset? WhatsAppRetryAt { get; set; }
    public int WhatsAppAttempts { get; set; }
    public string? VisitReason { get; set; }
    public Guid? InsurerId { get; set; }
    public string? MemberNumber { get; set; }
    public bool? CoverageAccepted { get; set; }
    public bool IsOverbook { get; set; }
    public Guid? RoomId { get; set; }
    public Guid? EquipmentId { get; set; }


    public virtual Client Client { get; set; } = null!;
    public virtual Insurer? Insurer { get; set; }
    public virtual TenantUser Professional { get; set; } = null!;
    public virtual Location Location { get; set; } = null!;
    public virtual AppointmentType AppointmentType { get; set; } = null!;
    public virtual Room? Room { get; set; }
    public virtual Equipment? Equipment { get; set; }
    public virtual Encounter? Encounter { get; set; }
    public virtual Invoice? Invoice { get; set; }
    public virtual ICollection<AppointmentChange> Changes { get; set; } = [];
}
