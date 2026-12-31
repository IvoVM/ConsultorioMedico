using ClinicaSaaS.Services;
using ClinicaSaaS.Services.Utilities;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ClinicaSaaS.Api.Controllers;

// The patient's privacy center: what they agreed to, a copy of their data and closing the account.
[ApiController]
[Authorize(Roles = AppRoles.Patient)]
[Route("api/cuenta/privacidad")]
public class PrivacyController(PatientPrivacyService privacy, PrivacyRightsService rights) : ApiController
{
    [HttpGet]
    public Task<IActionResult> Center(CancellationToken ct) => Run(() => privacy.CenterAsync(ct));

    [HttpPost("aceptar")]
    public Task<IActionResult> Accept(AcceptPrivacyCommand command, CancellationToken ct) =>
        Run(() => privacy.AcceptAsync(command, ct));

    [HttpPost("retirar-whatsapp")]
    public Task<IActionResult> Withdraw(WithdrawWhatsAppCommand command, CancellationToken ct) =>
        Run(() => privacy.WithdrawAsync(command, ct));

    [HttpPost("solicitudes")]
    public Task<IActionResult> Create(NewPrivacyRequest command, CancellationToken ct) =>
        Run(() => rights.CreateAsync(command, false, ct));

    [HttpGet("versiones/{version}")]
    public Task<IActionResult> Version(string version, CancellationToken ct) =>
        Run(() => rights.EditionAsync(version, false, ct));

    [HttpGet("datos")]
    public Task<IActionResult> Export(CancellationToken ct) => RunFile(() => privacy.ExportAsync(ct));

    [HttpPost("cerrar-cuenta")]
    public Task<IActionResult> Close(CloseAccountCommand command, CancellationToken ct) =>
        Run(() => privacy.CloseAccountAsync(command, ct));
}

[ApiController]
[Authorize(Roles = AppRoles.TenantAdmin)]
[Route("api/cuenta/privacidad/gestion")]
public class PrivacyDeskController(PrivacyRightsService rights) : ApiController
{
    [HttpGet]
    public Task<IActionResult> Desk(CancellationToken ct) => Run(() => rights.DeskAsync(ct));

    [HttpGet("versiones/{version}")]
    public Task<IActionResult> Version(string version, CancellationToken ct) =>
        Run(() => rights.EditionAsync(version, true, ct));

    [HttpPost("solicitudes")]
    public Task<IActionResult> Create(NewPrivacyRequest command, CancellationToken ct) =>
        Run(() => rights.CreateAsync(command, true, ct));

    [HttpPost("resolver")]
    public Task<IActionResult> Review(ReviewPrivacyRequest command, CancellationToken ct) =>
        Run(() => rights.ReviewAsync(command, ct));

    [HttpPost("conservacion")]
    public Task<IActionResult> ReviewRetention(ReviewRetention command, CancellationToken ct) =>
        Run(() => rights.RecordReviewAsync(command, ct));
}
