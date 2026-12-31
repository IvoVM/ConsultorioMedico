import { PrivacyOrigin } from '../src/privacy';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { formatPhone, passwordIssue } from '../src/account';
import { register, sendRegistrationCode, type RegistrationCode } from '../src/api';
import { Consent, Terms, PrivacyInfo, usePrivacyNotice } from '../src/consent';
import { AuthLabel, SmsConsentSource, VerificationChannel } from '../src/status';
import { Button, ErrorText } from '../src/ui';
import { AuthField, AuthScreen, PasswordRules, styles } from '../src/auth';

export default function Registro() {
  const router = useRouter();
  const params = useLocalSearchParams<{ desde?: string }>();
  const [form, setForm] = useState({
    password: '', confirm: '', code: '', firstName: '', lastName: '', documentNumber: '', phone: '', email: '',
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [challenge, setChallenge] = useState<RegistrationCode | null>(null);
  const [remaining, setRemaining] = useState(0);
  const notice = usePrivacyNotice(setError);
  const [preferSms, setPreferSms] = useState(false);
  const useSms = !!notice?.smsNoticeReady && (preferSms || !notice.emailReady);
  const verification = {
    channel: useSms ? VerificationChannel.Sms : VerificationChannel.Email,
    email: useSms ? undefined : form.email.trim(),
  };
  const [smsAccepted, setSmsAccepted] = useState(false);
  const [whatsApp, setWhatsApp] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const set = (key: keyof typeof form) => (value: string) => {
    setError('');
    if (key === 'phone' && formatPhone(value) !== formatPhone(form.phone)) { setSmsAccepted(false); setWhatsApp(false); }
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
    if (!notice || !termsAccepted) return setError('Leé y aceptá los términos y condiciones para continuar.');
    if (!useSms && !form.email.trim()) return setError('Ingresá tu correo electrónico.');
    if (useSms && !smsAccepted) return setError(AuthLabel.SmsConsentRequired);
    setSmsAccepted(false);
    setBusy(true);
    try {
      const sms = await sendRegistrationCode({
        ...verification, documentNumber, phone, privacyVersion: notice.version,
        smsAccepted, source: SmsConsentSource.Mobile, smsNoticeId: notice.smsNoticeId,
      });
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
    if (busy || !challenge || !termsAccepted || !notice) return;
    setError('');
    if (!/^[0-9]{6}$/.test(form.code)) return setError('Ingresá los seis dígitos del código.');
    const issue = passwordIssue(form.password);
    if (issue) return setError(issue);
    if (form.password !== form.confirm) return setError('Las contraseñas no coinciden.');
    setBusy(true);
    try {
      await register({
        ...verification, password: form.password,
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        documentNumber: form.documentNumber,
        phone: form.phone,
        privacyVersion: notice.version, origin: PrivacyOrigin.Mobile,
        termsAccepted, termsVersion: notice.termsVersion, whatsAppAccepted: notice.whatsAppReady && whatsApp,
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
    setWhatsApp(false);
    setTermsAccepted(false);
    setChallenge(null);
    setSmsAccepted(false);
    setRemaining(0);
    setError('');
    setForm({ ...form, password: '', confirm: '', code: '' });
  }

  if (notice && !notice.smsNoticeReady && !notice.emailReady) {
    return (
      <AuthScreen title={AuthLabel.CreatePatient} subtitle={AuthLabel.RegistrationUnavailable}>
        <Button label={AuthLabel.GuestNoSms} onPress={() => router.replace('/reservar')} />
        <Text accessibilityRole="link" style={styles.switch} onPress={() => router.replace('/ingreso')}>{AuthLabel.SignIn}</Text>
      </AuthScreen>
    );
  }

  const smsConsent = useSms && notice && (
    <Consent hideLink={!challenge} notice={busy ? null : notice} label={notice.smsConsentText} accepted={smsAccepted}
      onChange={(value) => { setError(''); setSmsAccepted(value); }} />
  );

  return (
    <AuthScreen key={challenge ? 'verification' : 'details'}
      title={challenge ? useSms ? 'Verificá tu celular' : 'Verificá tu correo' : AuthLabel.CreatePatient}
      subtitle={challenge ? 'Paso 2 de 2 · Confirmá el código y elegí tu contraseña.' : 'Paso 1 de 2 · Completá tus datos para pedir y consultar tus turnos.'}>
      {challenge ? (
        <>
          <Text style={styles.subtitle} accessibilityLiveRegion="polite">
            {challenge.simulated
              ? 'Demo sin envío real. Buscá el código en la consola de la API.'
              : !useSms ? 'Enviamos el código a ' + form.email.trim() + '. Revisá también el correo no deseado.'
              : 'Enviamos un SMS al celular terminado en ' + form.phone.slice(-4) + '.'} El código vence en 10 minutos.
          </Text>
          <AuthField label="Código de 6 dígitos" keyboardType="number-pad" autoComplete="one-time-code" maxLength={6}
            value={form.code} onChangeText={set('code')} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' }}>
            <Text accessibilityRole="button" style={styles.switch} disabled={busy} onPress={editDetails}>Editar datos</Text>
            <Text accessibilityRole="button" style={[styles.switch, (!!remaining || (useSms && !smsAccepted)) && { opacity: 0.7 }]}
              disabled={busy || remaining > 0 || (useSms && !smsAccepted)} onPress={() => void sendCode()}>
              {remaining ? 'Reenviar en ' + remaining + ' s' : 'Reenviar código'}
            </Text>
          </View>
          {!remaining && smsConsent}
          <AuthField label="Contraseña" autoComplete="new-password" secureTextEntry value={form.password} onChangeText={set('password')} />
          <AuthField label="Confirmar contraseña" autoComplete="new-password" secureTextEntry value={form.confirm} onChangeText={set('confirm')} />
          <PasswordRules password={form.password} confirm={form.confirm} />
        </>
      ) : (
        <>
          <PrivacyInfo notice={notice} />
          <AuthField label="Nombre" autoCapitalize="words" maxLength={80} editable={!busy && !!notice} value={form.firstName} onChangeText={set('firstName')} />
          <AuthField label="Apellido" autoCapitalize="words" maxLength={80} editable={!busy && !!notice} value={form.lastName} onChangeText={set('lastName')} />
          <AuthField label="Documento" autoComplete="username" maxLength={20} editable={!busy && !!notice} value={form.documentNumber} onChangeText={set('documentNumber')} />
          <AuthField label="Celular (obligatorio)" keyboardType="phone-pad" placeholder="+54 11 00000000" autoComplete="tel" maxLength={30}
            editable={!busy && !!notice} value={form.phone} onChangeText={set('phone')} onBlur={() => { const phone = formatPhone(form.phone); if (phone) set('phone')(phone); }} />
          <Text style={styles.hint}>Administración usa este número para confirmar turnos y avisarte de cambios o cancelaciones.</Text>
          {notice?.emailReady && notice.smsNoticeReady && (
            <Text accessibilityRole="button" style={styles.link} disabled={busy} onPress={() => {
              setPreferSms(!preferSms); setSmsAccepted(false); setError('');
            }}>{useSms ? 'Usar correo electrónico' : 'Usar SMS en su lugar'}</Text>
          )}
          {useSms ? <Text style={styles.hint}>{AuthLabel.SmsOnly}</Text> : (
            <>
              <AuthField label={AuthLabel.Email} keyboardType="email-address" autoComplete="email" maxLength={254}
                editable={!busy && !!notice} value={form.email} onChangeText={set('email')} />
              <Text style={styles.hint}>Para verificar tu cuenta y recuperar tu contraseña.</Text>
            </>
          )}
          <Terms notice={notice} />
          <Consent hideLink notice={busy ? null : notice} label="Acepto los términos y condiciones de uso." accepted={termsAccepted} onChange={setTermsAccepted} />
          {notice?.whatsAppReady && <Consent hideLink notice={busy ? null : notice} label={'Opcional · ' + notice.whatsAppConsentText} accepted={whatsApp} onChange={setWhatsApp} />}
          {smsConsent}
        </>
      )}
      <ErrorText text={error} />
      <Button label={challenge ? AuthLabel.CreatePatient : useSms ? AuthLabel.SendSms : AuthLabel.SendEmail} disabled={busy || !notice}
        onPress={() => void (challenge ? submit() : sendCode())} />
      {!challenge && (
        <Text accessibilityRole="link" style={styles.switch} disabled={busy} onPress={() => router.push('/reservar')}>
          {AuthLabel.GuestNoSms}
        </Text>
      )}
      <Text accessibilityRole="link" style={styles.switch} disabled={busy}
        onPress={() => router.replace({ pathname: '/ingreso', params: { desde: params.desde ?? '' } })}>
        ¿Ya tenés cuenta? {AuthLabel.SignIn}
      </Text>
      <Text style={styles.note}>
        El código confirma el acceso a tu {useSms ? 'celular' : 'correo'}. Para ver tu historia y tus turnos anteriores, generá un código en Historia clínica y mostralo con tu documento en el consultorio.
      </Text>
    </AuthScreen>
  );
}
