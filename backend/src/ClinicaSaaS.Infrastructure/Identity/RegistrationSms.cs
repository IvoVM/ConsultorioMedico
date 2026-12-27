using System.Security.Cryptography;
using System.Text;
using ClinicaSaaS.Infrastructure.Persistence;
using ClinicaSaaS.Services;
using Microsoft.EntityFrameworkCore;

namespace ClinicaSaaS.Infrastructure.Identity;

internal interface ISmsGateway
{
    bool Simulated { get; }
    Task<string> StartAsync(string destination, CancellationToken ct);
    Task<bool> CheckAsync(string verificationId, string code, CancellationToken ct);
}

internal sealed class RegistrationSms(TenantDbContext db, ISmsGateway gateway, JwtOptions jwt, ICurrentTenant tenant,
    PhonePrivacySettings settings, TimeProvider clock)
    : IRegistrationSms
{
    private const int ResendSeconds = 60;
    private static readonly TimeSpan Lifetime = TimeSpan.FromMinutes(10);
    private const string InvalidCode = "El código es incorrecto, venció o agotó sus intentos. Revisalo o pedí otro.";

    private readonly byte[] key = HKDF.DeriveKey(HashAlgorithmName.SHA256, Encoding.UTF8.GetBytes(jwt.Key), 32,
        info: Encoding.UTF8.GetBytes("registration-sms/v1/" + tenant.Slug));

    private string Index(string value) =>
        Convert.ToHexString(HMACSHA256.HashData(key, Encoding.UTF8.GetBytes(value)));

    public async Task PurgeExpiredAsync(CancellationToken ct)
    {
        var now = clock.GetUtcNow();
        var cutoff = now - Lifetime;
        var receiptCutoff = now.AddDays(-PrivacyService.SmsProofDays);
        await db.SmsConsentReceipts.Where(r => r.AcceptedAt <= receiptCutoff).ExecuteDeleteAsync(ct);
        await db.RegistrationChallenges.Where(c => c.SentAt <= cutoff).ExecuteDeleteAsync(ct);
    }

    public async Task<RegistrationCodeDto> SendAsync(string document, string phone, SmsConsent consent, CancellationToken ct)
    {
        if (!settings.SmsNoticeReady) throw new SmsUnavailableException();
        var destination = phone.Replace(" ", "");
        if (destination.Length != 13 || !destination.StartsWith("+54") || !destination[3..].All(char.IsAsciiDigit))
            throw new BusinessRuleException("Escribí un número de celular argentino con código de área.");

        var now = clock.GetUtcNow();
        var cutoff = now - Lifetime;
        var id = Guid.NewGuid();
        var phoneKey = Index("phone:" + phone);
        var documentKey = Index("document:" + id + ":" + document.ToUpperInvariant());

        // Reserve before contacting the SMS provider. Concurrent requests across API replicas
        // share the same limits and only the latest challenge may complete registration.
        var reserved = await db.Database.ExecuteSqlInterpolatedAsync($"""
            INSERT INTO "RegistrationChallenges" AS c
                ("PhoneKey", "DocumentKey", "Id", "WindowStart", "SentAt", "Sends", "Attempts")
            VALUES ({phoneKey}, {documentKey}, {id}, {now}, {now}, 1, 0)
            ON CONFLICT ("PhoneKey") DO UPDATE SET
                "DocumentKey" = EXCLUDED."DocumentKey", "Id" = EXCLUDED."Id", "SentAt" = EXCLUDED."SentAt",
                "ProviderId" = NULL, "Attempts" = 0,
                "WindowStart" = CASE WHEN c."WindowStart" <= {cutoff} THEN {now} ELSE c."WindowStart" END,
                "Sends" = CASE WHEN c."WindowStart" <= {cutoff} THEN 1 ELSE c."Sends" + 1 END
            WHERE c."SentAt" <= {now.AddSeconds(-ResendSeconds)} AND (c."WindowStart" <= {cutoff} OR c."Sends" < 3)
            """, ct);
        if (reserved == 0) throw new CodeLimitException();

        // This must be durable before the provider can send, including when signup is abandoned.
        db.SmsConsentReceipts.Add(new SmsConsentReceipt
        {
            Id = id,
            PhoneKey = phoneKey,
            NoticeVersion = PrivacyService.NoticeVersion,
            NoticeId = consent.NoticeId,
            Text = consent.Text,
            Source = consent.Source,
            AcceptedAt = now,
            Simulated = gateway.Simulated
        });
        await db.SaveChangesAsync(ct);

        var providerId = await gateway.StartAsync(destination, ct);
        var saved = await db.RegistrationChallenges.Where(c => c.PhoneKey == phoneKey && c.Id == id)
            .ExecuteUpdateAsync(set => set.SetProperty(c => c.ProviderId, providerId), ct);
        if (saved != 1) throw new SmsUnavailableException();
        return new(id, ResendSeconds, gateway.Simulated);
    }

    public async Task VerifyAsync(string document, string phone, Guid challengeId, string code, string noticeId, CancellationToken ct)
    {
        if (challengeId == Guid.Empty || code is not { Length: 6 } || !code.All(char.IsAsciiDigit))
            throw new BusinessRuleException("Ingresá los seis dígitos del código que te enviamos por SMS.");

        var phoneKey = Index("phone:" + phone);
        var documentKey = Index("document:" + challengeId + ":" + document.ToUpperInvariant());
        var cutoff = clock.GetUtcNow() - Lifetime;
        var pending = db.RegistrationChallenges.Where(c => c.PhoneKey == phoneKey && c.Id == challengeId &&
            c.DocumentKey == documentKey && c.ProviderId != null && c.SentAt > cutoff &&
            db.SmsConsentReceipts.Any(r => r.Id == c.Id && r.PhoneKey == c.PhoneKey &&
                r.NoticeId == noticeId && r.Simulated == gateway.Simulated && r.VerifiedAt == null));
        var counted = await pending.Where(c => c.Attempts < 5)
            .ExecuteUpdateAsync(set => set.SetProperty(c => c.Attempts, c => c.Attempts + 1), ct);
        if (counted != 1) throw new BusinessRuleException(InvalidCode);

        var providerId = await pending.Select(c => c.ProviderId).SingleOrDefaultAsync(ct);
        if (providerId is null || !await gateway.CheckAsync(providerId, code, ct))
            throw new BusinessRuleException(InvalidCode);

        // Only one caller can consume an approval, even if two provider requests succeed.
        await using var transaction = await db.Database.BeginTransactionAsync(ct);
        var verifiedAt = clock.GetUtcNow();
        var stillValid = verifiedAt - Lifetime;
        var consumed = await pending.Where(c => c.SentAt > stillValid)
            .ExecuteUpdateAsync(set => set.SetProperty(c => c.ProviderId, (string?)null), ct);
        if (consumed != 1) throw new BusinessRuleException(InvalidCode);
        var verified = await db.SmsConsentReceipts.Where(r => r.Id == challengeId && r.VerifiedAt == null)
            .ExecuteUpdateAsync(set => set.SetProperty(r => r.VerifiedAt, verifiedAt), ct);
        if (verified != 1) throw new BusinessRuleException(InvalidCode);
        await transaction.CommitAsync(ct);
    }
}
