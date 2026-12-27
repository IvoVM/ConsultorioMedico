using FluentValidation;
using ClinicaSaaS.Domain;

namespace ClinicaSaaS.Services;

public class ClinicSettingsService(
    IClinicSettingsStore store,
    ICurrentTenant clinic,
    ICurrentUser currentUser,
    IAuditStore audit,
    IValidator<SaveClinicSettingsCommand> validator,
    IFiscalAuthority fiscal,
    PhonePrivacySettings defaults,
    IUnitOfWork unitOfWork)
{
    public const string PendingSetup = "El consultorio todavía no está habilitado. Administración debe completar los datos de la clínica y del responsable.";

    public async Task<ClinicSettingsDto> GetAsync(CancellationToken ct) => ToDto(await store.GetAsync(ct));

    public async Task<ClinicDto> ProfileAsync(CancellationToken ct)
    {
        var settings = await store.GetAsync(ct);
        var required = ControllerDetails.Required(settings);
        return new ClinicDto(clinic.Slug, settings.Name, !required && settings.BillingEnabled,
            !required && settings.BillingEnabled && settings.FiscalEnabled && fiscal.Available, required);
    }

    public async Task<ControllerDetails> ControllerAsync(CancellationToken ct)
    {
        var settings = await store.GetAsync(ct);
        var details = ControllerDetails.From(settings);
        if (details.Revision != 0) return details;
        // Previous server settings are suggestions until an administrator confirms the complete form.
        return details with
        {
            Name = settings.ControllerName ?? defaults.ControllerName ?? "",
            Address = settings.ControllerAddress ?? defaults.ControllerAddress ?? "",
            TaxId = settings.ControllerTaxId ?? settings.TaxId ?? "",
            Email = settings.ControllerEmail ?? (settings.PrivacyContact?.Contains('@') == true ? settings.PrivacyContact : "")
        };
    }

    public Task<ControllerDetails> SaveControllerAsync(ControllerDetails input, CancellationToken ct) =>
        unitOfWork.InTransactionAsync(async () =>
        {
            if (input.Issue() is string issue) throw new BusinessRuleException(issue);
            var data = input.Normalize();
            var settings = await store.GetAsync(ct);
            if (settings.ControllerRevision != data.Revision)
                throw new ConflictException("Otro administrador modificó los datos. Volvé a cargar el formulario.");
            if (ControllerDetails.From(settings) == data) return data;
            settings.Name = data.ClinicName;
            settings.PrivacyContact = data.PrivacyContact;
            settings.ControllerName = data.Name;
            settings.ControllerTaxId = data.TaxId;
            settings.ControllerAddress = data.Address;
            settings.ControllerLocality = data.Locality;
            settings.ControllerProvince = data.Province;
            settings.ControllerEmail = data.Email;
            settings.ControllerRevision++;
            await store.SaveAsync(ct);
            await audit.RecordAsync(currentUser.Id, "responsable de datos", "Configuracion", settings.Id.ToString(),
                $"Versión {settings.ControllerRevision}", ct);
            return ControllerDetails.From(settings);
        }, ct);

    public async Task<ClinicSettingsDto> SaveAsync(SaveClinicSettingsCommand command, CancellationToken ct)
    {
        var result = await validator.ValidateAsync(command, ct);
        if (!result.IsValid)
            throw new ValidationException(result.Errors);

        if (command.BillingEnabled && command.FiscalEnabled && !fiscal.Available)
            throw new BusinessRuleException("La factura electrónica todavía no está conectada con ARCA en este consultorio, así que no se puede prender.");
        var settings = await store.GetAsync(ct);
        // Older clients submit the clinic identity here. New clients save it together with the controller.
        if (command.Name != null)
        {
            var name = command.Name.Trim();
            var contact = string.IsNullOrWhiteSpace(command.PrivacyContact) ? null : command.PrivacyContact.Trim();
            if (name != settings.Name || contact != settings.PrivacyContact)
            {
                settings.Name = name;
                settings.PrivacyContact = contact;
                settings.ControllerRevision++;
            }
        }
        settings.BillingEnabled = command.BillingEnabled;
        // Automatic and electronic invoices only make sense while the clinic issues invoices at all.
        settings.AutoInvoice = command.BillingEnabled && command.AutoInvoice;
        settings.FiscalEnabled = command.BillingEnabled && command.FiscalEnabled;
        // The tax data is kept even with electronic invoicing off, so turning it back on needs no retyping.
        settings.TaxId = string.IsNullOrWhiteSpace(command.TaxId) ? null : new string(command.TaxId.Where(char.IsDigit).ToArray());
        settings.TaxCondition = command.TaxCondition;
        settings.PointOfSale = command.PointOfSale;
        settings.AutoAuthorize = settings.FiscalEnabled && command.AutoAuthorize;
        settings.MaxOverbooksPerDay = command.MaxOverbooksPerDay;
        await store.SaveAsync(ct);
        var detail = $"{settings.Name} · facturación {(settings.BillingEnabled ? "sí" : "no")} · automática {(settings.AutoInvoice ? "sí" : "no")} · electrónica {(settings.FiscalEnabled ? "sí" : "no")} · autorización automática {(settings.AutoAuthorize ? "sí" : "no")} · sobreturnos por día {settings.MaxOverbooksPerDay?.ToString() ?? "sin tope"}";
        await audit.RecordAsync(currentUser.Id, "edicion", "Configuracion", settings.Id.ToString(), detail, ct);
        return ToDto(settings);
    }

    private ClinicSettingsDto ToDto(ClinicSettings settings) =>
        new(settings.Name, settings.BillingEnabled, settings.AutoInvoice, settings.FiscalEnabled && fiscal.Available, settings.TaxId, settings.TaxCondition, settings.PointOfSale, settings.AutoAuthorize, settings.MaxOverbooksPerDay, settings.PrivacyContact, fiscal.Available);
}
