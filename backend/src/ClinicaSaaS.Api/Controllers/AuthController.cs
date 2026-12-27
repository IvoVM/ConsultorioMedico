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
    [DuringSetup]
    [HttpPost("ingreso")]
    public Task<IActionResult> Login(LoginCommand command, CancellationToken ct) =>
        Issue(() => auth.LoginTenantAsync(command, ct));

    [Authorize]
    [DuringSetup]
    [HttpPost("/api/cuenta/clave")]
    public Task<IActionResult> ChangePassword(ChangePasswordCommand command, CancellationToken ct) =>
        Issue(() => auth.ChangePasswordAsync(command, ct));

    [Authorize(Roles = AppRoles.Patient)]
    [EnableRateLimiting(RateLimits.CodeSend)]
    [HttpPost("/api/cuenta/correo/codigo")]
    public Task<IActionResult> AddEmail(AddEmailCommand command, CancellationToken ct) =>
        Run(() => auth.AddEmailAsync(command, ct));

    [Authorize(Roles = AppRoles.Patient)]
    [EnableRateLimiting(RateLimits.CodeCheck)]
    [HttpPost("/api/cuenta/correo")]
    public Task<IActionResult> ConfirmEmail(ConfirmEmailCommand command, CancellationToken ct) =>
        Run(() => auth.ConfirmEmailAsync(command, ct));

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
    [EnableRateLimiting(RateLimits.CodeSend)]
    [HttpPost("registro/codigo")]
    public Task<IActionResult> SendRegistrationCode(SendRegistrationCodeCommand command, CancellationToken ct) =>
        Run(() => auth.SendRegistrationCodeAsync(command, ct));

    [AllowAnonymous]
    [EnableRateLimiting(RateLimits.CodeCheck)]
    [HttpPost("registro")]
    public Task<IActionResult> Register(RegisterPatientCommand command, CancellationToken ct) =>
        Issue(() => auth.RegisterPatientAsync(command, ct));

    [AllowAnonymous]
    [EnableRateLimiting(RateLimits.CodeSend)]
    [HttpPost("recuperacion/codigo")]
    public Task<IActionResult> RequestRecovery(RequestRecoveryCommand command) =>
        Run(() => Task.FromResult(auth.RequestRecovery(command)));

    [AllowAnonymous]
    [EnableRateLimiting(RateLimits.CodeCheck)]
    [HttpPost("recuperacion")]
    public Task<IActionResult> RecoverPassword(RecoverPasswordCommand command, CancellationToken ct) =>
        Run(() => auth.RecoverPasswordAsync(command, ct));

    [AllowAnonymous]
    [DuringSetup]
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
    [DuringSetup]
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
