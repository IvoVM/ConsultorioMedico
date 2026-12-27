using System.Threading.Channels;
using ClinicaSaaS.Services;

namespace ClinicaSaaS.Api;

// Look up the account off the request path so SMTP latency cannot disclose membership.
public sealed class RecoveryQueue(IServiceScopeFactory scopes, ILogger<RecoveryQueue> log) : BackgroundService, IRecoveryQueue
{
    private readonly Channel<(string Email, Guid Id)> queue = Channel.CreateBounded<(string, Guid)>(100);

    public void Enqueue(string email, Guid id)
    {
        if (!queue.Writer.TryWrite((email, id))) throw new EmailUnavailableException();
    }

    protected override async Task ExecuteAsync(CancellationToken ct)
    {
        await foreach (var item in queue.Reader.ReadAllAsync(ct))
        {
            try
            {
                await using var scope = scopes.CreateAsyncScope();
                await scope.ServiceProvider.GetRequiredService<AuthService>().SendRecoveryAsync(item.Email, item.Id, ct);
            }
            catch (CodeLimitException) { }
            catch (Exception) when (!ct.IsCancellationRequested)
            {
                log.LogWarning("No se pudo procesar una solicitud de recuperación.");
            }
        }
    }
}
