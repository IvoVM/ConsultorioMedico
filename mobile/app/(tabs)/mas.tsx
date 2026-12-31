import { useRouter } from 'expo-router';
import { logout } from '../../src/api';
import { useClinic } from '../../src/clinic';
import { TenantRole } from '../../src/role';
import { useSession } from '../../src/session';
import { Button, Option, Screen } from '../../src/ui';

export default function Mas() {
  const { current } = useSession();
  const { clinic } = useClinic();
  const router = useRouter();
  const admin = current?.role === TenantRole.TenantAdmin;
  const desk = admin || current?.role === TenantRole.Secretary;
  const doctor = current?.role === TenantRole.Doctor;
  const patient = current?.role === TenantRole.Patient;
  const link = (route: string, title: string, detail?: string) =>
    <Option title={title} detail={detail} onPress={() => router.push(`/(tabs)/${route}`)} />;

  return (
    <Screen title={current?.name ?? 'Más'} subtitle="Herramientas y opciones de tu cuenta">
      {link('perfil', 'Mi perfil', 'Foto y datos de contacto')}
      {patient && link('turnos', 'Mis turnos', 'Solicitudes, próximos turnos y cancelados')}
      {patient && link('privacidad', 'Privacidad', 'Permisos, solicitudes, datos y cierre de cuenta')}
      {doctor && link('medico', 'Atención')}
      {doctor && link('firma', 'Firma y sello')}
      {(patient || doctor) && link('historia', 'Historia clínica')}
      {desk && <>
        {link('secretaria', 'Mostrador', 'Agenda, admisiones y lista de espera')}
        {link('solicitudes', 'Solicitudes de turnos', 'Confirmar, reprogramar o rechazar')}
        {link('pacientes', 'Pacientes')}
      </>}
      {(patient || desk) && clinic.billingEnabled && link('comprobantes', patient ? 'Mis comprobantes' : 'Comprobantes')}
      {admin && <>
        {link('configuracion', 'Datos de la clínica', 'Nombre público y responsable de los datos')}
        {link('organizacion', 'Organización')}
        {link('empleados', 'Empleados')}
        {link('agendas', 'Agendas')}
        {link('aranceles', 'Aranceles')}
        {link('gestion-privacidad', 'Gestión de privacidad', 'Solicitudes, versiones y conservación')}
        {link('auditoria', 'Auditoría')}
      </>}
      <Button label="Cerrar sesión" tone="ghost" onPress={logout} />
    </Screen>
  );
}
