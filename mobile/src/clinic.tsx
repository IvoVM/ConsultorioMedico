import { createContext, useContext, useEffect, useState } from 'react';
import { Text } from 'react-native';
import { api, type Clinic, type ControllerDetails } from './api';
import { Button, Card, ErrorText, Field, Screen } from './ui';
import { colors, type } from './theme';

export const ClinicContext = createContext<{ clinic: Clinic; reload: () => Promise<void> } | null>(null);
export function useClinic() {
  const context = useContext(ClinicContext);
  if (!context) throw new Error('No se pudo cargar el consultorio.');
  return context;
}

export function ClinicForm() {
  const { clinic, reload } = useClinic();
  const [data, setData] = useState<ControllerDetails>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  async function load() {
    setBusy(true);
    setError('');
    try {
      setData(await api.controller());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No pudimos cargar los datos.');
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => { void load(); }, []);

  async function save() {
    if (!data || busy) return;
    setError('');
    setBusy(true);
    try {
      setData(await api.saveController(data));
      await reload();
      setSaved(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No pudimos guardar los datos.');
    } finally {
      setBusy(false);
    }
  }

  function field(key: Exclude<keyof ControllerDetails, 'revision'>, label: string) {
    if (!data) return null;
    return <Field label={label} value={data[key] ?? ''} editable={!busy}
      keyboardType={key === 'taxId' ? 'number-pad' : key === 'email' ? 'email-address' : 'default'}
      autoCapitalize={key === 'email' ? 'none' : 'sentences'}
      onChangeText={value => { setData({ ...data, [key]: value }); setSaved(false); }} />;
  }

  return (
    <Screen title="Datos de la clínica" subtitle="El aviso de privacidad identifica al responsable de los datos. El CUIT solo se muestra en Administración.">
      {data && <>
        {field('clinicName', 'Nombre público de la clínica')}
        <Card>
          <Text style={{ fontFamily: type.sansBold, fontSize: 18, color: colors.deep }}>Responsable de los datos</Text>
          {field('name', 'Nombre completo o razón social')}
          {field('taxId', 'CUIT del responsable')}
          {field('address', 'Domicilio legal · calle y número')}
          {field('locality', 'Localidad')}
          {field('province', 'Provincia')}
          {field('email', 'Correo de contacto')}
          {field('privacyContact', 'Contacto adicional (opcional)')}
        </Card>
        {!clinic.setupRequired && <Text style={{ color: colors.ink }}>Al cambiar estos datos se actualiza el aviso y los pacientes deberán renovar la autorización para WhatsApp.</Text>}
        <Button label={clinic.setupRequired ? 'Guardar y habilitar el consultorio' : 'Guardar cambios'} disabled={busy} onPress={save} />
        {saved && <Text style={{ color: colors.deep }}>Datos actualizados.</Text>}
      </>}
      <ErrorText text={error} />
      {!!error && <Button label="Volver a cargar" tone="ghost" disabled={busy} onPress={load} />}
    </Screen>
  );
}
