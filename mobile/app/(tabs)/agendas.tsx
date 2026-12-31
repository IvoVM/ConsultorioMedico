import { useEffect, useState } from 'react';
import { Text } from 'react-native';
import { api, type AppointmentType, type Location, type Professional, type Room, type ScheduleBlock } from '../../src/api';
import { colors, type } from '../../src/theme';
import { Button, Card, Choice, ErrorText, Field, Screen } from '../../src/ui';

const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const dayLabel: Record<string, string> = { Monday: 'Lunes', Tuesday: 'Martes', Wednesday: 'Miércoles', Thursday: 'Jueves', Friday: 'Viernes', Saturday: 'Sábado', Sunday: 'Domingo' };

export default function Agendas() {
  const [professionals, setProfessionals] = useState<Professional[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [types, setTypes] = useState<AppointmentType[]>([]);
  const [professionalId, setProfessionalId] = useState('');
  const [blocks, setBlocks] = useState<ScheduleBlock[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [locationId, setLocationId] = useState('');
  const [roomId, setRoomId] = useState('');
  const [typeId, setTypeId] = useState('');
  const [loaded, setLoaded] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [day, setDay] = useState('Monday');
  const [start, setStart] = useState('09:00:00');
  const [end, setEnd] = useState('13:00:00');
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([api.professionals(), api.locations(), api.types(), api.rooms()])
      .then(([people, places, kinds, offices]) => {
        setRooms(offices);
        setLocationId(places.find(p => p.isActive)?.id ?? '');
        setProfessionals(people);
        setLocations(places);
        setTypes(kinds);
        if (people[0]) setProfessionalId(people[0].id);
      })
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : 'No se pudieron leer las agendas.'));
  }, []);

  useEffect(() => {
    if (!professionalId) return;
    let active = true;
    setLoaded('');
    setBlocks([]);
    setError('');
    setSaved(false);
    setTypeId('');
    api.schedule(professionalId).then(list => {
      if (active) { setBlocks(list); setLoaded(professionalId); }
    }).catch(e => { if (active) setError(e.message); });
    return () => { active = false; };
  }, [professionalId]);

  const specialty = professionals.find(p => p.id === professionalId)?.specialtyId;
  const allowed = types.filter(t => !t.specialtyId || t.specialtyId === specialty);
  const ready = !!professionalId && loaded === professionalId && !saving;

  async function save() {
    if (!ready) return;
    setSaving(true);
    setError('');
    try {
      setBlocks(await api.saveSchedule(professionalId, blocks));
      setSaved(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar.');
    } finally { setSaving(false); }
  }

  function add() {
    if (!ready || !locationId || !typeId) return;
    setSaved(false);
    setBlocks((current) => [
      ...current,
      { id: '00000000-0000-0000-0000-000000000000', day, startTime: start, endTime: end, locationId, roomId: roomId || null, appointmentTypeId: typeId },
    ]);
  }

  return (
    <Screen title="Agendas" subtitle="Los bloques se guardan para el profesional elegido.">
      <ErrorText text={error} />
      {professionals.map((item) => (
        <Choice key={item.id} label={`${item.firstName} ${item.lastName}`} selected={item.id === professionalId} onPress={() => !saving && setProfessionalId(item.id)} />
      ))}
      {blocks.map((item, index) => (
        <Card key={`${item.day}-${item.startTime}-${index}`}>
          <Text style={{ fontFamily: type.sans, color: colors.ink }}>{dayLabel[item.day] ?? item.day} {item.startTime.slice(0, 5)}–{item.endTime.slice(0, 5)}</Text>
          <Text style={{ color: colors.ink }}>{[types.find(t => t.id === item.appointmentTypeId)?.name,
            locations.find(l => l.id === item.locationId)?.name, rooms.find(r => r.id === item.roomId)?.name].filter(Boolean).join(' · ')}</Text>
          <Button label="Quitar bloque" tone="ghost" disabled={!ready} onPress={() => { setBlocks(blocks.filter(b => b !== item)); setSaved(false); }} />
        </Card>
      ))}
      <Text style={{ color: colors.deep, fontFamily: type.sansBold }}>Sede</Text>
      {locations.filter(l => l.isActive).map(l => <Choice key={l.id} label={l.name} selected={l.id === locationId}
        onPress={() => { setLocationId(l.id); setRoomId(''); }} />)}
      <Text style={{ color: colors.deep, fontFamily: type.sansBold }}>Consultorio</Text>
      <Choice label="Sin asignar" selected={!roomId} onPress={() => setRoomId('')} />
      {rooms.filter(r => r.isActive && r.locationId === locationId).map(r =>
        <Choice key={r.id} label={r.name} selected={r.id === roomId} onPress={() => setRoomId(r.id)} />)}
      <Text style={{ color: colors.deep, fontFamily: type.sansBold }}>Tipo de turno</Text>
      {allowed.map(t => <Choice key={t.id} label={t.name} selected={t.id === typeId} onPress={() => setTypeId(t.id)} />)}
      <Text style={{ color: colors.deep, fontFamily: type.sansBold }}>Día</Text>
      <ViewDays day={day} setDay={setDay} />
      <Field label="Desde" value={start} onChangeText={setStart} />
      <Field label="Hasta" value={end} onChangeText={setEnd} />
      <Button label="Sumar bloque" tone="ghost" disabled={!ready || !typeId || !locationId} onPress={add} />
      <Button label="Guardar agenda" disabled={!ready} onPress={save} />
      {saved && <Text style={{ color: colors.deep }}>Agenda guardada.</Text>}
      <ErrorText text={error} />
    </Screen>
  );
}

function ViewDays({ day, setDay }: { day: string; setDay: (value: string) => void }) {
  return (
    <>
      {days.map((item) => (
        <Choice key={item} label={dayLabel[item]} selected={item === day} onPress={() => setDay(item)} />
      ))}
    </>
  );
}
