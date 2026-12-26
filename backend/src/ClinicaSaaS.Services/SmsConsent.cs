using System.Security.Cryptography;
using System.Text.Json;

namespace ClinicaSaaS.Services;

public enum SmsConsentSource { Web, Mobile }

public record PhonePrivacySettings(string? ControllerName, string? ControllerAddress, string? SmsProcessingCountries, bool Simulated)
{
    public bool SmsNoticeReady => Simulated ||
        (!string.IsNullOrWhiteSpace(ControllerName) &&
         !string.IsNullOrWhiteSpace(ControllerAddress) &&
         !string.IsNullOrWhiteSpace(SmsProcessingCountries));
}

// The identifier changes even if only the sender, address or processing countries change.
public record SmsConsent(string NoticeId, string Text, SmsConsentSource Source)
{
    public static string NoticeIdFor(string version, string summary, string text, IReadOnlyList<PrivacySectionDto> sections) =>
        Convert.ToHexString(SHA256.HashData(JsonSerializer.SerializeToUtf8Bytes(new { version, summary, text, sections })));
}
