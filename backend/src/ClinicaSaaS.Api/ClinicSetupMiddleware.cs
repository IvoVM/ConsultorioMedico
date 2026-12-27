using ClinicaSaaS.Services;
using ClinicaSaaS.Services.Utilities;

namespace ClinicaSaaS.Api;

// Only session management, the public readiness flag and the admin's setup form are available initially.
[AttributeUsage(AttributeTargets.Method)]
public sealed class DuringSetupAttribute : Attribute;

public sealed class ClinicSetupMiddleware(RequestDelegate next)
{
    public async Task Invoke(HttpContext context, IClinicSettingsStore store, ICurrentUser user)
    {
        var endpoint = context.GetEndpoint();
        if (endpoint != null && ControllerDetails.Required(await store.GetAsync(context.RequestAborted)) &&
            (endpoint.Metadata.GetMetadata<DuringSetupAttribute>() == null ||
                (user.Id.HasValue && user.Role != AppRoles.TenantAdmin)))
        {
            context.Response.StatusCode = StatusCodes.Status503ServiceUnavailable;
            context.Response.Headers.CacheControl = "no-store";
            await context.Response.WriteAsJsonAsync(new { error = ClinicSettingsService.PendingSetup, setupRequired = true });
            return;
        }
        await next(context);
    }
}
