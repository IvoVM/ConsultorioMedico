import { PrivacyOrigin } from '../../src/privacy';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { Image, Text } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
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
  const [initial, setInitial] = useState({ phone: '', accepted: false });
  const [whatsApp, setWhatsApp] = useState(false);
  const [verifiedEmail, setVerifiedEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState('');
  const [saved, setSaved] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const router = useRouter();
  const [photo, setPhoto] = useState('');
  const [photoChanged, setPhotoChanged] = useState(false);

  useFocusEffect(useCallback(() => () => { setCurrentPassword(''); setCode(''); }, []));

  async function choosePhoto() {
    setError('');
    setSaved('');
    setSaving(true);
    try {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1] });
      if (result.canceled) return;
      const { uri, width, height } = result.assets[0];
      const side = Math.min(width, height);
      const image = await ImageManipulator.manipulate(uri)
        .crop({ originX: Math.floor((width - side) / 2), originY: Math.floor((height - side) / 2), width: side, height: side })
        .resize({ width: 256, height: 256 }).renderAsync();
      const jpeg = await image.saveAsync({ base64: true, format: SaveFormat.JPEG, compress: 0.8 });
      if (!jpeg.base64 || jpeg.base64.length > 133332) throw new Error('Elegí una foto más liviana.');
      setPhoto(jpeg.base64);
      setPhotoChanged(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo preparar la foto.');
    } finally { setSaving(false); }
  }

  useFocusEffect(useCallback(() => {
    setLoading(true);
    let alive = true;
    api.profile()
      .then((profile) => {
        if (!alive) return;
        setPhotoChanged(false);
        setPhoto(profile.photo ?? '');
        setFirstName(profile.firstName);
        setLastName(profile.lastName);
        setDocumentNumber(profile.documentNumber);
        setWhatsApp(profile.whatsAppAccepted);
        setInitial({ phone: formatPhone(profile.phone) ?? profile.phone, accepted: profile.whatsAppAccepted });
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
  }, []));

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
        photo: photoChanged ? photo : undefined,
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        phone: formatted ?? phone,
        whatsAppAccepted: patient && notice?.whatsAppReady &&
          (whatsApp !== initial.accepted || (formatted ?? phone) !== initial.phone) ? whatsApp : undefined,
        privacyVersion: notice?.version, origin: PrivacyOrigin.Mobile,
      });
      setFirstName(profile.firstName);
      setLastName(profile.lastName);
      setDocumentNumber(profile.documentNumber);
      setWhatsApp(profile.whatsAppAccepted);
      setInitial({ phone: formatPhone(profile.phone) ?? profile.phone, accepted: profile.whatsAppAccepted });
      setVerifiedEmail(profile.verifiedEmail ?? '');
      setPhone(formatPhone(profile.phone) ?? profile.phone);
      setPhotoChanged(false);
      const session = sessionStore.get();
      if (session && session.email === current?.email) await sessionStore.save({ ...session, name: `${profile.firstName} ${profile.lastName}`.trim() });
      setSaved('Guardamos tus datos.');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'No se pudieron guardar los datos.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Screen title="Mi perfil" subtitle="Podés actualizar tu foto y tus datos de contacto. El documento se gestiona en el consultorio.">
      <ErrorText text={error} />
      {loading ? null : (
        <>
          {patient && <PrivacyInfo notice={notice} />}
          {!!photo && <Image source={{ uri: 'data:image/jpeg;base64,' + photo }} style={{ alignSelf: 'center', width: 104, height: 104, borderRadius: 52 }} accessibilityLabel="Foto de perfil" />}
          <Button label={photo ? 'Cambiar foto' : 'Elegir foto'} disabled={saving} tone="ghost" onPress={choosePhoto} />
          {!!photo && <Button label="Quitar foto" disabled={saving} tone="ghost" onPress={() => { setPhoto(''); setPhotoChanged(true); setSaved(''); }} />}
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
          {patient && <Button label="Privacidad y datos personales" tone="ghost" onPress={() => router.push('/(tabs)/privacidad')} />}
        </>
      )}
    </Screen>
  );
}
