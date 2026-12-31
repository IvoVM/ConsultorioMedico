import { TenantRole } from '../../src/role';
import { useSession } from '../../src/session';
import { useCallback, useState } from 'react';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Switch, Text } from 'react-native';
import { formatPhone } from '../../src/account';
import { api, type MedicalRecord, type PatientCard } from '../../src/api';
import { colors, type } from '../../src/theme';
import { Consent, PhoneHint, PrivacyInfo, staffConsentLabel, usePrivacyNotice } from '../../src/consent';
import { Button, Card, Empty, ErrorText, Field, Screen } from '../../src/ui';

export default function Pacientes() {
  const { current } = useSession();
  const admin = current?.role === TenantRole.TenantAdmin;
  const { patientId } = useLocalSearchParams<{ patientId?: string }>();
  const [editing, setEditing] = useState('');
  const [saved, setSaved] = useState('');
  useFocusEffect(useCallback(() => {
    setEditing(admin ? patientId ?? '' : '');
    setSaved('');
    return () => { setEditing(''); setPassword(''); };
  }, [admin, patientId]));
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<PatientCard[]>([]);
  const [form, setForm] = useState({ firstName: '', lastName: '', documentNumber: '', birthDate: '', phone: '' });
  const notice = usePrivacyNotice();
  const [informed, setInformed] = useState(false);
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const set = (key: keyof typeof form) => (value: string) => setForm((current) => ({ ...current, [key]: value }));

  if (admin && editing) return <CorrectPatient key={editing} id={editing} close={message => {
    setSaved(message);
    setEditing('');
    setItems([]);
  }} />;

  return (
    <Screen title="Pacientes" subtitle="Buscá por nombre o documento.">
      {!!saved && <Empty text={saved} />}
      <Field label="Buscar" value={query} onChangeText={setQuery} />
      <Button
        label="Buscar"
        onPress={() => {
          api.searchPatients(query.trim()).then(setItems).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : 'Sin resultados.'));
        }}
      />
      {items.map((item) => (
        <Card key={item.patientId}>
          <Text style={{ fontFamily: type.sansBold, color: colors.deep }}>{item.lastName}, {item.firstName}</Text>
          <Text style={{ fontFamily: type.sans, color: colors.ink }}>{item.documentNumber} · {item.phone}</Text>
          {admin && <Button label="Corregir ficha" tone="ghost" onPress={() => setEditing(item.patientId)} />}
        </Card>
      ))}
      <ErrorText text={error} />
      {admin && <>
      <PrivacyInfo notice={notice} />
      <Field label="Nombre" value={form.firstName} onChangeText={set('firstName')} />
      <Field label="Apellido" value={form.lastName} onChangeText={set('lastName')} />
      <Field label="Documento" value={form.documentNumber} onChangeText={set('documentNumber')} />
      <Field label="Nacimiento" placeholder="AAAA-MM-DD" value={form.birthDate} onChangeText={set('birthDate')} />
      <Field label="Teléfono (obligatorio)" keyboardType="phone-pad" placeholder="+54 11 00000000" value={form.phone} onChangeText={set('phone')} onBlur={() => { const formatted = formatPhone(form.phone); if (formatted) set('phone')(formatted); }} />
      <PhoneHint />
      <Consent hideLink notice={notice} accepted={informed} onChange={setInformed} label={staffConsentLabel} />
      {password ? <Text style={{ fontFamily: type.sansBold, color: colors.deep }}>Clave temporal: {password}</Text> : null}
      <Button
        label="Crear paciente"
        onPress={() => {
          setError('');
          const phone = formatPhone(form.phone);
          if (!phone) {
            setError('El teléfono no es válido.');
            return;
          }
          if (!informed) {
            setError('Contale al paciente el aviso de privacidad y marcá que lo hiciste.');
            return;
          }
          api.createPatient({ ...form, phone, patientInformed: true })
            .then((created) => {
              setPassword(created.temporaryPassword);
              setForm({ firstName: '', lastName: '', documentNumber: '', birthDate: '', phone: '' });
              setInformed(false);
            })
            .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : 'No se pudo crear.'));
        }}
      />
      </>}
    </Screen>
  );
}

function CorrectPatient({ id, close }: { id: string; close: (message: string) => void }) {
  const [record, setRecord] = useState<MedicalRecord>();
  const [document, setDocument] = useState('');
  const [birth, setBirth] = useState('');
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useFocusEffect(useCallback(() => {
    let active = true;
    api.record(id).then(r => {
      if (!active) return;
      setRecord(r);
      setDocument(r.documentNumber);
      setBirth(r.birthDate.startsWith('0001') ? '' : r.birthDate);
    }).catch(e => { if (active) setError(e.message); });
    return () => { active = false; };
  }, [id]));

  async function save() {
    if (!record || !checked || busy) return;
    setBusy(true);
    setError('');
    try {
      await api.correctIdentity(id, {
        originalDocument: record.documentNumber, originalBirthDate: record.birthDate,
        documentNumber: document.trim(), birthDate: birth, identityVerified: checked,
      });
      close('Ficha actualizada. Si hay una solicitud pendiente, volvé a Gestión de privacidad para responderla.');
    } catch (e) { setError(e instanceof Error ? e.message : 'No se pudo guardar.'); }
    finally { setBusy(false); }
  }

  return <Screen title="Corregir ficha">
    {record && <Card>
      <Text style={{ color: colors.deep }}>{record.lastName}, {record.firstName} · {record.documentNumber}</Text>
      <Field label="Documento" value={document} onChangeText={v => { setDocument(v); setChecked(false); }} />
      <Field label="Nacimiento" placeholder="AAAA-MM-DD" value={birth} onChangeText={v => { setBirth(v); setChecked(false); }} />
      {document.trim() !== record.documentNumber && <Empty text="Cambiar el documento desvincula la cuenta y exige verificar la identidad de nuevo." />}
      <Empty text="Verifiqué la identidad y la documentación que respalda el cambio." />
      <Switch accessibilityLabel="Documentación verificada" value={checked} onValueChange={setChecked} />
      <Button label="Guardar corrección" disabled={!checked || busy || !document.trim() || !birth ||
        (document.trim() === record.documentNumber && birth === record.birthDate)} onPress={save} />
    </Card>}
    <ErrorText text={error} />
    <Button label="Volver" tone="ghost" disabled={busy} onPress={() => close('')} />
  </Screen>;
}
