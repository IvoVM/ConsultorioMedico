using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using ClinicaSaaS.Services;
using Microsoft.Extensions.Configuration;

namespace ClinicaSaaS.Infrastructure.Identity;

internal sealed class TwilioVerify(HttpClient http, IConfiguration config) : ISmsGateway
{
    public bool Simulated => false;
    private sealed record Verification(string? Sid, string? Status);

    public async Task<string> StartAsync(string destination, CancellationToken ct)
    {
        var started = await PostAsync("Verifications", new()
        {
            ["To"] = destination, ["Channel"] = "sms", ["Locale"] = "es"
        }, ct);
        if (started is not { Status: "pending", Sid: { Length: 34 } sid } || !sid.StartsWith("VE"))
            throw new SmsUnavailableException();
        return sid;
    }

    public async Task<bool> CheckAsync(string verificationId, string code, CancellationToken ct)
    {
        var result = await PostAsync("VerificationCheck", new()
        {
            ["VerificationSid"] = verificationId, ["Code"] = code
        }, ct);
        return result?.Status == "approved" && result.Sid == verificationId;
    }

    private async Task<Verification?> PostAsync(string operation, Dictionary<string, string> form, CancellationToken ct)
    {
        var service = config["Twilio:ServiceSid"];
        var apiKey = config["Twilio:ApiKeySid"];
        var secret = config["Twilio:ApiKeySecret"];
        if (service is not { Length: 34 } || !service.StartsWith("VA") || !service[2..].All(char.IsAsciiHexDigit)
            || string.IsNullOrWhiteSpace(apiKey) || string.IsNullOrWhiteSpace(secret))
            throw new SmsUnavailableException();

        using var request = new HttpRequestMessage(HttpMethod.Post, $"https://verify.twilio.com/v2/Services/{service}/{operation}");
        request.Headers.Authorization = new AuthenticationHeaderValue("Basic",
            Convert.ToBase64String(Encoding.UTF8.GetBytes($"{apiKey}:{secret}")));
        request.Content = new FormUrlEncodedContent(form);
        try
        {
            using var response = await http.SendAsync(request, ct);
            if (operation == "VerificationCheck" && response.StatusCode is HttpStatusCode.NotFound or HttpStatusCode.BadRequest)
                return null;
            if (response.StatusCode == HttpStatusCode.TooManyRequests) throw new CodeLimitException();
            if (!response.IsSuccessStatusCode) throw new SmsUnavailableException();
            return await response.Content.ReadFromJsonAsync<Verification>(ct);
        }
        catch (Exception ex) when (!ct.IsCancellationRequested &&
            ex is HttpRequestException or OperationCanceledException or JsonException or NotSupportedException)
        {
            throw new SmsUnavailableException();
        }
    }
}
