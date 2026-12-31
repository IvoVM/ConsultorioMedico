import { useFocusEffect, useRouter } from 'expo-router';
import { DayPicker, Changes, MoveSlot } from '../../src/agenda';
import { useCallback, useState } from 'react';
import { Text } from 'react-native';
import { api, hora, statusLabel, todayIso, type Appointment, type WaitlistEntry } from '../../src/api';
import { VerifyAccount } from '../../src/verify-account';
import { AppointmentStatus } from '../../src/status';
import { colors, type } from '../../src/theme';
import { Button, Card, Choice, Field, Empty, ErrorText, Screen } from '../../src/ui';

export default function Secretaria() {
  const [items, setItems] = useState<Appointment[]>([]);
  const [waiting, setWaiting] = useState<WaitlistEntry[]>([]);
  const [error, setError] = useState('');

  const [date, setDate] = useState(todayIso());
  const [search, setSearch] = useState('');
  const [review, setReview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [action, setAction] = useState<{ id: string; kind: 'cancel' | 'absent' | 'move' }>();
  const [refresh, setRefresh] = useState(0);
  const router = useRouter();
  useFocusEffect(useCallback(() => {
    let active = true;
    setLoading(true);
    setError('');
    setAction(undefined);
    setItems([]);
    setWaiting([]);
    Promise.all([api.day(date), api.waitlist()])
      .then(([day, list]) => {
        if (active) { setItems(day); setWaiting(list); }
      })
      .catch(e => { if (active) setError(e.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [date, refresh]));

  const today = date === todayIso();
  const reserved = (item: Appointment) => item.status === AppointmentStatus.Booked || item.status === AppointmentStatus.Rescheduled;
  const elapsed = (item: Appointment) => reserved(item) && Date.parse(item.start) <= Date.now();
  const visible = items.filter(item => (!review || elapsed(item)) &&
    [item.patient, item.professional, item.location, item.specialty].join(' ').toLowerCase().includes(search.trim().toLowerCase()));

  async function run(task: () => Promise<unknown>) {
    setError('');
    if (busy) return;
    setBusy(true);
    try {
      await task();
      setRefresh(n => n + 1);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'No se pudo actualizar.');
    } finally { setBusy(false); }
  }

  return (
    <Screen title="Mostrador">
      <Button label="Solicitudes de turnos" onPress={() => router.push('/(tabs)/solicitudes')} />
      <DayPicker date={date} change={setDate} />
      <Field label="Paciente, profesional, especialidad o sede" value={search} onChangeText={setSearch} />
      <Choice label={review ? 'Mostrar todos' : 'Revisar turnos sin ingreso'} selected={review} onPress={() => setReview(!review)} />
      <Button label="Actualizar agenda" tone="ghost" onPress={() => setRefresh(n => n + 1)} />
      <ErrorText text={error} />
      {loading && <Empty text="Cargando agenda…" />}
      {!loading && !error && visible.length === 0 && <Empty text="No hay turnos para esta selección." />}
      {visible.map((item) => (
        <Card key={item.id}>
          <Text style={{ fontFamily: type.sansBold, color: colors.deep }}>{hora(item.start)} {item.patient}</Text>
          <Text style={{ fontFamily: type.sans, color: colors.ink }}>{item.professional} · {statusLabel[item.status] ?? item.status}</Text>
          <Empty text={[item.appointmentType, item.location, item.room, item.isOverbook && 'Sobreturno'].filter(Boolean).join(' · ')} />
          {action?.id === item.id ? <>
            {action.kind === 'move' ? <MoveSlot busy={busy} slotsFor={async day => {
              const slots = await api.availability(item.locationId, '00000000-0000-0000-0000-000000000000', day, item.professionalId);
              return slots.filter(s => s.appointmentTypeId === item.appointmentTypeId);
            }} confirm={start => run(() => api.reschedule(item.id, start))} /> :
              <Button label={action.kind === 'cancel' ? 'Confirmar cancelación' : 'Confirmar ausencia'} tone="pulse" disabled={busy}
                onPress={() => run(() => action.kind === 'cancel' ? api.cancel(item.id) : api.noShow(item.id))} />}
            <Button label="Volver" tone="ghost" disabled={busy} onPress={() => setAction(undefined)} />
          </> : <>
            {item.status !== AppointmentStatus.Cancelled && item.status !== AppointmentStatus.NoShow && <>
              {item.insurer && <>
                <Empty text={`${item.insurer} · ${item.memberNumber ?? ''} · ${item.coverageAccepted == null ? 'Sin revisar' : item.coverageAccepted ? 'Aceptada' : 'Rechazada'}`} />
                {item.coverageAccepted !== true && <Button label="Aceptar cobertura" tone="ghost" disabled={busy} onPress={() => run(() => api.coverage(item.id, true))} />}
                {item.coverageAccepted !== false && <Button label="Rechazar cobertura" tone="ghost" disabled={busy} onPress={() => run(() => api.coverage(item.id, false))} />}
              </>}
              {today && <VerifyAccount appointmentId={item.id} />}
            </>}
            {today && (reserved(item) || item.status === AppointmentStatus.NoShow) && <Button label="Admitir" disabled={busy} onPress={() => run(() => api.checkIn(item.id))} />}
            {elapsed(item) && <Button label="Marcar ausente" disabled={busy} tone="ghost" onPress={() => setAction({id: item.id, kind: 'absent'})} />}
            {reserved(item) && <Button label="Reprogramar" disabled={busy} tone="ghost" onPress={() => setAction({id: item.id, kind: 'move'})} />}
            {(reserved(item) || item.status === AppointmentStatus.CheckedIn) && <Button label="Cancelar turno" disabled={busy} tone="ghost" onPress={() => setAction({id: item.id, kind: 'cancel'})} />}
            <Changes id={item.id} />
          </>}
        </Card>
      ))}
      {!review && waiting.length > 0 && <Text style={{ fontSize: 22, color: colors.deep, fontFamily: type.serif }}>Lista de espera</Text>}
      {!review && waiting.map((item) => (
        <Card key={item.id}>
          <Text style={{ fontFamily: type.sansBold, color: colors.deep }}>{item.patient} · {item.specialty}</Text>
          <Text style={{ fontFamily: type.sans, color: colors.ink }}>{statusLabel[item.status] ?? item.status}{item.notes ? ` · ${item.notes}` : ''}</Text>
        </Card>
      ))}
    </Screen>
  );
}
