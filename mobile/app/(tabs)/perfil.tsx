import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text } from 'react-native';
import { api } from '../../src/api';
import { PhoneHint, PrivacyInfo, usePrivacyNotice } from '../../src/consent';
import { TenantRole } from '../../src/role';
import { formatPhone } from '../../src/account';
import { sessionStore, useSession } from '../../src/session';
import { colors, type } from '../../src/theme';
import { Button, ErrorText, Field, Screen } from '../../src/ui';

export default function Perfil() {
  const { current } = useSession();
  const notice = usePrivacyNotice();
  const patient = current?.role === TenantRole.Patient;
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [documentNumber, setDocumentNumber] = useState('');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState('');
  const [saved, setSaved] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const router = useRouter();
  const [closePassword, setClosePassword] = useState('');
  const [closing, setClosing] = useState(false);
  const [closeError, setCloseError] = useState('');

  // Closing keeps the clinical record and invoices, which the law keeps; it deletes open requests and the waitlist.
  async function closeAccount() {
    if (!closePassword) {
      setCloseError('Escribí tu contraseña para confirmar.');
      return;
    }
    setClosing(true);
    setCloseError('');
    try {
      await api.closeAccount({ password: closePassword });
      await sessionStore.clear();
      router.replace('/ingreso');
    } catch (reason) {
      setCloseError(reason instanceof Error ? reason.message : 'No se pudo cerrar la cuenta.');
    } finally {
      setClosing(false);
    }
  }

  useEffect(() => {
    let alive = true;
    api.profile()
      .then((profile) => {
        if (!alive) return;
        setFirstName(profile.firstName);
        setLastName(profile.lastName);
        setDocumentNumber(profile.documentNumber);
        setPhone(formatPhone(profile.phone) ?? profile.phone);
      })
      .catch((reason: unknown) => {
        if (alive) setError(reason instanceof Error ? reason.message : 'No se pudo leer el perfil.');
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  async function save() {
    const formatted = formatPhone(phone);
    if (formatted) setPhone(formatted);
    setSaving(true);
    setError('');
    setSaved('');
    try {
      const profile = await api.updateProfile({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        phone: formatted ?? phone,
      });
      setFirstName(profile.firstName);
      setLastName(profile.lastName);
      setDocumentNumber(profile.documentNumber);
      setPhone(formatPhone(profile.phone) ?? profile.phone);
      if (current) await sessionStore.save({ ...current, name: `${profile.firstName} ${profile.lastName}`.trim() });
      setSaved('Guardamos tus datos.');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'No se pudieron guardar los datos.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Screen title="Tu perfil" subtitle="Nombre, apellido y teléfono. El documento identifica tu ficha y no se cambia.">
      <ErrorText text={error} />
      {loading ? null : (
        <>
          {patient && <PrivacyInfo notice={notice} />}
          <Field label="Nombre" value={firstName} onChangeText={setFirstName} autoComplete="given-name" />
          <Field label="Apellido" value={lastName} onChangeText={setLastName} autoComplete="family-name" />
          <Field label="Documento" value={documentNumber} editable={false} />
          <Field label={patient ? 'Teléfono (obligatorio)' : 'Teléfono (opcional)'} value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="+54 11 00000000" autoComplete="tel" />
          <PhoneHint staff={!patient} />
          {saved ? <Text style={{ fontFamily: type.sans, color: colors.deep }}>{saved}</Text> : null}
          <Button label={saving ? 'Guardando…' : 'Guardar'} disabled={saving} onPress={() => void save()} />
          <Text style={{ fontFamily: type.serif, fontSize: 24, color: colors.deep, marginTop: 24 }}>Cerrar la cuenta</Text>
          <Text style={{ fontFamily: type.sans, fontSize: 15, lineHeight: 21, color: colors.ink }}>
            Se borran tus solicitudes sin turno y tu lugar en la lista de espera. Tu historia clínica y tus comprobantes quedan guardados: la ley obliga a conservar la historia diez años. No se puede deshacer; si tenés turnos por venir, cancelalos antes. Para descargar todos tus datos, entrá al portal web en Privacidad.
          </Text>
          <Field label="Tu contraseña" secureTextEntry value={closePassword} onChangeText={setClosePassword} autoComplete="current-password" />
          <ErrorText text={closeError} />
          <Button label={closing ? 'Cerrando…' : 'Cerrar mi cuenta'} tone="pulse" disabled={closing} onPress={() => void closeAccount()} />
        </>
      )}
    </Screen>
  );
}
