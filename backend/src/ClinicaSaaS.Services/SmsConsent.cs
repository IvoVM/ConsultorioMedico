using System.Security.Cryptography;
using System.Text.Json;

namespace ClinicaSaaS.Services;

public enum SmsConsentSource { Web, Mobile }

public record PhonePrivacySettings(string? ControllerName, string? ControllerAddress, string? SmsProcessingCountries, bool SmsSimulated,
    bool SmsEnabled, bool EmailSimulated, bool EmailConfigured, bool WhatsAppSimulated, bool WhatsAppConfigured,
    string? EmailProcessingCountries, string? WhatsAppProcessingCountries)
{
    // Reconfirm if the responsible party, processing countries or delivery mode changes.
    public string WhatsAppNoticeVersion => PrivacyService.NoticeVersion + "/" +
        Convert.ToHexString(SHA256.HashData(JsonSerializer.SerializeToUtf8Bytes(new
        {
            ControllerName, ControllerAddress, WhatsAppProcessingCountries, WhatsAppSimulated
        })));

    private bool Identified => !string.IsNullOrWhiteSpace(ControllerName) && !string.IsNullOrWhiteSpace(ControllerAddress);
    public bool SmsNoticeReady => SmsEnabled && (SmsSimulated || (Identified && !string.IsNullOrWhiteSpace(SmsProcessingCountries)));
    public bool EmailReady => EmailSimulated || (EmailConfigured && Identified && !string.IsNullOrWhiteSpace(EmailProcessingCountries));
    public bool WhatsAppReady => WhatsAppSimulated || (WhatsAppConfigured && Identified && !string.IsNullOrWhiteSpace(WhatsAppProcessingCountries));
}

// The identifier changes even if only the sender, address or processing countries change.
public record SmsConsent(string NoticeId, string Text, SmsConsentSource Source)
{
    public static string NoticeIdFor(string version, string summary, string text, IReadOnlyList<PrivacySectionDto> sections) =>
        Convert.ToHexString(SHA256.HashData(JsonSerializer.SerializeToUtf8Bytes(new { version, summary, text, sections })));
}
