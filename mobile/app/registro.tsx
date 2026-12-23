import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Text } from 'react-native';
import { formatPhone, passwordIssue } from '../src/account';
import { register } from '../src/api';
import { Consent, usePrivacyNotice } from '../src/consent';
import { Button, ErrorText } from '../src/ui';
import { AuthField, AuthScreen, PasswordRules, styles } from '../src/auth';

export default function Registro() {
  const router = useRouter();
  const params = useLocalSearchParams<{ desde?: string }>();
  const [form, setForm] = useState({
    password: '',
    confirm: '',
    firstName: '',
    lastName: '',
    documentNumber: '',
    phone: '',
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const notice = usePrivacyNotice();
  const [accepted, setAccepted] = useState(false);
  const set = (key: keyof typeof form) => (value: string) => {
    setError('');
    setForm((current) => ({ ...current, [key]: value }));
  };

  async function submit() {
    setError('');
    const issue = passwordIssue(form.password);
    if (issue) {
      setError(issue);
      return;
    }
    if (form.password !== form.confirm) {
      setError('Las contraseñas no coinciden.');
      return;
    }
    const phone = formatPhone(form.phone);
    if (!phone) {
      setError('El teléfono no es válido.');
      return;
    }
    const documentNumber = form.documentNumber.replace(/[.\-\s]/g, '');
    if (documentNumber.length < 6 || documentNumber.length > 20) {
      setError('El documento no es válido.');
      return;
    }
    if (!accepted) {
      setError('Leé el aviso de privacidad y marcá que lo aceptás para crear la cuenta.');
      return;
    }
    setBusy(true);
    try {
      await register({
        password: form.password,
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        documentNumber,
        phone,
        privacyVersion: notice?.version ?? null,
      });
      router.replace('/(tabs)/panel');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'No se pudo crear la cuenta.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthScreen title="Crear tu cuenta" subtitle="Registrate como paciente para pedir y consultar tus turnos.">
      <AuthField label="Nombre" autoCapitalize="words" value={form.firstName} onChangeText={set('firstName')} />
      <AuthField label="Apellido" autoCapitalize="words" value={form.lastName} onChangeText={set('lastName')} />
      <AuthField label="Documento" autoComplete="username" value={form.documentNumber} onChangeText={set('documentNumber')} />
      <AuthField label="Teléfono (obligatorio)" keyboardType="phone-pad" placeholder="+54 11 00000000" autoComplete="tel" value={form.phone} onChangeText={set('phone')} onBlur={() => { const formatted = formatPhone(form.phone); if (formatted) set('phone')(formatted); }} />
      <Text style={styles.hint}>Administración usa este número para confirmar turnos y avisar si se reprograman o cancelan.</Text>
      <AuthField label="Contraseña" autoComplete="new-password" secureTextEntry value={form.password} onChangeText={set('password')} />
      <AuthField label="Confirmar contraseña" autoComplete="new-password" secureTextEntry value={form.confirm} onChangeText={set('confirm')} />
      <PasswordRules password={form.password} confirm={form.confirm} />
      <Consent notice={notice} accepted={accepted} onChange={setAccepted} />
      <ErrorText text={error} />
      <Button label={busy ? 'Creando…' : 'Crear cuenta'} disabled={busy} onPress={() => void submit()} />
      <Text accessibilityRole="link" style={styles.switch} disabled={busy}
        onPress={() => router.replace({ pathname: '/ingreso', params: { desde: params.desde ?? '' } })}>
        ¿Ya tenés cuenta? Iniciar sesión
      </Text>
      <Text style={styles.note}>
        Para ver tu historia y tus turnos anteriores, generá un código en Historia clínica y mostralo con tu documento en el consultorio.
      </Text>
    </AuthScreen>
  );
}
