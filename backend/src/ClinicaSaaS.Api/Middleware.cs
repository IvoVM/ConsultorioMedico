using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using ClinicaSaaS.Services;
using ClinicaSaaS.Services.Utilities;

namespace ClinicaSaaS.Api;

public class ApiExceptionMiddleware(RequestDelegate next)
{
    public async Task Invoke(HttpContext context)
    {
        try
        {
            await next(context);
        }
        catch (Exception ex) when (ErrorMap.Translate(ex) is { } error)
        {
            await Write(context, error.Status, error.Message);
        }
    }

    private static Task Write(HttpContext context, int status, string error)
    {
        context.Response.StatusCode = status;
        context.Response.ContentType = "application/json";
        return context.Response.WriteAsync(JsonSerializer.Serialize(new { error }));
    }
}

public class ClinicTokenMiddleware(RequestDelegate next)
{
    public async Task Invoke(HttpContext context, ICurrentTenant clinic, ITenantUserStore users, ICurrentUser currentUser)
    {
        var tokenSlug = context.User.FindFirst(AuthClaims.TenantSlug)?.Value;
        if (tokenSlug is not null && !string.Equals(tokenSlug, clinic.Slug, StringComparison.OrdinalIgnoreCase))
        {
            context.Response.StatusCode = StatusCodes.Status403Forbidden;
            await context.Response.WriteAsJsonAsync(new { error = "El token no corresponde a este consultorio." });
            return;
        }

        // Closing or replacing a patient login invalidates existing access tokens immediately.
        if (currentUser.Role == AppRoles.Patient)
        {
            var temporary = context.User.FindFirst(AuthClaims.MustChangePassword)?.Value == "true";
            if (currentUser.Id is not Guid id || !await users.Users.AnyAsync(u => u.Id == id &&
                u.PasswordHash != null && u.MustChangePassword == temporary, context.RequestAborted))
            {
                context.Response.StatusCode = StatusCodes.Status401Unauthorized;
                await context.Response.WriteAsJsonAsync(new { error = "La sesión expiró. Volvé a ingresar." });
                return;
            }
            if (temporary && context.Request.Path != "/api/cuenta/clave" &&
                !context.Request.Path.StartsWithSegments("/api/acceso") && !context.Request.Path.StartsWithSegments("/api/clinica"))
            {
                context.Response.StatusCode = StatusCodes.Status403Forbidden;
                await context.Response.WriteAsJsonAsync(new { error = "Cambiá la clave temporal antes de continuar." });
                return;
            }
        }

        await next(context);
    }
}
