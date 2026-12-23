using ClinicaSaaS.Services;
using ClinicaSaaS.Services.Utilities;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace ClinicaSaaS.Api.Controllers;

[ApiController]
[Route("api/acceso")]
public class AuthController(AuthService auth) : ApiController
{
    [AllowAnonymous]
    [HttpPost("ingreso")]
    public Task<IActionResult> Login(LoginCommand command, CancellationToken ct) =>
        Issue(() => auth.LoginTenantAsync(command, ct));

    [Authorize]
    [HttpPost("/api/cuenta/clave")]
    public Task<IActionResult> ChangePassword(ChangePasswordCommand command, CancellationToken ct) =>
        Issue(() => auth.ChangePasswordAsync(command, ct));

    [Authorize]
    [HttpGet("/api/cuenta/perfil")]
    public Task<IActionResult> Profile(CancellationToken ct) =>
        Run(() => auth.ProfileAsync(ct));

    [Authorize]
    [RequestSizeLimit(160_000)]
    [HttpPut("/api/cuenta/perfil")]
    public Task<IActionResult> UpdateProfile(UpdatePatientProfileCommand command, CancellationToken ct) =>
        Run(() => auth.UpdateProfileAsync(command, ct));

    [AllowAnonymous]
    [EnableRateLimiting(RateLimits.SmsSend)]
    [HttpPost("registro/codigo")]
    public Task<IActionResult> SendRegistrationCode(SendRegistrationCodeCommand command, CancellationToken ct) =>
        Run(() => auth.SendRegistrationCodeAsync(command, ct));

    [AllowAnonymous]
    [EnableRateLimiting(RateLimits.SmsCheck)]
    [HttpPost("registro")]
    public Task<IActionResult> Register(RegisterPatientCommand command, CancellationToken ct) =>
        Issue(() => auth.RegisterPatientAsync(command, ct));

    [AllowAnonymous]
    [HttpPost("renovar")]
    public async Task<IActionResult> Refresh(CancellationToken ct)
    {
        try
        {
            var issued = await auth.RefreshAsync(PresentedRefresh(), ct);
            Remember(issued);
            return Ok(issued.Access);
        }
        catch (UnauthorizedException ex)
        {
            RefreshCookie.Clear(Response);
            return Unauthorized(new { error = ex.Message });
        }
    }

    [AllowAnonymous]
    [HttpPost("salir")]
    public async Task<IActionResult> Logout(CancellationToken ct)
    {
        await auth.LogoutAsync(PresentedRefresh(), ct);
        RefreshCookie.Clear(Response);
        return NoContent();
    }

    private string? PresentedRefresh() =>
        Request.Cookies[RefreshCookie.Name] is { Length: > 0 } cookie
            ? cookie
            : Request.Headers[RefreshHeader.Name].FirstOrDefault();

    private void Remember(IssuedSession issued)
    {
        RefreshCookie.Set(Response, issued.RefreshToken, issued.RefreshExpires);
        Response.Headers[RefreshHeader.Name] = issued.RefreshToken;
    }

    private async Task<IActionResult> Issue(Func<Task<IssuedSession>> action)
    {
        try
        {
            var issued = await action();
            Remember(issued);
            return Ok(issued.Access);
        }
        catch (Exception ex) when (ErrorMap.Translate(ex) is { } error)
        {
            return StatusCode(error.Status, new { error = error.Message });
        }
    }
}
