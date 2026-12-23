import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { formatPhone, passwordIssue } from '../src/account';
import { register, sendRegistrationCode, type RegistrationCode } from '../src/api';
import { Consent, usePrivacyNotice } from '../src/consent';
import { AuthLabel } from '../src/status';
import { Button, ErrorText } from '../src/ui';
import { AuthField, AuthScreen, PasswordRules, styles } from '../src/auth';

export default function Registro() {
  const router = useRouter();
  const params = useLocalSearchParams<{ desde?: string }>();
  const [form, setForm] = useState({
    password: '', confirm: '', code: '', firstName: '', lastName: '', documentNumber: '', phone: '',
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [challenge, setChallenge] = useState<RegistrationCode | null>(null);
  const [remaining, setRemaining] = useState(0);
  const notice = usePrivacyNotice();
  const [accepted, setAccepted] = useState(false);
  const set = (key: keyof typeof form) => (value: string) => {
    setError('');
    setForm((current) => ({ ...current, [key]: value }));
  };

  useEffect(() => {
    if (!challenge) return;
    const until = Date.now() + challenge.resendAfterSeconds * 1000;
    const timer = setInterval(() => {
      const left = Math.max(0, Math.ceil((until - Date.now()) / 1000));
      setRemaining(left);
      if (!left) clearInterval(timer);
    }, 1000);
    return () => clearInterval(timer);
  }, [challenge]);

  async function sendCode() {
    if (busy || remaining) return;
    setError('');
    const phone = formatPhone(form.phone);
    const documentNumber = form.documentNumber.trim();
    if (!form.firstName.trim() || !form.lastName.trim()) return setError('Completá tu nombre y apellido.');
    if (documentNumber.length < 6 || documentNumber.length > 20) return setError('Revisá el documento.');
    if (!phone) return setError('Ingresá un celular válido con código de área.');
    if (!notice || !accepted) return setError('Leé y aceptá el aviso de privacidad para continuar.');
    setBusy(true);
    try {
      const sms = await sendRegistrationCode({ documentNumber, phone, privacyVersion: notice.version });
      setForm({ ...form, documentNumber, phone, code: '' });
      setRemaining(sms.resendAfterSeconds);
      setChallenge(sms);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'No se pudo enviar el código.');
    } finally {
      setBusy(false);
    }
  }

  async function submit() {
    if (busy || !challenge || !accepted || !notice) return;
    setError('');
    if (!/^[0-9]{6}$/.test(form.code)) return setError('Ingresá los seis dígitos del código.');
    const issue = passwordIssue(form.password);
    if (issue) return setError(issue);
    if (form.password !== form.confirm) return setError('Las contraseñas no coinciden.');
    setBusy(true);
    try {
      await register({
        password: form.password,
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        documentNumber: form.documentNumber,
        phone: form.phone,
        privacyVersion: notice.version,
        challengeId: challenge.challengeId,
        code: form.code,
      });
      router.replace('/(tabs)/panel');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'No se pudo crear la cuenta.');
    } finally {
      setBusy(false);
    }
  }

  function editDetails() {
    setChallenge(null);
    setRemaining(0);
    setError('');
    setForm({ ...form, password: '', confirm: '', code: '' });
  }

  return (
    <AuthScreen key={challenge ? 'verification' : 'details'}
      title={challenge ? 'Verificá tu celular' : AuthLabel.CreatePatient}
      subtitle={challenge ? 'Paso 2 de 2 · Confirmá el código y elegí tu contraseña.' : 'Paso 1 de 2 · Completá tus datos para pedir y consultar tus turnos.'}>
      {challenge ? (
        <>
          <Text style={styles.subtitle} accessibilityLiveRegion="polite">
            {challenge.simulated
              ? 'Demo sin envío real. Buscá el código en la consola de la API.'
              : 'Enviamos un SMS al celular terminado en ' + form.phone.slice(-4) + '.'} El código vence en 10 minutos.
          </Text>
          <AuthField label="Código de 6 dígitos" keyboardType="number-pad" autoComplete="one-time-code" maxLength={6}
            value={form.code} onChangeText={set('code')} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' }}>
            <Text accessibilityRole="button" style={styles.switch} disabled={busy} onPress={editDetails}>Editar datos</Text>
            <Text accessibilityRole="button" style={[styles.switch, !!remaining && { opacity: 0.7 }]}
              disabled={busy || remaining > 0} onPress={() => void sendCode()}>
              {remaining ? 'Reenviar en ' + remaining + ' s' : 'Reenviar código'}
            </Text>
          </View>
          <AuthField label="Contraseña" autoComplete="new-password" secureTextEntry value={form.password} onChangeText={set('password')} />
          <AuthField label="Confirmar contraseña" autoComplete="new-password" secureTextEntry value={form.confirm} onChangeText={set('confirm')} />
          <PasswordRules password={form.password} confirm={form.confirm} />
        </>
      ) : (
        <>
          <AuthField label="Nombre" autoCapitalize="words" maxLength={80} editable={!busy} value={form.firstName} onChangeText={set('firstName')} />
          <AuthField label="Apellido" autoCapitalize="words" maxLength={80} editable={!busy} value={form.lastName} onChangeText={set('lastName')} />
          <AuthField label="Documento" autoComplete="username" maxLength={20} editable={!busy} value={form.documentNumber} onChangeText={set('documentNumber')} />
          <AuthField label="Celular (obligatorio)" keyboardType="phone-pad" placeholder="+54 11 00000000" autoComplete="tel" maxLength={30}
            editable={!busy} value={form.phone} onChangeText={set('phone')} onBlur={() => { const phone = formatPhone(form.phone); if (phone) set('phone')(phone); }} />
          <Text style={styles.hint}>Te enviaremos un código por SMS. Administración también usa este número para confirmar turnos y avisarte de cambios o cancelaciones.</Text>
          <Consent notice={busy ? null : notice} accepted={accepted} onChange={setAccepted} />
        </>
      )}
      <ErrorText text={error} />
      <Button label={challenge ? AuthLabel.CreatePatient : 'Enviar código por SMS'} disabled={busy}
        onPress={() => void (challenge ? submit() : sendCode())} />
      <Text accessibilityRole="link" style={styles.switch} disabled={busy}
        onPress={() => router.replace({ pathname: '/ingreso', params: { desde: params.desde ?? '' } })}>
        ¿Ya tenés cuenta? {AuthLabel.SignIn}
      </Text>
      <Text style={styles.note}>
        El SMS confirma tu celular. Para ver tu historia y tus turnos anteriores, generá un código en Historia clínica y mostralo con tu documento en el consultorio.
      </Text>
    </AuthScreen>
  );
}
