using System.Globalization;
using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using ClinicaSaaS.Domain;
using ClinicaSaaS.Infrastructure.Persistence;
using ClinicaSaaS.Services;
using Microsoft.EntityFrameworkCore;

namespace ClinicaSaaS.Api;

public sealed class AppointmentMessages(IServiceScopeFactory scopes, PhonePrivacySettings settings,
    IHttpClientFactory clients, IConfiguration config, ITimeZoneProvider zone, TimeProvider clock,
    ILogger<AppointmentMessages> log) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken ct)
    {
        if (!settings.WhatsAppReady) return;
        using var timer = new PeriodicTimer(TimeSpan.FromMinutes(1), clock);
        do
        {
            try
            {
                await using var scope = scopes.CreateAsyncScope();
                await DispatchAsync(scope.ServiceProvider.GetRequiredService<TenantDbContext>(), ct);
            }
            catch (Exception ex) when (!ct.IsCancellationRequested)
            {
                log.LogWarning("No se pudieron procesar los avisos de turnos ({Error}).", ex.GetType().Name);
            }
        } while (await timer.WaitForNextTickAsync(ct));
    }

    private async Task DispatchAsync(TenantDbContext db, CancellationToken ct)
    {
        var now = clock.GetUtcNow();
        var tomorrow = now.AddHours(24);
        var clinic = await db.ClinicSettings.AsNoTracking().SingleOrDefaultAsync(ct);
        if (clinic == null || ControllerDetails.Required(clinic)) return;
        var notice = settings.WhatsAppNoticeVersion(clinic);
        var due = db.Appointments.Where(a =>
            (a.Status == AppointmentStatus.Booked || a.Status == AppointmentStatus.Rescheduled) && a.Start > now &&
            a.Client.User != null && a.Client.User.Role == TenantRole.Patient && a.Client.User.PasswordHash != null &&
            a.Client.User.WhatsAppAcceptedAt != null && a.Client.User.WhatsAppPhone == a.Client.Phone &&
            a.Client.User.WhatsAppNoticeVersion == notice &&
            a.WhatsAppAttempts < 3 && (a.WhatsAppRetryAt == null || a.WhatsAppRetryAt <= now) &&
            ((a.WhatsAppConfirmedStart != a.Start && (a.Status == AppointmentStatus.Rescheduled ? a.UpdatedAt : a.CreatedAt) >= a.Client.User.WhatsAppAcceptedAt) ||
                (a.Start <= tomorrow && a.WhatsAppRemindedStart != a.Start)));

        var batch = await due.OrderBy(a => a.Start).Take(100)
            .Select(a => new { a.Id, a.Start, a.Client.Phone, a.Client.UserId, a.WhatsAppConfirmedStart,
                Confirm = a.WhatsAppConfirmedStart != a.Start && (a.Status == AppointmentStatus.Rescheduled ? a.UpdatedAt : a.CreatedAt) >= a.Client.User!.WhatsAppAcceptedAt })
            .ToListAsync(ct);
        foreach (var item in batch)
        {
            var digits = item.Phone.Replace(" ", "");
            if (digits.Length != 13 || !digits.StartsWith("+54") || !digits.Skip(3).All(char.IsAsciiDigit)) continue;
            // A conditional lease keeps concurrent instances from sending the same notification.
            var claimedAt = clock.GetUtcNow();
            var lease = claimedAt.AddMinutes(5);
            var claimed = await due.Where(a => a.Id == item.Id && a.Start == item.Start && a.Start > claimedAt &&
                    a.Client.Phone == item.Phone && a.Client.UserId == item.UserId &&
                    a.WhatsAppConfirmedStart == item.WhatsAppConfirmedStart)
                .ExecuteUpdateAsync(set => set.SetProperty(a => a.WhatsAppRetryAt, lease)
                    .SetProperty(a => a.WhatsAppAttempts, a => a.WhatsAppAttempts + 1), ct);
            if (claimed == 0) continue;
            try
            {
                await SendAsync("+549" + digits[3..], item.Start, item.Confirm, ct);
            }
            catch (Exception ex) when (!ct.IsCancellationRequested && ex is HttpRequestException or OperationCanceledException)
            {
                log.LogWarning("Falló el envío de un aviso de turno ({Error}).", ex.GetType().Name);
                continue;
            }
            // A last-minute confirmation also serves as the reminder.
            await db.Appointments.Where(a => a.Id == item.Id && a.Start == item.Start && a.WhatsAppRetryAt == lease)
                .ExecuteUpdateAsync(set => set
                    .SetProperty(a => a.WhatsAppConfirmedStart, item.Start)
                    .SetProperty(a => a.WhatsAppRemindedStart, item.Start <= tomorrow ? item.Start : (DateTimeOffset?)null)
                    .SetProperty(a => a.WhatsAppAttempts, 0)
                    .SetProperty(a => a.WhatsAppRetryAt, (DateTimeOffset?)null), ct);
        }
    }

    private async Task SendAsync(string phone, DateTimeOffset start, bool confirmation, CancellationToken ct)
    {
        if (settings.WhatsAppSimulated)
        {
            log.LogInformation("[DEMO WHATSAPP] {Kind}", confirmation ? "Confirmación" : "Recordatorio");
            return;
        }
        var local = TimeZoneInfo.ConvertTime(start, zone.Zone);
        using var client = clients.CreateClient(nameof(AppointmentMessages));
        using var request = new HttpRequestMessage(HttpMethod.Post,
            $"https://api.twilio.com/2010-04-01/Accounts/{config["WhatsApp:AccountSid"]}/Messages.json");
        var credentials = $"{config["WhatsApp:ApiKeySid"]}:{config["WhatsApp:ApiKeySecret"]}";
        request.Headers.Authorization = new AuthenticationHeaderValue("Basic", Convert.ToBase64String(Encoding.ASCII.GetBytes(credentials)));
        request.Content = new FormUrlEncodedContent(new Dictionary<string, string>
        {
            ["From"] = $"whatsapp:{config["WhatsApp:From"]}",
            ["To"] = $"whatsapp:{phone}",
            ["ContentSid"] = config[confirmation ? "WhatsApp:ConfirmationSid" : "WhatsApp:ReminderSid"]!,
            ["ContentVariables"] = JsonSerializer.Serialize(new Dictionary<string, string>
            {
                ["1"] = local.ToString("dd/MM/yyyy", CultureInfo.InvariantCulture),
                ["2"] = local.ToString("HH:mm", CultureInfo.InvariantCulture)
            })
        });
        using var response = await client.SendAsync(request, ct);
        response.EnsureSuccessStatusCode();
    }
}
