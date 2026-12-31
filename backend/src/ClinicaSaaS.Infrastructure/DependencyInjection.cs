using ClinicaSaaS.Services;
using ClinicaSaaS.Services.Utilities;
using ClinicaSaaS.Domain;
using ClinicaSaaS.Infrastructure.Identity;
using ClinicaSaaS.Infrastructure.Persistence;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.DependencyInjection;

namespace ClinicaSaaS.Infrastructure;

public sealed class ConfiguredClinic : ICurrentTenant
{
    public ConfiguredClinic(IConfiguration configuration)
    {
        var slug = configuration["Clinic:Slug"]?.Trim().ToLowerInvariant();
        if (!SlugRules.IsValid(slug))
            throw new InvalidOperationException("Clinic:Slug inválido. Usá minúsculas, números y guiones.");
        Slug = slug!;
        var name = configuration["Clinic:Name"]?.Trim();
        if (string.IsNullOrWhiteSpace(name))
            throw new InvalidOperationException("Falta Clinic:Name.");
        Name = name;
    }

    public string Slug { get; }
    public string Name { get; }
}

public class ConfiguredTimeZone(IConfiguration configuration) : ITimeZoneProvider
{
    public TimeZoneInfo Zone { get; } = TimeZoneInfo.FindSystemTimeZoneById(
        configuration["TimeZone"] ?? "America/Argentina/Buenos_Aires");
}

public class ClinicSeeder(TenantDbContext db, UserManager<TenantUser> users, IConfiguration configuration)
{
    // The demo clinic is the only one seeded with made-up people, all sharing the published password below.
    public const string DemoSlug = "demo";
    public const string DemoPassword = "Admin123!";

    public static readonly (string Code, string Name)[] SeedDiagnoses =
    [
        ("J06.9", "Infección respiratoria aguda"),
        ("I10", "Hipertensión esencial"),
        ("E11.9", "Diabetes mellitus tipo 2"),
        ("M54.5", "Lumbago"),
        ("J45.9", "Asma"),
        ("K21.0", "Reflujo gastroesofágico"),
        ("N39.0", "Infección urinaria"),
        ("J00", "Resfrío común")
    ];

    public async Task SeedAsync(CancellationToken ct)
    {
        if (!await db.Diagnoses.AnyAsync(ct))
        {
            db.Diagnoses.AddRange(SeedDiagnoses.Select(d => new Diagnosis
            {
                Id = Guid.NewGuid(),
                Code = d.Code,
                Name = d.Name
            }));
            await db.SaveChangesAsync(ct);
        }

        var slug = configuration["Clinic:Slug"]?.Trim().ToLowerInvariant();
        var demo = slug == DemoSlug;
        var adminEmail = configuration["Seed:AdminEmail"] ?? $"admin@{slug}.local";
        var password = configuration["Seed:AdminPassword"] ?? (demo ? DemoPassword : "");
        // A real clinic holds health data: its first admin never gets the published demo password, and has to
        // choose their own on first sign-in.
        if (!demo && await users.FindByEmailAsync(adminEmail) is null && (password.Length < 12 || password == DemoPassword))
            throw new InvalidOperationException("Configurá Seed:AdminPassword con al menos 12 caracteres y distinta de la clave de la demo para crear el primer administrador.");
        var firstAdmin = await EnsureUserAsync(
            adminEmail,
            password,
            configuration["Seed:AdminFirstName"] ?? "Admin",
            configuration["Seed:AdminLastName"] ?? "Inicial",
            TenantRole.TenantAdmin,
            null,
            ct,
            mustChangePassword: !demo);

        if (!await db.Locations.AnyAsync(ct))
        {
            var clinicName = configuration["Clinic:Name"]?.Trim();
            db.Locations.Add(new Location
            {
                Id = Guid.NewGuid(),
                Name = string.IsNullOrEmpty(clinicName) ? "Consultorio" : clinicName,
                Address = "",
                IsActive = true
            });
            await db.SaveChangesAsync(ct);
        }

        if (!demo)
        {
            // Staff sign in with a document. Never overwrite an existing administrator's identity on restart.
            var employee = await db.Employees.SingleAsync(e => e.UserId == firstAdmin.Id, ct);
            if (string.IsNullOrWhiteSpace(employee.DocumentNumber))
            {
                var document = DocumentRules.Normalize(configuration["Seed:AdminDocument"]);
                if (DocumentRules.IsValid(document))
                {
                    if (await db.Employees.AnyAsync(e => e.DocumentNumber != null && e.DocumentNumber.ToUpper() == document.ToUpper(), ct))
                        throw new InvalidOperationException("Seed:AdminDocument ya pertenece a otra cuenta del equipo.");
                    employee.DocumentNumber = document;
                    await db.SaveChangesAsync(ct);
                }
                else if (!await db.Employees.AnyAsync(e => e.IsActive && e.User.Role == TenantRole.TenantAdmin &&
                    e.DocumentNumber != null && e.DocumentNumber.Length >= 6, ct))
                    throw new InvalidOperationException("Configurá Seed:AdminDocument con el documento del administrador inicial para que pueda ingresar.");
            }
            await InsurerCatalog.EnsureAsync(db, ct);
            await ClinicalLedgerSealer.SealAsync(db, false, ct);
            return;
        }

        await EnsureUserAsync("secretaria@demo.local", password, "Laura", "Benítez", TenantRole.Secretary, null, ct);
        await EnsureUserAsync("medico@demo.local", password, "Martín", "Ríos", TenantRole.Doctor, "MN 12345", ct);

        var zone = TimeZoneInfo.FindSystemTimeZoneById(configuration["TimeZone"] ?? "America/Argentina/Buenos_Aires");
        var admin = await users.FindByEmailAsync(adminEmail);
        await new DemoDataSeeder(db, users).SeedAsync(password, zone, admin?.Id, ct);
        await EnsureStaffDocuments(adminEmail, ct);
        await InsurerCatalog.EnsureAsync(db, ct);
        await new BillingDemoSeeder(db, zone, configuration["Clinic:Name"] ?? "Consultorio demo").SeedAsync(ct);
        await new CashDemoSeeder(db, zone).SeedAsync(ct);
        await new ResourcesDemoSeeder(db).SeedAsync(ct);
        await ClinicalLedgerSealer.SealAsync(db, true, ct);
    }

    private async Task<TenantUser> EnsureUserAsync(
        string email,
        string password,
        string firstName,
        string lastName,
        TenantRole role,
        string? licenseNumber,
        CancellationToken ct,
        bool mustChangePassword = false)
    {
        if (await users.FindByEmailAsync(email) is { } existing)
        {
            if (role != TenantRole.Patient)
                await EnsureEmployeeAsync(existing.Id, licenseNumber, null, ct);
            return existing;
        }

        var user = new TenantUser
        {
            Id = Guid.NewGuid(),
            UserName = email,
            Email = email,
            EmailConfirmed = true,
            FirstName = firstName,
            LastName = lastName,
            Role = role,
            MustChangePassword = mustChangePassword
        };
        var result = await users.CreateAsync(user, password);
        if (!result.Succeeded)
            throw new InvalidOperationException(string.Join(' ', result.Errors.Select(e => e.Description)));
        if (role != TenantRole.Patient)
            await EnsureEmployeeAsync(user.Id, licenseNumber, null, ct);
        return user;
    }

    private async Task EnsureEmployeeAsync(Guid userId, string? licenseNumber, Guid? specialtyId, CancellationToken ct)
    {
        var employee = await db.Employees.FirstOrDefaultAsync(e => e.UserId == userId, ct);
        if (employee is null)
        {
            db.Employees.Add(new Employee
            {
                Id = Guid.NewGuid(),
                UserId = userId,
                LicenseNumber = licenseNumber,
                SpecialtyId = specialtyId
            });
            await db.SaveChangesAsync(ct);
            return;
        }

        if (licenseNumber is not null)
            employee.LicenseNumber = licenseNumber;
        if (specialtyId is Guid specialty)
            employee.SpecialtyId = specialty;
        await db.SaveChangesAsync(ct);
    }

    private async Task EnsureStaffDocuments(string adminEmail, CancellationToken ct)
    {
        (string Email, string Document)[] known =
        [
            (adminEmail, "20000001"),
            ("secretaria@demo.local", "27111222"),
            ("medico@demo.local", "28111222"),
            ("elena.vazquez@demo.local", "29111222"),
            ("julian.costa@demo.local", "30111005"),
            ("sofia.herrera@demo.local", "31111222")
        ];
        foreach (var (email, document) in known)
        {
            var user = await users.FindByEmailAsync(email);
            if (user is null)
                continue;
            var employee = await db.Employees.FirstOrDefaultAsync(item => item.UserId == user.Id, ct);
            if (employee is null || !string.IsNullOrWhiteSpace(employee.DocumentNumber))
                continue;
            if (await db.Employees.AnyAsync(item => item.DocumentNumber == document, ct))
                continue;
            employee.DocumentNumber = document;
        }

        await db.SaveChangesAsync(ct);
    }
}

public static class DependencyInjection
{
    public static IServiceCollection AddInfrastructure(this IServiceCollection services, IConfiguration configuration)
    {
        var connection = configuration.GetConnectionString("Clinic")
            ?? throw new InvalidOperationException("Falta ConnectionStrings:Clinic.");
        services.AddScoped<AuditInterceptor>();
        services.AddDbContext<TenantDbContext>((provider, options) =>
            options.UseNpgsql(connection).AddInterceptors(provider.GetRequiredService<AuditInterceptor>()));
        services.AddSingleton<ICurrentTenant, ConfiguredClinic>();

        services.AddIdentityCore<TenantUser>(options =>
            {
                options.User.RequireUniqueEmail = true;
                options.Password.RequiredLength = 8;
                options.Password.RequireNonAlphanumeric = false;
            })
            .AddEntityFrameworkStores<TenantDbContext>();

        bool Has(params string[] names) => names.All(key => !string.IsNullOrWhiteSpace(configuration[key]));
        services.AddSingleton(provider =>
        {
            var demo = provider.GetRequiredService<IHostEnvironment>().IsDevelopment() &&
                provider.GetRequiredService<ICurrentTenant>().Slug == ClinicSeeder.DemoSlug;
            var smsDemo = demo && !configuration.GetSection("Twilio").Exists();
            var whatsAppDemo = demo && !configuration.GetSection("WhatsApp").Exists();
            return new PhonePrivacySettings(
                configuration["Privacy:ControllerName"]?.Trim(),
                configuration["Privacy:ControllerAddress"]?.Trim(),
                configuration["Privacy:SmsProcessingCountries"]?.Trim(),
                smsDemo,
                configuration.GetValue<bool>("Communications:SmsEnabled") &&
                    (smsDemo || Has("Twilio:ServiceSid", "Twilio:ApiKeySid", "Twilio:ApiKeySecret")),
                demo && !configuration.GetSection("Smtp").Exists(),
                Has("Smtp:Host", "Smtp:From", "Smtp:Username", "Smtp:Password"),
                whatsAppDemo && configuration.GetValue<bool>("Communications:WhatsAppEnabled"),
                configuration.GetValue<bool>("Communications:WhatsAppEnabled") &&
                    Has("WhatsApp:AccountSid", "WhatsApp:ApiKeySid", "WhatsApp:ApiKeySecret", "WhatsApp:From",
                        "WhatsApp:ConfirmationSid", "WhatsApp:ReminderSid"),
                configuration["Privacy:EmailProcessingCountries"]?.Trim(),
                configuration["Privacy:WhatsAppProcessingCountries"]?.Trim(),
                configuration["Privacy:TermsText"]?.Trim());
        });
        services.AddScoped<IEmailCodes, EmailCodes>();
        services.AddScoped<IRegistrationSms, RegistrationSms>();
        services.AddMemoryCache();
        services.AddHttpClient<TwilioVerify>(client => client.Timeout = TimeSpan.FromSeconds(10))
            .ConfigurePrimaryHttpMessageHandler(() => new HttpClientHandler { AllowAutoRedirect = false })
            .RemoveAllLoggers();
        services.AddScoped<ISmsGateway>(provider =>
        {
            if (provider.GetRequiredService<PhonePrivacySettings>().SmsSimulated)
                return ActivatorUtilities.CreateInstance<DemoSmsGateway>(provider);
            return provider.GetRequiredService<TwilioVerify>();
        });
        services.AddScoped<ITenantUserStore, TenantUserStore>();
        services.AddScoped<IEmployeeStore, EmployeeStore>();
        services.AddScoped<IRefreshSessionStore, RefreshSessionStore>();
        services.AddScoped<IOrganizationStore, OrganizationStore>();
        services.AddScoped<ISupplyStore, SupplyStore>();
        services.AddScoped<IScheduleStore, ScheduleStore>();
        services.AddScoped<IAppointmentStore, AppointmentStore>();
        services.AddScoped<IUnitOfWork, UnitOfWork>();
        services.AddScoped<IClientStore, ClientStore>();
        services.AddScoped<IMedicalRecordStore, MedicalRecordStore>();
        services.AddScoped<IBookingRequestStore, BookingRequestStore>();
        services.AddScoped<IWaitlistStore, WaitlistStore>();
        services.AddScoped<IClinicalStore, ClinicalStore>();
        services.AddScoped<IBillingStore, BillingStore>();
        services.AddScoped<IAuditStore, AuditStore>();
        services.AddScoped<IConsentStore, ConsentStore>();
        services.AddSingleton(new PrivacySchedule(
            configuration.GetSection("Privacy:Holidays").Get<DateOnly[]>() ?? [],
            configuration.GetValue<int?>("Privacy:WhatsAppHistoryDays"),
            configuration.GetValue<int?>("Privacy:ResolvedRequestDays")));
        services.AddScoped<IClinicSettingsStore, ClinicSettingsStore>();
        // Made-up CAEs and settlements are for the demo only; a real clinic gets none until the real services exist.
        if (string.Equals(configuration["Clinic:Slug"]?.Trim(), ClinicSeeder.DemoSlug, StringComparison.OrdinalIgnoreCase))
        {
            services.AddScoped<IFiscalAuthority, Fiscal.SimulatedFiscalAuthority>();
            services.AddScoped<ICardProcessor, Fiscal.SimulatedCardProcessor>();
        }
        else
        {
            services.AddScoped<IFiscalAuthority, Fiscal.UnconnectedFiscalAuthority>();
            services.AddScoped<ICardProcessor, Fiscal.UnconnectedCardProcessor>();
        }
        services.AddSingleton<ITokenService, JwtTokenService>();
        var access = new ClinicalAccessWindow(configuration.GetValue("ClinicalAccess:BeforeHours", 24),
            configuration.GetValue("ClinicalAccess:AfterDays", 30));
        if (access.BeforeHours is < 0 or > 8760 || access.AfterDays is < 0 or > 3650)
            throw new InvalidOperationException("Revisá los plazos de acceso a historias clínicas.");
        services.AddSingleton(access);
        services.AddSingleton<ITimeZoneProvider, ConfiguredTimeZone>();
        services.AddScoped<ClinicSeeder>();
        services.AddSingleton(TimeProvider.System);
        return services;
    }
}
