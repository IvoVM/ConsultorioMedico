using ClinicaSaaS.Services;

namespace ClinicaSaaS.Infrastructure.Persistence;

// One declaration per request, even if registration is abandoned. Only a successful
// code check establishes control of the number. Do not attach this to a patient by DNI.
internal sealed class SmsConsentReceipt
{
    public Guid Id { get; init; }
    public required string PhoneKey { get; init; }
    public required string NoticeVersion { get; init; }
    public required string NoticeId { get; init; }
    public required string Text { get; init; }
    public SmsConsentSource Source { get; init; }
    public bool Simulated { get; init; }
    public DateTimeOffset AcceptedAt { get; init; }
    public DateTimeOffset? VerifiedAt { get; set; }
}
