using System.Net;
using System.Net.Mail;
using System.Security.Cryptography;
using System.Text;
using ClinicaSaaS.Infrastructure.Persistence;
using ClinicaSaaS.Services;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;

namespace ClinicaSaaS.Infrastructure.Identity;

internal sealed class EmailCodes(TenantDbContext db, JwtOptions jwt, ICurrentTenant tenant, TimeProvider clock,
    PhonePrivacySettings settings, IConfiguration config) : IEmailCodes
{
    private readonly byte[] key = HKDF.DeriveKey(HashAlgorithmName.SHA256, Encoding.UTF8.GetBytes(jwt.Key), 32,
        info: Encoding.UTF8.GetBytes($"email-codes/v1/{tenant.Slug}/{settings.EmailSimulated}"));

    private string Digest(string input) =>
        Convert.ToHexString(HMACSHA256.HashData(key, Encoding.UTF8.GetBytes(input)));

    public async Task PurgeAsync(CancellationToken ct)
    {
        var cutoff = clock.GetUtcNow().AddMinutes(-10);
        await db.EmailChallenges.Where(c => c.SentAt <= cutoff).ExecuteDeleteAsync(ct);
    }

    public async Task<RegistrationCodeDto> SendAsync(string email, string binding, EmailPurpose purpose, Guid id, CancellationToken ct)
    {
        if (!settings.EmailReady) throw new EmailUnavailableException();
        var destination = Digest($"{purpose}|{email}");
        var code = RandomNumberGenerator.GetInt32(1_000_000).ToString("D6");
        var proof = Digest($"{destination}|{binding}|{id}|{code}");
        var now = clock.GetUtcNow();
        var cutoff = now.AddMinutes(-10);
        var reserved = await db.Database.ExecuteSqlInterpolatedAsync($"""
            INSERT INTO "EmailChallenges" AS c
                ("DestinationKey", "Id", "Proof", "WindowStart", "SentAt", "Sends", "Attempts")
            VALUES ({destination}, {id}, {proof}, {now}, {now}, 1, 0)
            ON CONFLICT ("DestinationKey") DO UPDATE SET
                "Id" = EXCLUDED."Id", "Proof" = EXCLUDED."Proof", "SentAt" = EXCLUDED."SentAt",
                "WindowStart" = CASE WHEN c."WindowStart" <= {cutoff} THEN {now} ELSE c."WindowStart" END,
                "Sends" = CASE WHEN c."WindowStart" <= {cutoff} THEN 1 ELSE c."Sends" + 1 END,
                "Attempts" = 0
            WHERE c."SentAt" <= {now.AddMinutes(-1)} AND (c."WindowStart" <= {cutoff} OR c."Sends" < 3)
            """, ct);
        if (reserved == 0) throw new CodeLimitException();

        if (settings.EmailSimulated)
            Console.WriteLine($"[DEMO EMAIL] {code}");
        else
            await DeliverAsync(email, code, purpose, ct);
        return new(id, 60, settings.EmailSimulated);
    }

    private async Task DeliverAsync(string email, string code, EmailPurpose purpose, CancellationToken ct)
    {
        try
        {
            var action = purpose switch
            {
                EmailPurpose.Recovery => "restablecer tu contraseña",
                EmailPurpose.AddEmail => "agregar este correo a tu cuenta",
                _ => "crear tu cuenta"
            };
            using var message = new MailMessage(config["Smtp:From"]!, email, $"Código para {action}",
                $"Tu código para {action} es {code}. Vence en 10 minutos. No lo compartas. Si no lo pediste, ignorá este correo.");
            using var client = new SmtpClient(config["Smtp:Host"], config.GetValue("Smtp:Port", 587))
            {
                EnableSsl = true,
                Credentials = new NetworkCredential(config["Smtp:Username"], config["Smtp:Password"])
            };
            using var timeout = CancellationTokenSource.CreateLinkedTokenSource(ct);
            timeout.CancelAfter(TimeSpan.FromSeconds(15));
            await client.SendMailAsync(message, timeout.Token);
        }
        catch (Exception ex) when (!ct.IsCancellationRequested &&
            ex is SmtpException or FormatException or ArgumentException or InvalidOperationException or OperationCanceledException)
        {
            throw new EmailUnavailableException();
        }
    }

    public async Task VerifyAsync(string email, string binding, EmailPurpose purpose, Guid id, string code, CancellationToken ct)
    {
        if (!settings.EmailReady) throw new EmailUnavailableException();
        const string invalid = "El código es incorrecto, venció o agotó sus intentos. Revisalo o pedí otro.";
        if (code is not { Length: 6 } || !code.All(char.IsAsciiDigit) || id == Guid.Empty)
            throw new BusinessRuleException(invalid);
        var destination = Digest($"{purpose}|{email}");
        var proof = Digest($"{destination}|{binding}|{id}|{code}");
        var cutoff = clock.GetUtcNow().AddMinutes(-10);
        var pending = db.EmailChallenges.Where(c => c.DestinationKey == destination && c.Id == id &&
            c.SentAt > cutoff && c.Attempts < 5);
        // Consume or count in one conditional update. A used code keeps its resend limit.
        if (await pending.Where(c => c.Proof == proof).ExecuteUpdateAsync(set => set.SetProperty(c => c.Attempts, 5), ct) == 1)
            return;
        await pending.ExecuteUpdateAsync(set => set.SetProperty(c => c.Attempts, c => c.Attempts + 1), ct);
        throw new BusinessRuleException(invalid);
    }
}
