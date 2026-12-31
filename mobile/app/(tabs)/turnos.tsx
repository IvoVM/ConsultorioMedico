import { Changes } from '../../src/agenda';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Text } from 'react-native';
import { api, fechaCorta, hora, statusLabel, type Appointment, type BookingRequest } from '../../src/api';
import { AppointmentStatus, BookingRequestStatus } from '../../src/status';
import { colors, type } from '../../src/theme';
import { Button, Card, Choice, Empty, ErrorText, Screen } from '../../src/ui';

const requestLabel: Record<string, string> = {
  [BookingRequestStatus.Pending]: 'Pendiente de confirmación',
  [BookingRequestStatus.Approved]: 'Confirmada',
  [BookingRequestStatus.Rejected]: 'Denegada',
  [BookingRequestStatus.Rescheduled]: 'Reprogramada',
};

export default function Turnos() {
  const [items, setItems] = useState<Appointment[]>([]);
  const [requests, setRequests] = useState<BookingRequest[]>([]);
  const [error, setError] = useState('');
  const [reason, setReason] = useState<BookingRequest | null>(null);
  const router = useRouter();

  const [cancelled, setCancelled] = useState(false);
  const [confirm, setConfirm] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  useFocusEffect(useCallback(() => {
    let active = true;
    setLoading(true);
    setItems([]);
    setRequests([]);
    setError('');
    setReason(null);
    setConfirm('');
    Promise.all([api.mine(), api.myRequests()]).then(([list, pending]) => {
      if (!active) return;
      setItems(list.sort((a, b) => b.start.localeCompare(a.start)));
      setRequests(pending);
    }).catch(e => { if (active) setError(e.message); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [refresh]));
  const visible = items.filter(i => (i.status === AppointmentStatus.Cancelled) === cancelled);

  async function cancel(id: string) {
    setError('');
    try {
      setBusy(true);
      await api.cancel(id);
      setRefresh(n => n + 1);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'No se pudo cancelar.');
    } finally { setBusy(false); }
  }

  return (
    <Screen title="Mis turnos" subtitle="Acá podés seguir tus solicitudes y revisar los cambios de tus turnos.">
      <ErrorText text={error} />
      <Choice label={cancelled ? 'Volver a mis turnos' : 'Ver cancelados'} selected={cancelled} onPress={() => { setCancelled(!cancelled); setConfirm(''); setReason(null); }} />
      {loading && <Empty text="Actualizando turnos…" />}
      {!cancelled && requests.map((item) => (
        <Card key={item.id}>
          <Text style={{ fontFamily: type.sansBold, color: colors.deep }}>{fechaCorta(item.start)} {hora(item.start)}</Text>
          {item.status === BookingRequestStatus.Rescheduled && item.previousStart ? (
            <Text style={{ fontFamily: type.sans, color: colors.ink }}>Antes: {fechaCorta(item.previousStart)} {hora(item.previousStart)}</Text>
          ) : null}
          <Text style={{ fontFamily: type.sans, color: colors.ink }}>{item.professional} · {item.specialty}</Text>
          <Text style={{ fontFamily: type.sans, color: colors.ink }}>{requestLabel[item.status] ?? item.status}</Text>
          {item.status === BookingRequestStatus.Rejected ? (
            <Button label="Ver motivo" tone="ghost" onPress={() => setReason(item)} />
          ) : null}
        </Card>
      ))}
      {reason ? (
        <Card>
          <Text style={{ fontFamily: type.sansBold, color: colors.deep }}>No se confirmó el turno</Text>
          <Text style={{ fontFamily: type.sans, color: colors.ink }}>{reason.rejectionReason || 'La secretaría no dejó un motivo.'}</Text>
          <Text style={{ fontFamily: type.sans, color: colors.ink }}>Podés pedir otro turno.</Text>
          <Button label="Pedir otro turno" onPress={() => router.push('/(tabs)/reservar')} />
          <Button label="Cerrar" tone="ghost" onPress={() => setReason(null)} />
        </Card>
      ) : null}
      {!loading && !error && visible.length === 0 && (cancelled || requests.length === 0) ? <Empty text="No hay turnos para mostrar." /> : null}
      {visible.map((item) => (
        <Card key={item.id}>
          <Text style={{ fontFamily: type.sansBold, color: colors.deep }}>{fechaCorta(item.start)} {hora(item.start)}</Text>
          <Text style={{ fontFamily: type.sans, color: colors.ink }}>{item.professional} · {item.appointmentType}</Text>
          <Text style={{ fontFamily: type.sans, color: colors.ink }}>{statusLabel[item.status] ?? item.status}</Text>
          <Empty text={[item.location, item.room].filter(Boolean).join(' · ')} />
          <Changes id={item.id} />
          {(item.status === AppointmentStatus.Booked || item.status === AppointmentStatus.Rescheduled) && (
            Date.parse(item.start) - Date.now() >= 86400000 ? confirm === item.id ? <>
              <Button label="Confirmar cancelación" tone="pulse" disabled={busy} onPress={() => cancel(item.id)} />
              <Button label="Volver" disabled={busy} tone="ghost" onPress={() => setConfirm('')} />
            </> : <Button label="Cancelar turno" tone="ghost" onPress={() => setConfirm(item.id)} />
              : <Empty text="Para cancelar con menos de 24 horas de anticipación, contactá a recepción." />
          )}
        </Card>
      ))}
    </Screen>
  );
}
