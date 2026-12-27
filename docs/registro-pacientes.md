# Registro, recuperación de contraseña y avisos de turnos

La web y la app ofrecen iniciar sesión, crear una cuenta de paciente o pedir turno sin cuenta. Las altas de personal y las cuentas que entrega administración conservan su circuito de clave temporal.

El correo es el medio predeterminado. El teléfono sigue siendo necesario para coordinar turnos. Verificar el correo no verifica el teléfono ni da acceso a una historia clínica. La vinculación presencial sigue vigente. El inicio de sesión conserva el documento y la contraseña.

## Primera apertura de Administración

Cada consultorio confirma su nombre y los datos del responsable. La migración `RequireClinicController` conserva los datos existentes. Al actualizar una instalación que todavía no tenga todos los datos obligatorios, coordiná el primer ingreso con el administrador. El portal, la app y el resto de la API quedan bloqueados hasta que los guarde, incluso en la demo.

1. Ingresá a Administración con el documento y la contraseña del administrador. En una instalación nueva fuera de la demo, configurá antes `Seed__AdminDocument` y `Seed__AdminPassword`. El primer ingreso requiere cambiar la clave temporal. Un documento ya asignado se conserva al reiniciar.
2. Completá el nombre público de la clínica y los datos del responsable (nombre completo o razón social, CUIT, domicilio legal, localidad, provincia y correo de contacto). El sistema propone los valores disponibles, incluidos los antiguos `Privacy__ControllerName` y `Privacy__ControllerAddress` del servidor. Revisá que la calle y la numeración no repitan la localidad o la provincia.
3. Elegí **Guardar y habilitar el consultorio**. La API valida los campos y el dígito verificador del CUIT. El CUIT del responsable es independiente del fiscal y no aparece en el aviso público. Usá datos ficticios en la demo.
4. Para actualizarlos, abrí **Configuración → General → Datos de la clínica**. Los cambios quedan auditados y actualizan la versión del aviso. Las autorizaciones previas para WhatsApp requieren renovación al cambiar la versión. En el mismo formulario podés agregar otro correo o teléfono opcional para el aviso.

El estado público `GET /api/clinica` informa `setupRequired`. Mientras sea verdadero solo se habilita la gestión de la sesión del administrador y la configuración inicial. La API rechaza las demás operaciones. Quienes hayan abierto antes el portal o la app pueden pulsar **Reintentar** una vez completada la configuración.

## Configuración por consultorio

Cada instalación tiene su propia API y base de datos. Guardá las credenciales en el gestor de secretos del servidor y reiniciá la API al cambiar las variables. Los dos servicios opcionales vienen apagados. Habilitalos solo para las clínicas que contraten el servicio correspondiente. El sistema no da de alta planes ni cobra el consumo del proveedor.

| Canal | Configuración de producción |
| --- | --- |
| Correo | `Smtp__Host`, `Smtp__Port` (587 por defecto), `Smtp__From`, `Smtp__Username`, `Smtp__Password`. Usá un servidor con STARTTLS y autenticación por usuario y contraseña. |
| SMS | `Communications__SmsEnabled=true` y las credenciales de Verify indicadas más abajo. |
| WhatsApp | `Communications__WhatsAppEnabled=true`, `WhatsApp__AccountSid`, `WhatsApp__ApiKeySid`, `WhatsApp__ApiKeySecret`, `WhatsApp__From` (remitente habilitado con prefijo internacional, sin el prefijo de canal), `WhatsApp__ConfirmationSid` y `WhatsApp__ReminderSid` (plantillas aprobadas). |

Completá también la información de privacidad de cada canal. Verificá `emailReady`, `smsNoticeReady` y `whatsAppReady` en `GET /api/clinica/privacidad`. Estos indicadores comprueban la configuración local. Probá la entrega con destinatarios autorizados antes de abrir el servicio. Una vez habilitado el consultorio, sin correo ni SMS queda cerrado el registro público. Si solo se habilita SMS, el alta requiere consentimiento explícito para cada envío.

### Correo y recuperación

El registro solicita un código de seis dígitos válido durante diez minutos. Las cuentas anteriores y las creadas por SMS pueden agregar un correo desde **Mi perfil** con la contraseña actual y el código enviado a la dirección elegida. Cada correo verificado pertenece a una sola cuenta de paciente por consultorio. Se conserva separado del identificador interno de Identity.

En **Iniciar sesión → ¿Olvidaste tu contraseña? → Recuperar por correo electrónico**, el paciente pide otro código y elige una nueva contraseña. La API devuelve el mismo mensaje para cualquier dirección válida. El envío se procesa en segundo plano solo para pacientes con correo verificado. Al cambiar la contraseña se revocan las sesiones. Sin acceso al correo, se mantiene la recuperación presencial. El personal sigue gestionando el acceso con administración.

Los códigos están vinculados al trámite y a la solicitud. Se guardan como HMAC, con un máximo de cinco intentos y tres envíos cada diez minutos por dirección y finalidad, separados por al menos un minuto. Los pedidos de recuperación pendientes de envío están en memoria. Si se reinicia la API antes de procesarlos, hay que volver a pedir el código.

### WhatsApp

En **Mi perfil**, el paciente puede autorizar o retirar los avisos y guardar el cambio. La autorización corresponde al número indicado. Solo se procesan turnos futuros de fichas vinculadas a la cuenta, en estado reservado o reprogramado. Una solicitud pendiente o una reserva sin cuenta vinculada queda fuera. El permiso de SMS es independiente.

La API revisa los turnos cada minuto. Envía la confirmación de la reserva o del nuevo horario y un recordatorio al entrar en las 24 horas previas. Si faltan menos de 24 horas al confirmar, envía un único mensaje. Un fallo de envío se reintenta a los cinco minutos, hasta tres intentos. Si la respuesta del proveedor se pierde, puede haber un duplicado. La aceptación del proveedor no acredita entrega ni asistencia.

Configurá dos [plantillas de Twilio para WhatsApp](https://www.twilio.com/docs/content/send-templates-created-with-the-content-template-builder) con variables posicionales `{{1}}` para la fecha y `{{2}}` para la hora local del consultorio. Usá textos discretos, por ejemplo «Tu reserva está confirmada para el {{1}} a las {{2}}». Evitá nombres, documentos, especialidad, diagnósticos o motivos de consulta. El costo depende de la cuenta del proveedor.

## Privacidad en Argentina

El celular es un requisito del consultorio para el alta en línea con verificación por SMS. La reserva sin cuenta pide un teléfono de contacto y funciona sin código. Recepción mantiene la atención presencial. Antes de pedir los datos, ofrecé el aviso completo y explicá qué ocurre si falta el teléfono o hay un error. La [Ley 25.326, arts. 4 a 6](https://www.argentina.gob.ar/normativa/nacional/ley-25326-64790/actualizacion) exige que los datos sean pertinentes, que se informe de antemano y que exista una base válida para el tratamiento. Documentá la necesidad de cada dato en cada trámite.

Antes de usar datos reales, configurá los siguientes valores en el servidor de cada consultorio y reiniciá la API. Son públicos y se muestran en el aviso.

| Variable | Qué informar |
| --- | --- |
| `Privacy__EmailProcessingCountries` | Países de tratamiento del servicio de correo |
| `Privacy__WhatsAppProcessingCountries` | Países de tratamiento de Twilio y WhatsApp |
| `Privacy__SmsProcessingCountries` | Países de tratamiento confirmados para el servicio de SMS, incluyendo subencargados |

Para cada canal real, la API exige responsable, domicilio y países de tratamiento. Verificá el texto que devuelve `GET /api/clinica/privacidad` y conservá una copia fechada de cada aviso publicado, también al cambiar los datos del responsable.

### Antes de habilitar el servicio

- Acordá con los proveedores la finalidad, confidencialidad, seguridad, conservación y eliminación de datos. Comprobá países y subencargados. Si hay una transferencia internacional, documentá el mecanismo aplicable según la [AAIP](https://www.argentina.gob.ar/transferencias-internacionales), por ejemplo cláusulas contractuales modelo cuando correspondan. La autorización de un SMS por sí sola no resuelve ese análisis. Revisá los artículos 12 y 25 de la Ley 25.326 y su [reglamentación](https://www.argentina.gob.ar/normativa/nacional/70368/actualizacion).
- Revisá las [obligaciones del responsable ante la AAIP](https://www.argentina.gob.ar/aaip/datospersonales/responsables/obligaciones), incluidas las inscripciones aplicables. Asigná quién responde solicitudes de acceso, rectificación, supresión y revocación. El retiro del consentimiento tiene efecto hacia adelante.
- Usá un nombre de servicio reconocible y discreto. Revisá el mensaje real en español con un número autorizado. Evitá especialidad, diagnóstico, turno, documento y cualquier dato que revele información clínica. Respetá la [confidencialidad del paciente](https://www.argentina.gob.ar/normativa/nacional/160432/actualizacion). Usá HTTPS y excluí cuerpos de solicitudes, códigos y teléfonos de los registros del servidor, proxy y monitoreo.
- El permiso para el código se agota con ese envío. No habilita recordatorios automáticos, campañas ni publicidad. Cualquier uso promocional necesita un análisis separado de la [Ley 26.951 sobre el Registro Nacional No Llame](https://www.argentina.gob.ar/normativa/nacional/ley-26951-233066/texto) y del artículo 27 de la Ley 25.326.

## SMS opcional con Twilio Verify

Usá un servicio [Twilio Verify](https://www.twilio.com/docs/verify/api/verification) dedicado al registro de este consultorio. Habilitá SMS para Argentina y configurá códigos de seis dígitos con una validez de diez minutos. Revisá los límites de gasto y la protección contra fraude antes de habilitar los envíos.

Guardá estas variables en el gestor de secretos del servidor. No las incluyas en el repositorio ni en las aplicaciones cliente.

| Variable | Valor |
| --- | --- |
| `Twilio__ServiceSid` | Identificador del servicio Verify que empieza con `VA` |
| `Twilio__ApiKeySid` | Identificador de la clave de API que empieza con `SK` |
| `Twilio__ApiKeySecret` | Secreto de esa clave |

La [autenticación de Twilio](https://www.twilio.com/docs/usage/requests-to-twilio) se realiza en el servidor. Si falta la configuración de Verify, el registro por correo sigue disponible cuando esté configurado. El ingreso de usuarios existentes y la reserva sin cuenta siguen disponibles.

## Prueba local

Usá `ASPNETCORE_ENVIRONMENT=Development`, `Clinic__Slug=demo`, una base de datos aislada y datos ficticios. Sin las secciones `Smtp`, `Twilio` ni `WhatsApp`, la API simula los canales habilitados. Buscá `[DEMO EMAIL]` o `[DEMO SMS]` en la consola para ingresar el código. Para probar los extras activá los indicadores del canal correspondiente. Los avisos simulados aparecen como `[DEMO WHATSAPP]`. Configurar credenciales reales puede generar costos incluso en desarrollo. No reutilices una base de prueba en producción.

## Funcionamiento del SMS

1. El paciente acepta la versión vigente del aviso y autoriza por separado cada SMS, también al reenviar. Cambiar el número borra esa autorización en pantalla. La API normaliza el documento y el celular. Solo el número se envía a Twilio como dato del paciente.
2. La API permite un envío por minuto y hasta tres por número en una ventana de diez minutos. Admite cinco intentos por solicitud. Por IP y por instancia admite cinco pedidos de envío y quince intentos de registro cada diez minutos. En instalaciones con proxy, verificá qué dirección recibe la API.
3. El servidor vincula la solicitud al documento y al celular. El reenvío reemplaza el identificador anterior. Twilio puede mantener los mismos dígitos durante su [plazo de validez](https://www.twilio.com/docs/verify/api/rate-limits-and-timeouts).
4. La cuenta se crea tras la [aprobación del código](https://www.twilio.com/docs/verify/api/verification-check). Un código aprobado no puede usarse para dos altas. Si el alta falla después de la aprobación, hace falta pedir otro código.
5. Para consultar los antecedentes sigue siendo necesaria la vinculación presencial con documento y el código generado en Historia clínica.

Las migraciones `RegistrationSms`, `RecordSmsConsent` y `PatientCommunications` se aplican al iniciar la API. Actualizá la web y la app junto con el servidor. Una versión antigua del cliente o una solicitud con un aviso desactualizado no podrá pedir códigos.

## Constancias y conservación

El servidor guarda la autorización antes de contactar a Twilio, incluso si el envío falla o se abandona el registro. La [política de Twilio Verify](https://www.twilio.com/docs/verify/consent-opt-in) pide poder acreditar cada autorización previa. En `SmsConsentReceipts` se registran la fecha UTC, el canal declarado por el cliente, el texto, la versión y huella del aviso, si fue una simulación y un identificador del número calculado mediante HMAC por consultorio. El DNI, los dígitos del código y el teléfono en claro quedan fuera de esta tabla. El teléfono de contacto se conserva por separado en la cuenta o solicitud según su finalidad.

La constancia acredita una solicitud. Solo `VerifiedAt` indica que se comprobó el código y ninguno de esos datos prueba identidad civil. Para investigar un reclamo, personal autorizado puede contrastar el número normalizado con `PhoneKey` usando la misma derivación de `RegistrationSms` y la clave vigente cuando se solicitó el código. Protegé esas claves y contemplá su rotación. No difundas secretos ni datos de otras personas al responder un requerimiento.

El proceso diario elimina desafíos vencidos y constancias que hayan cumplido 90 días. Ese plazo es una decisión operativa revisable. Validalo frente a la finalidad y al contrato antes de producción, incluyendo copias de respaldo y plazos propios del proveedor. Si cambia, actualizá `SmsProofDays` y la versión base del aviso en `PrivacyService.VersionOf`.

Para regenerar los contratos desde `frontend`, ejecutá `npm run sdk:generate -- --module=auth` y `npm run sdk:generate -- --module=clinic`. Revisá el diff de los tipos ajenos a estos cambios. El contrato OpenAPI del repositorio todavía no cubre todos los demás módulos del SDK.
