# Alta de pacientes por SMS

La web y la app ofrecen iniciar sesión, crear una cuenta de paciente o pedir turno sin cuenta. Las altas de personal y las cuentas que entrega administración conservan su circuito de clave temporal.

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

1. El paciente acepta la versión vigente del aviso. La API normaliza el documento y el celular. Solo el número se envía a Twilio como dato del paciente.
2. La API permite un envío por minuto y hasta tres por número en una ventana de diez minutos. Admite cinco intentos por solicitud. Por IP y por instancia admite cinco pedidos de envío y quince intentos de registro cada diez minutos. En instalaciones con proxy, verificá qué dirección recibe la API.
3. El servidor vincula la solicitud al documento y al celular. El reenvío reemplaza el identificador anterior. Twilio puede mantener los mismos dígitos durante su [plazo de validez](https://www.twilio.com/docs/verify/api/rate-limits-and-timeouts).
4. La cuenta se crea tras la [aprobación del código](https://www.twilio.com/docs/verify/api/verification-check). Un código aprobado no puede usarse para dos altas. Si el alta falla después de la aprobación, hace falta pedir otro código.
5. Para consultar los antecedentes sigue siendo necesaria la vinculación presencial con documento y el código generado en Historia clínica.

La migración `RegistrationSms` se aplica al iniciar la API. La tabla temporal guarda referencias seudonimizadas y contadores. El proceso diario elimina los registros vencidos. El registro requiere una versión actualizada de la web o la app.

Para regenerar el módulo de acceso desde `frontend`, ejecutá `npm run sdk:generate -- --module=auth`. El contrato OpenAPI del repositorio todavía no cubre todos los demás módulos del SDK.
