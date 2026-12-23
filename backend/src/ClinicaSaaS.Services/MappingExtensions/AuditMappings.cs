using ClinicaSaaS.Domain;

namespace ClinicaSaaS.Services.MappingExtensions;

public static class AuditMappings
{
    // Hide legacy emergency narratives before searching, sorting or returning administrative logs.
    public static IQueryable<AuditEntry> ForAdministration(this IQueryable<AuditEntry> query) =>
        query.Select(a => new AuditEntry
        {
            Id = a.Id, UserId = a.UserId, Action = a.Action, Entity = a.Entity, EntityId = a.EntityId,
            Timestamp = a.Timestamp, Detail = a.Entity == "Historia" && a.Action == "urgencia" ? null : a.Detail
        });

    public static IQueryable<AuditEntryDto> ToAuditDtos(this IQueryable<AuditEntry> query) =>
        query.Select(a => new AuditEntryDto(a.Id, a.UserId, a.Action, a.Entity, a.EntityId, a.Detail, a.Timestamp));
}
