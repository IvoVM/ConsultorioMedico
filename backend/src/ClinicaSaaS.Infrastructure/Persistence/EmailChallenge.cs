namespace ClinicaSaaS.Infrastructure.Persistence;

internal sealed class EmailChallenge
{
    public required string DestinationKey { get; init; }
    public Guid Id { get; init; }
    public required string Proof { get; init; }
    public DateTimeOffset WindowStart { get; init; }
    public DateTimeOffset SentAt { get; init; }
    public int Sends { get; init; }
    public int Attempts { get; set; }
}
