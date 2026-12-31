import { DayPicker } from '../../src/agenda';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Text } from 'react-native';
import { api, hora, fechaCorta, todayIso, type Appointment, type Encounter, type Diagnosis } from '../../src/api';
import { AppointmentStatus } from '../../src/status';
import { colors, type } from '../../src/theme';
import { Button, Card, Choice, Empty, ErrorText, Field, Screen } from '../../src/ui';

const closedStatuses: string[] = [AppointmentStatus.Cancelled, AppointmentStatus.NoShow, AppointmentStatus.Completed];

// The visit is a draft until it is signed with the professional's password; then it is a folio of the
// patient's record and can only be corrected. Prescriptions are not issued from the system for now.
export default function Medico() {
  const [items, setItems] = useState<Appointment[]>([]);
  type Visit = Pick<Appointment, 'id' | 'patient' | 'patientId'>;
  const [picked, setPicked] = useState<Visit | null>(null);
  const [drafts, setDrafts] = useState<Encounter[]>([]);
  const [pulse, setPulse] = useState('');
  const [temperature, setTemperature] = useState('');
  const [weight, setWeight] = useState('');
  const [encounterId, setEncounterId] = useState('');
  const [note, setNote] = useState('');
  const [through, setThrough] = useState('');
  const [plan, setPlan] = useState('');
  const [pressure, setPressure] = useState('');
  const [search, setSearch] = useState('');
  const [matches, setMatches] = useState<Diagnosis[]>([]);
  const [chosen, setChosen] = useState<Diagnosis[]>([]);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [date, setDate] = useState(todayIso());
  const [refresh, setRefresh] = useState(0);
  useFocusEffect(useCallback(() => {
    let active = true;
    setItems([]);
    setDrafts([]);
    Promise.all([api.day(date), api.pendingEncounters()])
      .then(([day, pending]) => {
        if (!active) return;
        setItems(day.filter(item => !closedStatuses.includes(item.status)));
        setDrafts(pending.filter(d => !day.some(item => item.id === d.appointmentId)));
      })
      .catch(e => { if (active) setError(e.message); });
    return () => { active = false; setPassword(''); };
  }, [refresh, date]));

  async function perform(task: () => Promise<unknown>) {
    if (busy) return;
    setBusy(true);
    try { await task(); }
    finally { setBusy(false); }
  }

  async function open(item: Visit) {
    setPicked(null);
    setError('');
    setNotice('');
    setPassword('');
    try {
      if (!(await api.historyStatus(item.patientId)).opened) {
        setNotice('Primero verificá la identidad y creá la historia del paciente en Historia clínica.');
        return;
      }
      const draft = await api.encounterFor(item.id);
      setPicked(item);
      setThrough(draft?.treatmentThrough ?? '');
      setEncounterId(draft?.id ?? '');
      setNote(draft?.note ?? '');
      setPlan(draft?.plan ?? '');
      setPressure(draft?.bloodPressure ?? '');
      setPulse(draft?.heartRate?.toString() ?? '');
      setTemperature(draft?.temperature?.toString() ?? '');
      setWeight(draft?.weightKg?.toString() ?? '');
      setMatches([]);
      setSearch('');
      setChosen(draft?.diagnoses ?? []);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'No se pudo abrir la consulta.');
    }
  }

  async function find(text: string) {
    setSearch(text);
    if (text.trim().length < 2) {
      setMatches([]);
      return;
    }
    try {
      const found = await api.diagnoses(text.trim());
      setMatches(found.filter((item) => !chosen.some((c) => c.id === item.id)));
    } catch {
      setMatches([]);
    }
  }

  async function save() {
    if (!picked) return '';
    setError('');
    try {
      function number(value: string) {
        if (!value.trim()) return null;
        const n = Number(value.trim().replace(',', '.'));
        if (!Number.isFinite(n)) throw new Error('Revisá los signos vitales.');
        return n;
      }
      const encounter = await api.saveEncounter({
        appointmentId: picked.id,
        note,
        plan,
        treatmentThrough: through || null,
        bloodPressure: pressure || null,
        heartRate: number(pulse),
        temperature: number(temperature),
        weightKg: number(weight),
        diagnosisIds: chosen.map((item) => item.id),
      });
      setEncounterId(encounter.id);
      setNotice('Borrador guardado. Falta firmarlo.');
      return encounter.id;
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'No se pudo guardar la consulta.');
      return '';
    }
  }

  async function sign() {
    if (!password) {
      setError('Ingresá tu contraseña para firmar.');
      return;
    }
    if (through && (!/^\d{4}-\d{2}-\d{2}$/.test(through) || !plan.trim())) {
      setError('Describí el tratamiento e ingresá la fecha de fin en formato AAAA-MM-DD.');
      return;
    }
    const id = await save();
    if (!id) return;
    try {
      const entry = await api.signEncounter(id, password);
      setPicked(null);
      setEncounterId('');
      setPassword('');
      setNotice(`Consulta firmada como folio ${entry.folio}.`);
      setRefresh(n => n + 1);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'No se pudo firmar.');
    }
  }

  return (
    <Screen title="Atención" subtitle="Elegí el turno, escribí la consulta y firmala.">
      <ErrorText text={error} />
      {notice ? <Text style={{ fontFamily: type.sans, color: colors.ink }}>{notice}</Text> : null}
      {!picked && <DayPicker date={date} change={setDate} />}
      {!picked && items.length === 0 && <Empty text="No tenés turnos pendientes para ese día." />}
      {!picked && drafts.map(d => <Button key={d.id} tone="ghost" label={`Borrador · ${fechaCorta(d.appointmentStart)} · ${d.patient}`}
        disabled={busy} onPress={() => perform(() => open({ id: d.appointmentId, patient: d.patient, patientId: d.patientId }))} />)}
      {!picked && items.map((item) => (
          <Card key={item.id} onPress={() => perform(() => open(item))}>
            <Text style={{ fontFamily: type.sansBold, color: colors.deep }}>{hora(item.start)} {item.patient}</Text>
            <Text style={{ fontFamily: type.sans, color: colors.ink }}>{item.appointmentType}</Text>
          </Card>
        ))}
      {picked ? (
        <>
          <Text style={{ fontFamily: type.serif, fontSize: 24, color: colors.deep }}>{picked.patient}</Text>
          <Field label="Evolución" multiline value={note} onChangeText={setNote} />
          <Field label="Indicaciones y tratamiento" multiline value={plan} onChangeText={setPlan} />
          <Field label="Seguimiento activo hasta (opcional)" placeholder="AAAA-MM-DD" maxLength={10} value={through} onChangeText={setThrough} />
          <Text style={{ fontFamily: type.sans, color: colors.ink }}>Al firmar, se agrega esta fecha a las indicaciones y se habilita el seguimiento hasta ese día.</Text>
          <Field label="Tensión arterial" value={pressure} onChangeText={setPressure} />
          <Field label="Frecuencia cardíaca (lpm)" keyboardType="number-pad" value={pulse} onChangeText={setPulse} />
          <Field label="Temperatura (°C)" keyboardType="decimal-pad" value={temperature} onChangeText={setTemperature} />
          <Field label="Peso (kg)" keyboardType="decimal-pad" value={weight} onChangeText={setWeight} />
          <Field label="Diagnóstico (CIE-10)" placeholder="Código o nombre" value={search} onChangeText={(text) => void find(text)} />
          {matches.map((item) => (
            <Choice
              key={item.id}
              label={`${item.code} ${item.name}`}
              selected={false}
              onPress={() => {
                setChosen((list) => [...list, item]);
                setMatches((list) => list.filter((m) => m.id !== item.id));
              }}
            />
          ))}
          {chosen.map((item) => (
            <Choice key={item.id} label={`${item.code} ${item.name}`} selected onPress={() => setChosen((list) => list.filter((c) => c.id !== item.id))} />
          ))}
          <Button label="Guardar borrador" disabled={busy} tone="ghost" onPress={() => perform(save)} />
          <Field label="Tu contraseña para firmar" secureTextEntry value={password} onChangeText={setPassword} />
          <Text style={{ fontFamily: type.sans, color: colors.ink }}>La firma incorpora esta consulta a la historia clínica. Cualquier corrección requiere un nuevo folio firmado.</Text>
          <Button label="Firmar y cerrar" disabled={busy} onPress={() => perform(sign)} />
          <Button label="Guardar borrador y volver" tone="ghost" disabled={busy} onPress={() => perform(async () => {
            if (await save()) { setPassword(''); setPicked(null); setRefresh(n => n + 1); }
          })} />
          <Button disabled={busy} label="Salir sin guardar cambios" tone="ghost" onPress={() => { setPassword(''); setPicked(null); setNotice(''); }} />
        </>
      ) : null}
    </Screen>
  );
}
