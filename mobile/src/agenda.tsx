import { useState } from 'react';
import { Text, View } from 'react-native';
import { api, clinicZone, fechaCorta, hora, statusLabel, todayIso, type AppointmentChange, type Slot } from './api';
import { colors, type } from './theme';
import { Button, Choice, Empty, ErrorText, Field } from './ui';

export function shiftDay(date: string, offset: number) {
  const next = new Date(date + 'T12:00:00Z');
  next.setUTCDate(next.getUTCDate() + offset);
  return next.toISOString().slice(0, 10);
}

export function DayPicker({ date, change }: { date: string; change: (value: string) => void }) {
  return <View style={{ gap: 8 }}>
    <Text style={{ color: colors.deep, fontFamily: type.sansBold, fontSize: 18 }}>
      {new Date(date + 'T12:00:00').toLocaleDateString('es-AR', { dateStyle: 'full' })}
    </Text>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
      <Choice label="Anterior" selected={false} onPress={() => change(shiftDay(date, -1))} />
      <Choice label="Hoy" selected={date === todayIso()} onPress={() => change(todayIso())} />
      <Choice label="Siguiente" selected={false} onPress={() => change(shiftDay(date, 1))} />
    </View>
  </View>;
}

export function Changes({ id }: { id: string }) {
  const [items, setItems] = useState<AppointmentChange[]>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function toggle() {
    if (items) return setItems(undefined);
    setBusy(true);
    setError('');
    try { setItems(await api.changes(id)); }
    catch (e) { setError(e instanceof Error ? e.message : 'No se pudieron cargar los cambios.'); }
    finally { setBusy(false); }
  }
  return <>
    <Button label={items ? 'Ocultar cambios' : 'Ver cambios'} onPress={toggle} tone="ghost" disabled={busy} />
    <ErrorText text={error} />
    {items?.length === 0 && <Empty text="Sin cambios registrados." />}
    {items?.map(c => <Text key={c.id} style={{ color: colors.ink, paddingVertical: 6 }}>
      {new Date(c.at).toLocaleString('es-AR', { timeZone: clinicZone, hour12: false })} · {statusLabel[c.status]}{c.by ? ' · ' + c.by : ''}
      {'\n'}{c.professional} · {fechaCorta(c.start)} {hora(c.start)}
    </Text>)}
  </>;
}

export function MoveSlot({ slotsFor, confirm, busy }: {
  slotsFor: (date: string) => Promise<Slot[]>; confirm: (start: string) => void; busy: boolean;
}) {
  const [date, setDate] = useState(todayIso());
  const [slots, setSlots] = useState<Slot[]>();
  const [start, setStart] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  async function search() {
    setError('');
    setLoading(true);
    setStart('');
    setSlots(undefined);
    try { setSlots(await slotsFor(date)); }
    catch (e) { setError(e instanceof Error ? e.message : 'No se pudieron leer los horarios.'); }
    finally { setLoading(false); }
  }
  return <>
    <Field label="Nueva fecha (AAAA-MM-DD)" value={date} editable={!loading && !busy}
      onChangeText={value => { setDate(value); setSlots(undefined); setStart(''); }} />
    <Button label="Buscar horarios" tone="ghost" onPress={search} disabled={loading || busy || !/^\d{4}-\d\d-\d\d$/.test(date)} />
    <ErrorText text={error} />
    {slots?.length === 0 && <Empty text="No hay horarios disponibles para ese día." />}
    <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
      {slots?.map(s => <Choice key={s.start} label={hora(s.start)} selected={start === s.start} onPress={() => setStart(s.start)} />)}
    </View>
    {!!start && <Button label={`Confirmar · ${fechaCorta(start)} ${hora(start)}`} disabled={busy} onPress={() => confirm(start)} />}
  </>;
}
