using ClinicaSaaS.Services;
using ClinicaSaaS.Services.Utilities;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ClinicaSaaS.Api.Controllers;

[ApiController]
[Route("api")]
public class ClinicController(ClinicSettingsService settings, PrivacyService privacy) : ApiController
{
    [AllowAnonymous]
    [DuringSetup]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    [HttpGet("clinica")]
    public Task<IActionResult> Get(CancellationToken ct) => Run(() => settings.ProfileAsync(ct));

    [AllowAnonymous]
    [HttpGet("clinica/privacidad")]
    public Task<IActionResult> PrivacyNotice(CancellationToken ct) => Run(() => privacy.NoticeAsync(ct));

    [Authorize(Roles = AppRoles.TenantAdmin)]
    [DuringSetup]
    [HttpGet("configuracion/privacidad")]
    public Task<IActionResult> ControllerDetails(CancellationToken ct) =>
        Run(() => settings.ControllerAsync(ct));

    [Authorize(Roles = AppRoles.TenantAdmin)]
    [DuringSetup]
    [HttpPut("configuracion/privacidad")]
    public Task<IActionResult> SaveControllerDetails(ControllerDetails command, CancellationToken ct) =>
        Run(() => settings.SaveControllerAsync(command, ct));

    [Authorize(Roles = AppRoles.TenantAdmin)]
    [HttpGet("configuracion")]
    public Task<IActionResult> Settings(CancellationToken ct) => Run(() => settings.GetAsync(ct));

    [Authorize(Roles = AppRoles.TenantAdmin)]
    [HttpPut("configuracion")]
    public Task<IActionResult> SaveSettings(SaveClinicSettingsCommand command, CancellationToken ct) =>
        Run(() => settings.SaveAsync(command, ct));
}
