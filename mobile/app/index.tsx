import { AuthLabel } from '../src/status';
import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { logout } from '../src/api';
import { ClinicForm, useClinic } from '../src/clinic';
import { TenantRole } from '../src/role';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSession } from '../src/session';
import { colors, type } from '../src/theme';
import { Button } from '../src/ui';


export default function Welcome() {
  const router = useRouter();
  const { current, ready } = useSession();
  const { clinic, reload } = useClinic();

  useEffect(() => {
    if (ready && current && !clinic.setupRequired) router.replace('/(tabs)/panel');
  }, [ready, current, router, clinic.setupRequired]);

  if (clinic.setupRequired) {
    return <SafeAreaView style={{ flex: 1, backgroundColor: colors.paper, padding: 16, gap: 12, justifyContent: 'center' }}>
      {current?.role === TenantRole.TenantAdmin ? <ClinicForm /> : <>
        <Text style={styles.name}>{clinic.name}</Text>
        <Text style={styles.lead}>El consultorio todavía no está habilitado. Administración debe completar la configuración inicial.</Text>
        <Button label="Reintentar" onPress={reload} />
        {!current && <Button label="Ingresar como administrador" tone="ghost" onPress={() => router.push('/ingreso')} />}
      </>}
      {current && <Button label="Salir" tone="ghost" onPress={logout} />}
    </SafeAreaView>;
  }

  return (
    <View style={styles.page}>
      <Animated.View entering={FadeIn.duration(500)} style={styles.mark} />
      <Text style={styles.name}>{clinic.name}</Text>
      <Text style={styles.lead}>Reservá un turno, mirá tu historia y seguí la atención del día.</Text>
      <Button label={AuthLabel.Guest} onPress={() => router.push('/reservar')} />
      <Button label={AuthLabel.SignIn} tone="ghost" onPress={() => router.push('/ingreso')} />
      <Button label={AuthLabel.CreatePatient} tone="ghost" onPress={() => router.push('/registro')} />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.paper, justifyContent: 'flex-end', padding: 24, gap: 12, paddingBottom: 48 },
  mark: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.clinic, marginBottom: 8 },
  name: { fontFamily: type.serif, fontSize: 40, lineHeight: 44, color: colors.deep },
  lead: { fontFamily: type.sans, fontSize: 17, lineHeight: 24, color: colors.ink, marginBottom: 12 },
});
