using System.Globalization;
using FluentValidation;
using Microsoft.Extensions.DependencyInjection;

namespace ClinicaSaaS.Services;

public static class DependencyInjection
{
    public static IServiceCollection AddServices(this IServiceCollection services)
    {
        ValidatorOptions.Global.LanguageManager.Culture = new CultureInfo("es");
        ValidatorOptions.Global.DisplayNameResolver = (_, member, _) => member?.Name switch
        {
            "Email" => "email",
            "Password" => "contraseña",
            "FirstName" => "nombre",
            "LastName" => "apellido",
            "DocumentNumber" => "documento",
            "Phone" => "teléfono",
            "BirthDate" => "fecha de nacimiento",
            "HealthInsurance" => "obra social",
            "MemberNumber" => "número de afiliado",
            "EmergencyContact" => "contacto de emergencia",
            "EmergencyPhone" => "teléfono de emergencia",
            "BloodType" => "grupo sanguíneo",
            "Allergies" => "alergias",
            "PersonalHistory" => "antecedentes personales",
            "FamilyHistory" => "antecedentes familiares",
            "CurrentMedication" => "medicación actual",
            "Habits" => "hábitos",
            "Notes" => "notas",
            "ProfessionalId" => "profesional",
            "LocationId" => "sede",
            "AppointmentTypeId" => "prestación",
            "Start" => "horario",
            "AppointmentId" => "turno",
            "Note" => "nota",
            "EncounterId" => "consulta",
            "Items" => "receta",
            "Medication" => "medicamento",
            "Dose" => "dosis",
            "Frequency" => "frecuencia",
            "Duration" => "duración",
            "Instructions" => "indicaciones",
            "Name" => "nombre",
            _ => null
        };
        services.AddScoped<IValidator<RegisterPatientCommand>, RegisterPatientValidator>();
        services.AddScoped<IValidator<BookAppointmentCommand>, BookAppointmentValidator>();
        services.AddScoped<IValidator<SaveEncounterCommand>, SaveEncounterValidator>();
        services.AddScoped<IValidator<AmendEntryCommand>, AmendEntryValidator>();
        services.AddScoped<IValidator<AddBackgroundCommand>, AddBackgroundValidator>();
        services.AddScoped<IValidator<AddConsentCommand>, AddConsentValidator>();
        services.AddScoped<IValidator<SaveMedicalRecordCommand>, SaveMedicalRecordValidator>();
        services.AddScoped<IValidator<CreatePatientCommand>, CreatePatientValidator>();
        services.AddScoped<IValidator<SaveClinicSettingsCommand>, SaveClinicSettingsValidator>();
        services.AddScoped<AuthService>();
        services.AddScoped<OrganizationService>();
        services.AddScoped<SupplyService>();
        services.AddScoped<EmployeesService>();
        services.AddScoped<UsersService>();
        services.AddScoped<ScheduleService>();
        services.AddScoped<ClinicalService>();
        services.AddScoped<FeeService>();
        services.AddScoped<InvoiceService>();
        services.AddScoped<CashService>();
        services.AddScoped<AccountService>();
        services.AddScoped<ReconciliationService>();
        services.AddScoped<MedicalRecordsService>();
        services.AddScoped<ClinicSettingsService>();
        services.AddScoped<MetricsService>();
        services.AddScoped<PrivacyService>();
        services.AddScoped<PrivacyRightsService>();
        services.AddScoped<PatientPrivacyService>();
        return services;
    }
}
