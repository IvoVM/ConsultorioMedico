import { useClinic } from '../../src/clinic';
import { TenantRole } from '../../src/role';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs, Redirect } from 'expo-router';
import { useSession } from '../../src/session';
import { colors, type } from '../../src/theme';

export default function TabsLayout() {
  const { current, ready } = useSession();
  const { clinic } = useClinic();
  if (!ready) return null;
  if (!current) return <Redirect href="/" />;
  const patient = current.role === TenantRole.Patient;
  const admin = current.role === TenantRole.TenantAdmin;
  const doctor = current.role === TenantRole.Doctor;
  const desk = admin || current.role === TenantRole.Secretary;

  return (
    <Tabs
      screenOptions={({ route }) => ({
        headerTitle: clinic.name,
        headerStyle: { backgroundColor: colors.paper },
        headerTintColor: colors.deep,
        headerTitleStyle: { fontFamily: type.sansBold },
        headerShadowVisible: false,
        tabBarActiveTintColor: colors.clinic,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: { backgroundColor: colors.paper, borderTopColor: colors.rule },
        tabBarIcon: ({ color, size }) => (
          <Ionicons color={color} size={size} name={
            route.name === 'panel' ? 'today-outline' : route.name === 'reservar' ? 'calendar-outline'
              : route.name === 'medico' ? 'medkit-outline' : 'menu-outline'
          } />
        ),
        tabBarLabelStyle: { fontFamily: type.sansBold, fontSize: 12 },
        sceneStyle: { backgroundColor: colors.paper },
      })}
    >
      <Tabs.Screen name="panel" options={{ title: 'Hoy' }} />
      <Tabs.Protected guard={patient || desk}>
        <Tabs.Screen name="reservar" options={{ title: desk ? 'Dar turno' : 'Reservar' }} />
      </Tabs.Protected>
      <Tabs.Protected guard={doctor}>
        <Tabs.Screen name="firma" options={{ href: null, title: 'Firma y sello' }} />
        <Tabs.Screen name="medico" options={{ title: 'Atención' }} />
      </Tabs.Protected>
      <Tabs.Screen name="mas" options={{ title: 'Más' }} />
      <Tabs.Screen name="perfil" options={{ href: null, title: 'Mi perfil' }} />
      <Tabs.Protected guard={patient}>
        <Tabs.Screen name="turnos" options={{ href: null, title: 'Mis turnos' }} />
        <Tabs.Screen name="privacidad" options={{ href: null, title: 'Privacidad' }} />
      </Tabs.Protected>
      <Tabs.Protected guard={patient || doctor}>
        <Tabs.Screen name="historia" options={{ href: null, title: 'Historia' }} />
      </Tabs.Protected>
      <Tabs.Protected guard={desk}>
        <Tabs.Screen name="secretaria" options={{ href: null, title: 'Mostrador' }} />
        <Tabs.Screen name="solicitudes" options={{ href: null, title: 'Solicitudes' }} />
        <Tabs.Screen name="pacientes" options={{ href: null, title: 'Pacientes' }} />
      </Tabs.Protected>
      <Tabs.Protected guard={clinic.billingEnabled && (patient || desk)}>
        <Tabs.Screen name="comprobantes" options={{ href: null, title: 'Comprobantes' }} />
      </Tabs.Protected>
      <Tabs.Protected guard={admin}>
        <Tabs.Screen name="configuracion" options={{ href: null, title: 'Configuración' }} />
        <Tabs.Screen name="organizacion" options={{ href: null, title: 'Organización' }} />
        <Tabs.Screen name="empleados" options={{ href: null, title: 'Empleados' }} />
        <Tabs.Screen name="agendas" options={{ href: null, title: 'Agendas' }} />
        <Tabs.Screen name="aranceles" options={{ href: null, title: 'Aranceles' }} />
        <Tabs.Screen name="gestion-privacidad" options={{ href: null, title: 'Gestión de privacidad' }} />
        <Tabs.Screen name="auditoria" options={{ href: null, title: 'Auditoría' }} />
      </Tabs.Protected>
    </Tabs>
  );
}
