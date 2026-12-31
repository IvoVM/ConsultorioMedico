using System.Security.Cryptography;
using System.Text.Json;

namespace ClinicaSaaS.Services;

public enum SmsConsentSource { Web, Mobile }

public record PhonePrivacySettings(string? ControllerName, string? ControllerAddress, string? SmsProcessingCountries, bool SmsSimulated,
    bool SmsEnabled, bool EmailSimulated, bool EmailConfigured, bool WhatsAppSimulated, bool WhatsAppConfigured,
    string? EmailProcessingCountries, string? WhatsAppProcessingCountries, string? TermsText = null)
{
    // Reconfirm if the responsible party, processing countries or delivery mode changes.
    public string WhatsAppNoticeVersion(ClinicaSaaS.Domain.ClinicSettings clinic) =>
        PrivacyService.VersionOf(clinic) + "/" + Convert.ToHexString(SHA256.HashData(JsonSerializer.SerializeToUtf8Bytes(new
        {
            clinic.ControllerName, clinic.ControllerAddress, clinic.ControllerLocality, clinic.ControllerProvince,
            WhatsAppProcessingCountries, WhatsAppSimulated
        })));

    // The API and background workers check the clinic's persisted controller before using these channels.
    public bool SmsNoticeReady => SmsEnabled && (SmsSimulated || (!string.IsNullOrWhiteSpace(SmsProcessingCountries)));
    public bool EmailReady => EmailSimulated || (EmailConfigured && !string.IsNullOrWhiteSpace(EmailProcessingCountries));
    public bool WhatsAppReady => WhatsAppSimulated || (WhatsAppConfigured && !string.IsNullOrWhiteSpace(WhatsAppProcessingCountries));
}

// The identifier changes even if only the sender, address or processing countries change.
public record SmsConsent(string Version, string NoticeId, string Text, SmsConsentSource Source)
{
    public static string NoticeIdFor(string version, string summary, string text, IReadOnlyList<PrivacySectionDto> sections) =>
        Convert.ToHexString(SHA256.HashData(JsonSerializer.SerializeToUtf8Bytes(new { version, summary, text, sections })));
}
