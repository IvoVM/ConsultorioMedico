# Consultorio móvil

Desde `mobile`, ejecutá `npm ci` y después `npm start`. Usá Expo Go compatible con el SDK 57 o un build nativo que incluya las dependencias actuales. Ejecutá `npx tsc --noEmit` para comprobar los tipos y `npx expo export --platform all` para generar los bundles.

## Conexión a la clínica

Configurá las variables públicas al iniciar Expo o al generar el build. No incluyas credenciales en estas variables.

- `EXPO_PUBLIC_API_URL` indica el origen de la API sin `/api` ni barra final. El valor local predeterminado es `http://localhost:5080`. Para probar en Android por USB con la API en ese puerto, ejecutá `adb reverse tcp:5080 tcp:5080`. Para una instalación real usá la URL HTTPS de la clínica.
- `EXPO_PUBLIC_CLINIC_TIME_ZONE` debe coincidir con `TimeZone` de la API. Si no se configura, se usa `America/Argentina/Buenos_Aires`. La agenda muestra las fechas y horas de la clínica incluso cuando el celular está en otra zona horaria.

Cuando la clínica requiere configuración inicial, solo el administrador puede ingresar para completar los datos. El resto de los usuarios puede reintentar después de la habilitación. Consultá también la [guía de registro y canales](../docs/registro-pacientes.md).

## Comprobación manual con datos ficticios

1. Habilitá una clínica de prueba desde Android. Revisá el nombre y el responsable en el aviso público.
2. Con una cuenta de paciente vinculada, abrí **Más → Privacidad**. Consultá las aceptaciones, descargá el JSON y revisá el PDF y los accesos desde Historia clínica. Guardá los archivos en una carpeta privada.
3. Pedí un turno y abrí **Más → Solicitudes de turnos** con una cuenta de recepción. Reprogramá, aprobá y comprobá la sede y la hora desde Mostrador. Revisá los cambios desde la cuenta del paciente.
4. Con una cuenta profesional, comprobá la agenda, los borradores, los signos vitales y la vista previa de la firma. Usá únicamente datos de demostración.
