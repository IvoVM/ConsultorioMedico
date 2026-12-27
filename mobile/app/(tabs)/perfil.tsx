import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text } from 'react-native';
import { AuthLabel } from '../../src/status';
import { api, type RegistrationCode } from '../../src/api';
import { Consent, PhoneHint, PrivacyInfo, usePrivacyNotice } from '../../src/consent';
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
  const [email, setEmail] = useState('');
  const [challenge, setChallenge] = useState<RegistrationCode | null>(null);
  const [code, setCode] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [emailError, setEmailError] = useState('');
  const [whatsApp, setWhatsApp] = useState(false);
  const [verifiedEmail, setVerifiedEmail] = useState('');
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
        setWhatsApp(profile.whatsAppAccepted);
        setVerifiedEmail(profile.verifiedEmail ?? '');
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

  async function verifyEmail() {
    if (!notice || saving) return;
    const contact = { email: email.trim(), privacyVersion: notice.version };
    setSaving(true);
    setEmailError('');
    try {
      if (challenge) {
        await api.confirmEmail({ ...contact, code, challengeId: challenge.challengeId });
        setVerifiedEmail(contact.email.toLowerCase());
        setChallenge(null);
        setCode('');
      } else {
        setCurrentPassword('');
        setChallenge(await api.addEmail({ ...contact, password: currentPassword }));
      }
    } catch (reason) {
      setEmailError(reason instanceof Error ? reason.message : 'No se pudo verificar el correo.');
    } finally {
      setSaving(false);
    }
  }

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
        whatsAppAccepted: patient && notice?.whatsAppReady ? whatsApp : undefined,
        privacyVersion: notice?.version,
      });
      setFirstName(profile.firstName);
      setLastName(profile.lastName);
      setDocumentNumber(profile.documentNumber);
      setWhatsApp(profile.whatsAppAccepted);
      setVerifiedEmail(profile.verifiedEmail ?? '');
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
          <Field label={patient ? 'Teléfono (obligatorio)' : 'Teléfono (opcional)'} value={phone} onChangeText={value => { setPhone(value); setWhatsApp(false); }} keyboardType="phone-pad" placeholder="+54 11 00000000" autoComplete="tel" />
          <PhoneHint staff={!patient} />
          {patient && !!verifiedEmail && <Field label="Correo verificado para recuperar la contraseña" value={verifiedEmail} editable={false} />}
          {patient && notice?.whatsAppReady && (
            <Consent notice={saving ? null : notice} label={notice.whatsAppConsentText} accepted={whatsApp} onChange={setWhatsApp} hideLink />
          )}
          {saved ? <Text style={{ fontFamily: type.sans, color: colors.deep }}>{saved}</Text> : null}
          <Button label={saving ? 'Guardando…' : 'Guardar'} disabled={saving} onPress={() => void save()} />
          {patient && !verifiedEmail && notice?.emailReady && (
            <>
              <Text style={{ fontFamily: type.serif, fontSize: 24, color: colors.deep, marginTop: 24 }}>{AuthLabel.AddEmail}</Text>
              <Field label={AuthLabel.Email} autoCapitalize="none" keyboardType="email-address" autoComplete="email" value={email}
                editable={!saving && !challenge} onChangeText={setEmail} />
              {challenge ? (
                <>
                  <Text style={{ color: colors.ink }}>{challenge.simulated ? 'Demo sin envío real. Buscá el código en la consola de la API.' : 'Revisá tu correo.'} El código vence en 10 minutos.</Text>
                  <Field label="Código de 6 dígitos" keyboardType="number-pad" autoComplete="one-time-code" value={code} onChangeText={setCode} />
                  <Button label="Volver a empezar" tone="ghost" disabled={saving} onPress={() => {
                    setChallenge(null); setCode(''); setEmailError('');
                  }} />
                </>
              ) : (
                <Field label="Contraseña actual" value={currentPassword} onChangeText={setCurrentPassword} secureTextEntry autoComplete="current-password" />
              )}
              <ErrorText text={emailError} />
              <Button label={challenge ? AuthLabel.ConfirmEmail : AuthLabel.SendEmail}
                disabled={saving || !email.trim() || (challenge ? code.length !== 6 : !currentPassword)}
                onPress={() => void verifyEmail()} />
            </>
          )}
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
