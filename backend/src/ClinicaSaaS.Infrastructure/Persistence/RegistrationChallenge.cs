namespace ClinicaSaaS.Infrastructure.Persistence;

// Only short-lived registration state. No SMS code, raw document or phone is stored here.
internal sealed class RegistrationChallenge
{
    public required string PhoneKey { get; init; }
    public required string DocumentKey { get; init; }
    public Guid Id { get; init; }
    public string? ProviderId { get; set; }
    public DateTimeOffset WindowStart { get; init; }
    public DateTimeOffset SentAt { get; init; }
    public int Sends { get; init; }
    public int Attempts { get; set; }
}
