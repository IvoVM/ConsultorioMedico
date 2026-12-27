using System.Net.Mail;
using System.Text.RegularExpressions;
using ClinicaSaaS.Domain;

namespace ClinicaSaaS.Services;

public sealed record ControllerDetails(string ClinicName, string Name, string TaxId, string Address, string Locality,
    string Province, string Email, int Revision, string? PrivacyContact = null)
{
    public static ControllerDetails From(ClinicSettings clinic) => new(
        clinic.Name, clinic.ControllerName ?? "", clinic.ControllerTaxId ?? "", clinic.ControllerAddress ?? "",
        clinic.ControllerLocality ?? "", clinic.ControllerProvince ?? "", clinic.ControllerEmail ?? "",
        clinic.ControllerRevision, clinic.PrivacyContact);

    public static bool Required(ClinicSettings clinic) => From(clinic).Issue() != null;

    public ControllerDetails Normalize() => new(ClinicName.Trim(), Name.Trim(), TaxId.Trim().Replace("-", ""), Address.Trim(),
        Locality.Trim(), Province.Trim(), Email.Trim(), Revision, string.IsNullOrWhiteSpace(PrivacyContact) ? null : PrivacyContact.Trim());

    private static bool Invalid(string text, int max) =>
        string.IsNullOrWhiteSpace(text) || text.Length > max || text.Any(char.IsControl) || !text.Any(char.IsLetter);

    public string? Issue()
    {
        if (string.IsNullOrWhiteSpace(ClinicName) || ClinicName.Length > 120 || ClinicName.Any(char.IsControl))
            return "Ingresá el nombre de la clínica (hasta 120 caracteres).";
        if (PrivacyContact is { Length: > 160 }) return "El contacto adicional admite hasta 160 caracteres.";
        if (Invalid(Name, 160)) return "Ingresá el nombre completo o la razón social del responsable.";
        if (!Regex.IsMatch(TaxId, @"\A(?:[0-9]{11}|[0-9]{2}-[0-9]{8}-[0-9])\z") ||
            TaxId.Replace("-", "") == "00000000000" || !BillingRules.IsValidTaxId(TaxId))
            return "Revisá el CUIT del responsable. Debe tener 11 dígitos y un dígito verificador válido.";
        if (string.IsNullOrWhiteSpace(Address) || Address.Length > 200 || Address.Any(char.IsControl) || !Address.Any(char.IsLetterOrDigit))
            return "Ingresá el domicilio legal del responsable.";
        if (Invalid(Locality, 100)) return "Ingresá la localidad del domicilio legal.";
        if (Invalid(Province, 100)) return "Ingresá la provincia del domicilio legal.";
        if (string.IsNullOrWhiteSpace(Email) || Email.Length > 254 || Email.Any(char.IsWhiteSpace) ||
            !MailAddress.TryCreate(Email, out var mail) || mail.Address != Email ||
            !mail.Host.Contains('.') || mail.Host.EndsWith('.') || mail.Host.EndsWith(".local", StringComparison.OrdinalIgnoreCase))
            return "Ingresá un correo electrónico válido para consultas de privacidad.";
        return null;
    }
}
