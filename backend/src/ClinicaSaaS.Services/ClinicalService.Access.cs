using ClinicaSaaS.Domain;
using Microsoft.EntityFrameworkCore;

namespace ClinicaSaaS.Services;

public record ClinicalAccessWindow(int BeforeHours, int AfterDays);

public partial class ClinicalService
{
    private DateOnly Today => SchedulingRules.LocalDate(clock.GetUtcNow(), timeZone.Zone);

    private async Task EnsureActiveDoctorAsync(CancellationToken ct)
    {
        var doctor = DoctorId();
        if (!await employees.Employees.AnyAsync(e => e.UserId == doctor && e.IsActive
            && e.User.Role == TenantRole.Doctor && e.LicenseNumber != null && e.LicenseNumber.Trim() != "", ct))
            throw new ForbiddenException("Se requiere un profesional activo con matrícula.");
    }

    // The selected visit must itself be valid to start or resume it. Another booking with the
    // same patient must never make an old, cancelled or reassigned draft available.
    private IQueryable<Appointment> CurrentVisits()
    {
        var doctor = DoctorId();
        var now = clock.GetUtcNow();
        var ahead = now.AddHours(accessWindow.BeforeHours);
        var dayStart = SchedulingRules.Combine(Today, TimeOnly.MinValue, timeZone.Zone).ToUniversalTime();
        var since = now.AddDays(-accessWindow.AfterDays);
        return appointments.Appointments.Where(a => a.ProfessionalId == doctor &&
            (((a.Status == AppointmentStatus.Booked || a.Status == AppointmentStatus.Rescheduled)
                && a.Start <= ahead && a.End > now)
            || ((a.Status == AppointmentStatus.CheckedIn || a.Status == AppointmentStatus.InProgress)
                && a.Start <= ahead && (a.End > now || a.Start >= dayStart))
            || (a.Status == AppointmentStatus.InProgress && a.Start >= since && a.Start <= now
                && a.Encounter != null && a.Encounter.ProfessionalId == doctor && a.Encounter.ClientId == a.ClientId)));
    }

    private IQueryable<Encounter> ActiveTreatments(Guid clientId)
    {
        var today = Today;
        var doctor = DoctorId();
        return clinical.Encounters.Where(e => e.ClientId == clientId && e.ProfessionalId == doctor
            && e.IsClosed && e.TreatmentThrough >= today && e.TreatmentEndedAt == null
            && e.Appointment.ClientId == clientId && e.Appointment.ProfessionalId == doctor
            && e.Appointment.Status == AppointmentStatus.Completed);
    }

    private async Task<bool> HasCareAsync(Guid clientId, CancellationToken ct)
    {
        if (await CurrentVisits().AnyAsync(a => a.ClientId == clientId, ct)) return true;
        var doctor = DoctorId();
        var now = clock.GetUtcNow();
        var since = now.AddDays(-accessWindow.AfterDays);
        if (await appointments.Appointments.AnyAsync(a => a.ClientId == clientId && a.ProfessionalId == doctor
            && a.Status == AppointmentStatus.Completed && a.Start <= now && a.End >= since, ct)) return true;
        return await ActiveTreatments(clientId).AnyAsync(ct);
    }

    private async Task EnsureTreatsAsync(Guid clientId, CancellationToken ct)
    {
        await EnsureActiveDoctorAsync(ct);
        await EnsurePatientExistsAsync(clientId, ct);
        if (await HasCareAsync(clientId, ct)) return;
        var since = clock.GetUtcNow().AddHours(-EmergencyAccessHours);
        if (await clinical.Accesses.AnyAsync(a => a.ClientId == clientId && a.UserId == currentUser.Id
            && a.Action == ClinicalAccessAction.Emergency && a.At > since, ct)) return;
        throw new ForbiddenException("No hay una atención vigente. Si es una urgencia, indicá el motivo para acceder a la historia.");
    }

    private async Task EnsureVisitAsync(Guid appointmentId, Guid clientId, CancellationToken ct)
    {
        await EnsureActiveDoctorAsync(ct);
        if (!await CurrentVisits().AnyAsync(a => a.Id == appointmentId && a.ClientId == clientId, ct))
            throw new ForbiddenException("El turno está fuera del período habilitado para la consulta.");
    }

    // The signed plan stays intact. Ending follow-up removes only the extended access it granted.
    public Task EndTreatmentAsync(Guid patientId, CancellationToken ct) =>
        unitOfWork.InTransactionAsync(async () =>
        {
            await EnsureActiveDoctorAsync(ct);
            await clients.LockAsync(patientId, ct);
            var ids = await ActiveTreatments(patientId).Select(e => e.Id).ToListAsync(ct);
            if (ids.Count == 0) throw new ConflictException("No tenés un seguimiento activo para este paciente.");
            foreach (var id in ids)
            {
                var visit = await clinical.GetEncounterAsync(id, ct) ?? throw new NotFoundException("Consulta no encontrada.");
                visit.TreatmentEndedAt = clock.GetUtcNow();
            }
            await clinical.SaveAsync(ct);
            await LogAsync(patientId, ClinicalAccessAction.EndTreatment, null, ct);
            await audit.RecordAsync(currentUser.Id, "fin de seguimiento", "Historia", patientId.ToString(), null, ct);
            return true;
        }, ct);
}
