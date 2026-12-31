import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Text } from 'react-native';
import { api, diaLargo, fechaCorta, hora, statusLabel, todayIso, type Appointment } from '../../src/api';
import { logout } from '../../src/api';
import { TenantRole } from '../../src/role';
import { AppointmentStatus } from '../../src/status';
import { useSession } from '../../src/session';
import { colors, type } from '../../src/theme';
import { Button, Card, Empty, ErrorText, Screen } from '../../src/ui';

export default function Panel() {
  const { current } = useSession();
  const router = useRouter();
  const [items, setItems] = useState<Appointment[]>([]);
  const [error, setError] = useState('');

  const patient = current?.role === TenantRole.Patient;
  const doctor = current?.role === TenantRole.Doctor;
  const [loading, setLoading] = useState(true);
  useFocusEffect(useCallback(() => {
    let active = true;
    setLoading(true);
    setError('');
    const today = todayIso();
    (patient ? api.mine() : api.day(today))
      .then(list => {
        if (!active) return;
        const upcoming = list.filter(item => item.status !== AppointmentStatus.Cancelled &&
          (!patient || (item.status !== AppointmentStatus.NoShow && todayIso(new Date(item.start)) >= today)));
        setItems(upcoming.sort((a, b) => Date.parse(a.start) - Date.parse(b.start)));
      })
      .catch(e => { if (active) setError(e.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [patient]));

  return (
    <Screen title={current?.name ?? 'Hoy'} subtitle={diaLargo()}>
      <ErrorText text={error} />
      <Button label={patient ? 'Mis turnos' : doctor ? 'Ir a atención' : 'Abrir mostrador'}
        onPress={() => router.navigate(patient ? '/(tabs)/turnos' : doctor ? '/(tabs)/medico' : '/(tabs)/secretaria')} />
      {loading ? <Empty text="Actualizando agenda…" /> : !error && items.length === 0 ? <Empty text="No hay turnos para mostrar." /> : null}
      {!loading && !error && items.map((item) => (
        <Card key={item.id}>
          <Text style={{ fontFamily: type.sansBold, color: colors.deep }}>{hora(item.start)} · {statusLabel[item.status] ?? item.status}</Text>
          <Text style={{ fontFamily: type.sans, color: colors.ink }}>{current?.role === TenantRole.Patient ? item.professional : item.patient}</Text>
          <Empty text={[item.location, item.room, item.isOverbook && 'Sobreturno'].filter(Boolean).join(' · ')} />
          <Text style={{ fontFamily: type.sans, color: colors.ink }}>{item.appointmentType} · {fechaCorta(item.start)}</Text>
        </Card>
      ))}
      <Button
        label="Salir"
        tone="ghost"
        onPress={() => {
          void logout().then(() => router.replace('/'));
        }}
      />
    </Screen>
  );
}
