using System.Security.Cryptography;
using Microsoft.Extensions.Caching.Memory;

namespace ClinicaSaaS.Infrastructure.Identity;

// Local demo only. Never return a verification code to the requesting client.
internal sealed class DemoSmsGateway(IMemoryCache codes) : ISmsGateway
{
    public bool Simulated => true;

    public Task<string> StartAsync(string destination, CancellationToken ct)
    {
        var id = Guid.NewGuid().ToString("N");
        var code = RandomNumberGenerator.GetInt32(1_000_000).ToString("D6");
        codes.Set(id, code, TimeSpan.FromMinutes(10));
        Console.WriteLine($"[DEMO SMS] ***{destination[^2..]} · {code}");
        return Task.FromResult(id);
    }

    public Task<bool> CheckAsync(string verificationId, string code, CancellationToken ct) =>
        Task.FromResult(codes.TryGetValue<string>(verificationId, out var expected) && code == expected);
}
