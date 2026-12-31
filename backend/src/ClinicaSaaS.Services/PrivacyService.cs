using System.Text.Json;
using System.Security.Cryptography;
using ClinicaSaaS.Domain;

namespace ClinicaSaaS.Services;

// General consent and the information provided before collecting patient data (Ley 25.326, art. 6).
// Each SMS request has a separate receipt, including abandoned signups.
public class PrivacyService(
    IClinicSettingsStore settings,
    PhonePrivacySettings phonePrivacy,
    IConsentStore consents,
    PrivacySchedule retention,
    IBookingRequestStore requests,
    IWaitlistStore waitlist,
    IAuditStore audit,
    ICurrentUser currentUser,
    TimeProvider clock)
{
    // Change it whenever the text below changes what a person agrees to: older agreements keep the version they read.
    public static string VersionOf(ClinicSettings clinic) => $"20261226-{clinic.ControllerRevision}";
    private PrivacyNoticeDto? notice;
    public async Task<string> VersionAsync(CancellationToken ct) => (await NoticeAsync(ct)).Version;

    private static string Fingerprint(object value) =>
        Convert.ToHexString(SHA256.HashData(JsonSerializer.SerializeToUtf8Bytes(value)))[..20];

    public static PrivacyOrigin PatientOrigin(PrivacyOrigin? origin) =>
        origin is PrivacyOrigin.Mobile or PrivacyOrigin.Web ? origin.Value :
            throw new BusinessRuleException("Indicá si el trámite se inició en la web o en la app.");

    public async Task RecordTermsAsync(Guid userId, PrivacyNoticeDto edition, PrivacyOrigin origin, CancellationToken ct)
    {
        foreach (var action in new[] { PrivacyAction.NoticePresented, PrivacyAction.TermsAccepted })
            consents.Track(new PrivacyEvent { Id = Guid.NewGuid(), UserId = userId, Action = action,
                Origin = origin, Version = edition.Version, At = clock.GetUtcNow() });
        await audit.RecordAsync(userId, "aceptación de términos", "Privacidad", null, edition.TermsVersion, ct);
    }

    public static void RequireTerms(PrivacyNoticeDto edition, bool accepted, string? version)
    {
        if (!accepted) throw new BusinessRuleException("Aceptá los términos y condiciones para crear tu cuenta.");
        if (version != edition.TermsVersion)
            throw new ConflictException("Los términos cambiaron. Volvé a abrir el formulario para revisarlos.");
    }

    public const int SmsProofDays = 90;

    // How long a request that never became an appointment, or a closed waitlist entry, is kept before deletion.
    public const int ClosedRequestDays = 90;

    public async Task<PrivacyNoticeDto> NoticeAsync(CancellationToken ct)
    {
        if (notice != null) return notice;
        var clinic = await settings.GetAsync(ct);
        if (ControllerDetails.Required(clinic)) throw new BusinessRuleException(ClinicSettingsService.PendingSetup);
        var revision = VersionOf(clinic);
        var controller = clinic.ControllerName;
        var address = $", con domicilio en {clinic.ControllerAddress}, {clinic.ControllerLocality}, {clinic.ControllerProvince}, Argentina,";
        var contact = $"por correo a {clinic.ControllerEmail}";
        if (!string.IsNullOrWhiteSpace(clinic.PrivacyContact) &&
            !string.Equals(clinic.PrivacyContact, clinic.ControllerEmail, StringComparison.OrdinalIgnoreCase))
            contact += $" o a través de {clinic.PrivacyContact}";
        var summary = $"{controller}{address} es responsable de tus datos. Podés consultarlos, corregirlos o pedir su eliminación {contact}.";
        var smsText = $"Uso este celular y autorizo a {controller} a enviarme un único código por SMS mediante Twilio. Sin publicidad.";
        var whatsAppText = $"Autorizo a {controller} a enviarme confirmaciones y recordatorios de turnos por WhatsApp a este número. Puedo desactivarlos en Mi perfil.";
        var mail = phonePrivacy.EmailSimulated ? "En esta demo no se envían correos."
            : phonePrivacy.EmailReady ? $"El proveedor de correo procesa tu dirección en {phonePrivacy.EmailProcessingCountries}."
            : "El correo no está disponible en este momento.";
        var whatsApp = phonePrivacy.WhatsAppSimulated ? "En esta demo se simulan los mensajes."
            : phonePrivacy.WhatsAppReady ? $"Twilio y WhatsApp reciben el número, la fecha y la hora del turno y pueden procesarlos en {phonePrivacy.WhatsAppProcessingCountries}."
            : "Los avisos por WhatsApp están desactivados.";
        var processing = !phonePrivacy.SmsNoticeReady ? "El SMS está desactivado."
            : phonePrivacy.SmsSimulated
            ? "Estás en una demostración. El código es simulado y tu número no se envía a Twilio."
            : $"El número puede procesarse en {phonePrivacy.SmsProcessingCountries}.";
        PrivacySectionDto[] sections =
        [
            new("Responsable y finalidad",
                $"{controller}{address} es responsable de la base de pacientes de {clinic.Name}. El proveedor del sistema procesa los datos por cuenta del consultorio. Usamos tu nombre, documento, cobertura y datos de tus turnos para gestionar reservas, atenderte y cobrar la consulta."),
            new("Teléfono de contacto",
                "Administración usa tu teléfono para confirmar, reprogramar o cancelar turnos. También lo usamos para limitar solicitudes pendientes y evitar abusos en el envío de códigos. Si es incorrecto, podés perderte avisos o el código puede llegar a otra persona. No usamos tus datos para publicidad ni los compartimos para ese fin. El contacto de emergencia es opcional y solo puede informarse si esa persona aceptó que la llamemos en una emergencia."),
            new("Qué es obligatorio",
                "Para crear una cuenta o pedir turno en línea, el consultorio requiere nombre, apellido, documento y teléfono. Sin ellos no podés completar el trámite en línea. Si no indicás obra social, el turno será particular. Para crear la cuenta necesitás verificar tu correo o, si está habilitado, autorizar y verificar un SMS. Si preferís no hacerlo, podés reservar sin cuenta con un teléfono de contacto o consultar en recepción."),
            new("Correo electrónico",
                $"Usamos tu dirección para verificar tu cuenta y recuperar tu contraseña con códigos de un solo uso. {mail} No incluimos datos clínicos en el correo. Guardamos el correo verificado hasta que cierres tu cuenta. La verificación no reemplaza el control de identidad presencial."),
            new("Avisos opcionales de turnos",
                $"{whatsApp} Si los autorizás, guardamos tu número, la fecha y la versión del aviso mientras estén activos. Podés activarlos desde Mi perfil y retirarlos también desde Privacidad. Solo se envían para turnos de tu ficha vinculada."),
            new("Código por SMS",
                $"Al pedir un código por SMS, autorizás que Twilio y los operadores de telefonía reciban tu número para entregar ese SMS. {processing} No les enviamos tu documento ni datos clínicos. Cada autorización vale para un solo envío. Tu operador puede aplicar cargos. El código solo confirma acceso al celular. Para consultar tu historia clínica verificamos tu identidad por separado."),
            new("Datos de salud",
                "La especialidad que pedís y lo que se escribe en tu historia clínica son datos sensibles. Nadie está obligado a darlos, pero sin los datos necesarios podríamos no poder atenderte. El personal autorizado debe respetar la confidencialidad."),
            new("Otros destinatarios",
                "Tu obra social, si la usás, recibe lo necesario para autorizar y facturar la prestación. Una autoridad los recibe solo cuando una ley lo exige."),
            new("Cuánto tiempo los guardamos",
                $"La historia clínica, al menos diez años desde la última actuación (Ley 26.529, art. 18). Los comprobantes, el plazo que fija la ley fiscal. Una solicitud que no llegó a turno y un lugar en la lista de espera que ya se cerró se borran a los {ClosedRequestDays} días."),
            new("Constancias de privacidad",
                "Para acreditar las decisiones sobre tu cuenta guardamos la versión presentada, la aceptación de términos, la fecha y el canal. El historial de WhatsApp incluye los últimos cuatro dígitos del número. Registramos tus solicitudes y respuestas para tramitarlas y acreditar su resolución. Conservamos estas constancias mientras sean necesarias para su finalidad y para atender obligaciones o reclamos."),
            new("Constancia del SMS",
                $"Incluso si no terminás el alta, guardamos una constancia para atender consultas y acreditar tu autorización. Se elimina en la limpieza diaria al cumplir {SmsProofDays} días. Incluye fecha, canal, texto autorizado, versión del aviso, un identificador protegido del número y si se verificó. No incluye el código, el documento ni el teléfono en claro."),
            new("Tus derechos",
                $"Podés solicitar acceso, corrección, actualización, supresión o retiro de permisos desde Privacidad o {contact}. El retiro no afecta el tratamiento anterior. Conservamos los registros que la ley exige durante el plazo obligatorio."),
            new("Ley 25.326",
                "El titular de los datos personales tiene la facultad de ejercer el derecho de acceso a los mismos en forma gratuita a intervalos no inferiores a seis meses, salvo que se acredite un interés legítimo al efecto conforme lo establecido en el artículo 14, inciso 3 de la Ley Nº 25.326. LA AGENCIA DE ACCESO A LA INFORMACIÓN PÚBLICA, en su carácter de Órgano de Control de la Ley Nº 25.326, tiene la atribución de atender las denuncias y reclamos que interpongan quienes resulten afectados en sus derechos por incumplimiento de las normas vigentes en materia de protección de datos personales.")
        ];
        var terms = string.IsNullOrWhiteSpace(phonePrivacy.TermsText)
            ? $"""
              {clinic.Name} ofrece esta cuenta para gestionar turnos, consultar información y acceder a documentos habilitados por el consultorio. Responsable del servicio: {controller}. Contacto: {clinic.ControllerEmail}.

              Usá datos propios y actualizados. Mantené en secreto tu contraseña y tus códigos. Para actuar por otra persona, consultá en recepción. Verificar un correo o celular no sustituye la verificación de identidad para vincular la ficha.

              Una solicitud necesita confirmación del consultorio. Podés cancelar un turno reservado o reprogramado desde tu cuenta con al menos 24 horas de anticipación. Para otros cambios, contactá a recepción. La cobertura está sujeta a verificación. Consultá costos y copagos antes de la atención.

              La plataforma no atiende urgencias. Ante una emergencia acudí a una guardia o al servicio local de emergencias. Si el sistema no está disponible, comunicate con el consultorio.

              Los avisos por WhatsApp son opcionales. La aceptación de estas condiciones no autoriza publicidad ni procedimientos médicos. Consultá el aviso de privacidad para conocer el uso de tus datos, tus derechos y la conservación de la documentación.

              No accedas a cuentas ajenas ni interfieras con el servicio. Podés cerrar tu cuenta en Privacidad tras cancelar turnos futuros. Se mantiene la documentación de guarda obligatoria. Se aplica la legislación argentina y se respetan los derechos irrenunciables de las personas usuarias.
              """
            : phonePrivacy.TermsText;
        var termsVersion = Fingerprint(new { clinic.Name, controller, terms });
        var version = Fingerprint(new { revision, summary, sections, smsText, whatsAppText, termsVersion,
            phonePrivacy.EmailReady, phonePrivacy.WhatsAppReady, phonePrivacy.SmsNoticeReady });
        var edition = new PrivacyNoticeDto(version, clinic.Name, sections, summary, smsText,
            SmsConsent.NoticeIdFor(version, summary, smsText, sections), phonePrivacy.SmsNoticeReady,
            phonePrivacy.EmailReady, phonePrivacy.WhatsAppReady, whatsAppText, terms, termsVersion);
        await consents.ArchiveAsync(new LegalEdition { Version = version, Content = JsonSerializer.Serialize(edition),
            ArchivedAt = clock.GetUtcNow() }, ct);
        return notice = edition;
    }

    // Deletes online requests that never became an appointment and closed waitlist entries older than the limit.
    public async Task<(int Requests, int Waitlist)> PurgeExpiredAsync(CancellationToken ct)
    {
        var before = clock.GetUtcNow().AddDays(-ClosedRequestDays);
        var removedRequests = await requests.RemoveExpiredAsync(before, ct);
        var removedWaitlist = await waitlist.RemoveClosedAsync(before, ct);
        var purged = await consents.PurgeAsync(retention.Cutoff(clock.GetUtcNow(), retention.WhatsAppHistoryDays),
            retention.Cutoff(clock.GetUtcNow(), retention.ResolvedRequestDays), ct);
        if (purged > 0) await audit.RecordAsync(null, "depuración", "Privacidad", null, $"{purged} constancias vencidas", ct);
        if (removedRequests + removedWaitlist > 0)
            await audit.RecordAsync(null, "depuracion", "Privacidad", null, $"{removedRequests} solicitudes y {removedWaitlist} esperas de antes del {before:yyyy-MM-dd}", ct);
        return (removedRequests, removedWaitlist);
    }

    public async Task RequireCurrentAsync(string? version, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(version))
            throw new BusinessRuleException("Volvé a abrir el aviso de privacidad para seguir.");
        if (version != await VersionAsync(ct))
            throw new BusinessRuleException("Cambió el aviso de privacidad. Actualizá la pantalla para revisar la versión vigente.");
    }

    public static void RequireInformed(bool informed)
    {
        if (!informed)
            throw new BusinessRuleException("Contale al paciente el aviso de privacidad y marcá que lo hiciste antes de cargar sus datos.");
    }

    // An emergency contact is a third person's name and phone: it is kept only when the patient says that person
    // agreed to be called (Ley 25.326, art. 5).
    public static void RequireContactAgreed(bool agreed)
    {
        if (!agreed)
            throw new BusinessRuleException("Confirmá con el paciente que su contacto de emergencia aceptó que lo llamemos.");
    }

    public Task RecordAsync(string documentNumber, Guid? clientId, ConsentChannel channel, CancellationToken ct, Guid? actor = null) =>
        RecordAsync(ConsentKind.PrivacyNotice, documentNumber, clientId, channel, ct, actor);

    public async Task RecordAsync(ConsentKind kind, string documentNumber, Guid? clientId, ConsentChannel channel, CancellationToken ct, Guid? actor = null) =>
        await consents.AddAsync(new PrivacyConsent
        {
            Id = Guid.NewGuid(),
            DocumentNumber = documentNumber,
            ClientId = clientId,
            Kind = kind,
            Channel = channel,
            NoticeVersion = await VersionAsync(ct),
            RecordedBy = actor ?? currentUser.Id,
            At = clock.GetUtcNow()
        }, ct);
}
