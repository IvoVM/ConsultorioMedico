using System.Text.Json;
using ClinicaSaaS.Domain;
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
        catch (DbUpdateConcurrencyException)
        {
            await Write(context, StatusCodes.Status409Conflict, "Los datos cambiaron. Volvé a abrir la ficha para continuar.");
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

        // Re-evaluate the role, login and credentials on every request, even for still-valid JWTs.
        if (context.User.Identity?.IsAuthenticated == true)
        {
            var temporary = context.User.FindFirst(AuthClaims.MustChangePassword)?.Value == "true";
            var account = await users.Users.Where(u => u.Id == currentUser.Id && u.PasswordHash != null &&
                (u.Role == TenantRole.Patient || (u.Employee != null && u.Employee.IsActive)))
                .Select(u => new { u.Role, u.MustChangePassword, u.SecurityStamp }).SingleOrDefaultAsync(context.RequestAborted);
            if (account == null || currentUser.Role != account.Role.ToString() || temporary != account.MustChangePassword ||
                context.User.FindFirst(AuthClaims.SessionVersion)?.Value != AuthClaims.VersionOf(account.SecurityStamp))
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
