import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Text } from 'react-native';
import { api, fechaCorta, hora, type BookingRequest } from '../../src/api';
import { MoveSlot } from '../../src/agenda';
import { colors, type } from '../../src/theme';
import { Button, Card, Empty, ErrorText, Field, Screen } from '../../src/ui';

export default function Solicitudes() {
  const [items, setItems] = useState<BookingRequest[]>();
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  useFocusEffect(useCallback(() => {
    let active = true;
    setItems(undefined);
    setError('');
    api.pendingRequests().then(list => { if (active) setItems(list); })
      .catch(e => { if (active) setError(e.message); });
    return () => { active = false; };
  }, [retry]));

  return <Screen title="Solicitudes" subtitle="Revisá las reservas pendientes de confirmación.">
    <ErrorText text={error} />
    {!!error && <Button label="Reintentar" onPress={() => setRetry(retry + 1)} />}
    {!items && !error && <Empty text="Cargando solicitudes…" />}
    {items?.length === 0 && <Empty text="No quedan solicitudes pendientes." />}
    {items?.map(item => <RequestCard key={item.id} item={item} reload={() => setRetry(n => n + 1)} />)}
  </Screen>;
}

function RequestCard({ item, reload }: { item: BookingRequest; reload: () => void }) {
  const [action, setAction] = useState<'reject' | 'move' | 'approve'>();
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function run(task: () => Promise<unknown>) {
    if (busy) return;
    setBusy(true);
    setError('');
    try { await task(); reload(); }
    catch (e) { setError(e instanceof Error ? e.message : 'No se pudo actualizar la solicitud.'); }
    finally { setBusy(false); }
  }
  return <Card>
    <Text style={{ fontFamily: type.sansBold, color: colors.deep, fontSize: 18 }}>{item.name} · {fechaCorta(item.start)} {hora(item.start)}</Text>
    <Empty text={`DNI ${item.documentNumber} · ${item.phone}`} />
    <Empty text={`${item.specialty} · ${item.professional}\n${item.appointmentType} · ${item.location}`} />
    <Empty text={item.insurer ? `${item.insurer} · ${item.memberNumber ?? ''}` : 'Particular'} />
    {!action && <>
      <Button label="Aprobar" onPress={() => setAction('approve')} />
      <Button label="Reprogramar" tone="ghost" onPress={() => setAction('move')} />
      <Button label="Rechazar" tone="ghost" onPress={() => setAction('reject')} />
    </>}
    {action === 'approve' && <Button label="Confirmar turno" disabled={busy} onPress={() => run(() => api.approve(item.id))} />}
    {action === 'move' && <MoveSlot busy={busy} slotsFor={date => api.requestSlots(item.id, date)}
      confirm={start => run(() => api.moveRequest(item.id, start))} />}
    {action === 'reject' && <>
      <Field label="Motivo que verá el paciente" value={reason} onChangeText={setReason} multiline />
      <Button label="Confirmar rechazo" tone="pulse" disabled={busy || !reason.trim()} onPress={() => run(() => api.reject(item.id, reason.trim()))} />
    </>}
    <ErrorText text={error} />
    {action && <Button label="Volver" tone="ghost" disabled={busy} onPress={() => { setError(''); setAction(undefined); }} />}
  </Card>;
}
