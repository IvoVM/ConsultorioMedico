# Alta de pacientes por SMS

La web y la app ofrecen iniciar sesión, crear una cuenta de paciente o pedir turno sin cuenta. Las altas de personal y las cuentas que entrega administración conservan su circuito de clave temporal.

## Privacidad del teléfono en Argentina

El celular es un requisito del consultorio para el alta en línea con verificación por SMS. La reserva sin cuenta pide un teléfono de contacto y funciona sin código. Recepción mantiene la atención presencial. Antes de pedir los datos, ofrecé el aviso completo y explicá qué ocurre si falta el teléfono o hay un error. La [Ley 25.326, arts. 4 a 6](https://www.argentina.gob.ar/normativa/nacional/ley-25326-64790/actualizacion) exige que los datos sean pertinentes, que se informe de antemano y que exista una base válida para el tratamiento. Documentá la necesidad de cada dato en cada trámite.

Antes de usar datos reales, configurá los siguientes valores en el servidor de cada consultorio y reiniciá la API. Son públicos y se muestran en el aviso.

| Variable | Qué informar |
| --- | --- |
| `Privacy__ControllerName` | Nombre completo o razón social de quien es responsable de la base de pacientes |
| `Privacy__ControllerAddress` | Domicilio real del responsable, con localidad, provincia y país |
| `Privacy__SmsProcessingCountries` | Países de tratamiento confirmados para el servicio de SMS, incluyendo subencargados |

Sin cualquiera de los tres, la API rechaza el envío real antes de contactar al proveedor. La reserva sin cuenta y otros formularios siguen disponibles, por lo que debés completar la identidad y el domicilio antes de abrirlos al público. En **Administración → Configuración → General → Privacidad** ingresá el contacto público para ejercer derechos. Si está vacío se indica recepción. Verificá el texto que devuelve `GET /api/clinica/privacidad` y conservá una copia fechada de cada aviso publicado, también al cambiar los datos del responsable.

### Antes de habilitar el servicio

- Acordá con los proveedores la finalidad, confidencialidad, seguridad, conservación y eliminación de datos. Comprobá países y subencargados. Si hay una transferencia internacional, documentá el mecanismo aplicable según la [AAIP](https://www.argentina.gob.ar/transferencias-internacionales), por ejemplo cláusulas contractuales modelo cuando correspondan. La autorización de un SMS por sí sola no resuelve ese análisis. Revisá los artículos 12 y 25 de la Ley 25.326 y su [reglamentación](https://www.argentina.gob.ar/normativa/nacional/70368/actualizacion).
- Revisá las [obligaciones del responsable ante la AAIP](https://www.argentina.gob.ar/aaip/datospersonales/responsables/obligaciones), incluidas las inscripciones aplicables. Asigná quién responde solicitudes de acceso, rectificación, supresión y revocación. El retiro del consentimiento tiene efecto hacia adelante.
- Usá un nombre de servicio reconocible y discreto. Revisá el mensaje real en español con un número autorizado. Evitá especialidad, diagnóstico, turno, documento y cualquier dato que revele información clínica. Respetá la [confidencialidad del paciente](https://www.argentina.gob.ar/normativa/nacional/160432/actualizacion). Usá HTTPS y excluí cuerpos de solicitudes, códigos y teléfonos de los registros del servidor, proxy y monitoreo.
- El permiso para el código se agota con ese envío. No habilita recordatorios automáticos, campañas ni publicidad. Cualquier uso promocional necesita un análisis separado de la [Ley 26.951 sobre el Registro Nacional No Llame](https://www.argentina.gob.ar/normativa/nacional/ley-26951-233066/texto) y del artículo 27 de la Ley 25.326.

## Configuración de la API

Usá un servicio [Twilio Verify](https://www.twilio.com/docs/verify/api/verification) dedicado al registro de este consultorio. Habilitá SMS para Argentina y configurá códigos de seis dígitos con una validez de diez minutos. Revisá los límites de gasto y la protección contra fraude antes de habilitar los envíos.

Guardá estas variables en el gestor de secretos del servidor. No las incluyas en el repositorio ni en las aplicaciones cliente.

| Variable | Valor |
| --- | --- |
| `Twilio__ServiceSid` | Identificador del servicio Verify que empieza con `VA` |
| `Twilio__ApiKeySid` | Identificador de la clave de API que empieza con `SK` |
| `Twilio__ApiKeySecret` | Secreto de esa clave |

La [autenticación de Twilio](https://www.twilio.com/docs/usage/requests-to-twilio) se realiza en el servidor. En producción, si falta la configuración, el alta pública queda bloqueada. El ingreso de usuarios existentes y la reserva sin cuenta siguen disponibles.

## Prueba local

Con `ASPNETCORE_ENVIRONMENT=Development`, `Clinic__Slug=demo` y sin la sección `Twilio`, la API simula el envío. Usá datos ficticios. Buscá la línea `[DEMO SMS]` en la consola de la API e ingresá los seis dígitos en la segunda pantalla. Si hay configuración de Twilio, incluso en desarrollo, puede haber envíos reales con costo.

## Funcionamiento

1. El paciente acepta la versión vigente del aviso y autoriza por separado cada SMS, también al reenviar. Cambiar el número borra esa autorización en pantalla. La API normaliza el documento y el celular. Solo el número se envía a Twilio como dato del paciente.
2. La API permite un envío por minuto y hasta tres por número en una ventana de diez minutos. Admite cinco intentos por solicitud. Por IP y por instancia admite cinco pedidos de envío y quince intentos de registro cada diez minutos. En instalaciones con proxy, verificá qué dirección recibe la API.
3. El servidor vincula la solicitud al documento y al celular. El reenvío reemplaza el identificador anterior. Twilio puede mantener los mismos dígitos durante su [plazo de validez](https://www.twilio.com/docs/verify/api/rate-limits-and-timeouts).
4. La cuenta se crea tras la [aprobación del código](https://www.twilio.com/docs/verify/api/verification-check). Un código aprobado no puede usarse para dos altas. Si el alta falla después de la aprobación, hace falta pedir otro código.
5. Para consultar los antecedentes sigue siendo necesaria la vinculación presencial con documento y el código generado en Historia clínica.

Las migraciones `RegistrationSms` y `RecordSmsConsent` se aplican al iniciar la API. Actualizá la web y la app junto con el servidor. Una versión antigua del cliente o una solicitud con un aviso desactualizado no podrá pedir códigos.

## Constancias y conservación

El servidor guarda la autorización antes de contactar a Twilio, incluso si el envío falla o se abandona el registro. La [política de Twilio Verify](https://www.twilio.com/docs/verify/consent-opt-in) pide poder acreditar cada autorización previa. En `SmsConsentReceipts` se registran la fecha UTC, el canal declarado por el cliente, el texto, la versión y huella del aviso, si fue una simulación y un identificador del número calculado mediante HMAC por consultorio. El DNI, los dígitos del código y el teléfono en claro quedan fuera de esta tabla. El teléfono de contacto se conserva por separado en la cuenta o solicitud según su finalidad.

La constancia acredita una solicitud. Solo `VerifiedAt` indica que se comprobó el código y ninguno de esos datos prueba identidad civil. Para investigar un reclamo, personal autorizado puede contrastar el número normalizado con `PhoneKey` usando la misma derivación de `RegistrationSms` y la clave vigente cuando se solicitó el código. Protegé esas claves y contemplá su rotación. No difundas secretos ni datos de otras personas al responder un requerimiento.

El proceso diario elimina desafíos vencidos y constancias que hayan cumplido 90 días. Ese plazo es una decisión operativa revisable. Validalo frente a la finalidad y al contrato antes de producción, incluyendo copias de respaldo y plazos propios del proveedor. Si cambia, actualizá `SmsProofDays` y la versión del aviso en `PrivacyService`.

Para regenerar los contratos desde `frontend`, ejecutá `npm run sdk:generate -- --module=auth` y `npm run sdk:generate -- --module=clinic`. Revisá el diff de los tipos ajenos a estos cambios. El contrato OpenAPI del repositorio todavía no cubre todos los demás módulos del SDK.
