import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Text } from 'react-native';
import { api, clinicZone, type PrivacyCenter, type PrivacyNotice } from '../../src/api';
import { Consent, PrivacyInfo } from '../../src/consent';
import { Download } from '../../src/download';
import { sessionStore } from '../../src/session';
import { ConsentChannel, ConsentKind } from '../../src/status';
import { colors, type } from '../../src/theme';
import { Button, Card, Empty, ErrorText, Field, Screen } from '../../src/ui';

const channels: Record<ConsentChannel, string> = {
  OnlineRequest: 'solicitud de turno', FrontDesk: 'recepción', Account: 'mi cuenta', SignUp: 'registro',
};
const heading = { fontFamily: type.sansBold, fontSize: 19, color: colors.deep };

export default function Privacidad() {
  const [center, setCenter] = useState<PrivacyCenter>();
  const [notice, setNotice] = useState<PrivacyNotice>();
  const [accepted, setAccepted] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [retry, setRetry] = useState(0);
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


  useFocusEffect(useCallback(() => {
    let active = true;
    setError('');
    setAccepted(false);
    setCenter(undefined);
    Promise.all([api.privacyCenter(), api.privacyNotice()]).then(([data, text]) => {
      if (!active) return;
      if (data.noticeVersion !== text.version) throw new Error('El aviso cambió. Volvé a cargarlo.');
      setCenter(data);
      setNotice(text);
    }).catch(e => { if (active) setError(e.message); });
    return () => { active = false; setConfirm(false); setClosePassword(''); setCloseError(''); };
  }, [retry]));

  async function accept() {
    if (!notice || !accepted) return;
    setBusy(true);
    setError('');
    try {
      setCenter(await api.acceptPrivacy(notice.version));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar la aceptación.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen title="Privacidad" subtitle="Consultá tus autorizaciones y administrá tus datos.">
      <ErrorText text={error} />
      {!!error && <Button label="Volver a cargar" onPress={() => setRetry(retry + 1)} />}
      {!center && !error && <Empty text="Cargando aviso…" />}
      {center && notice && <>
        <Card>
          <Text style={heading}>Aviso de privacidad</Text>
          <PrivacyInfo notice={notice} />
          {!center.acceptedCurrent && <>
            <Consent notice={notice} accepted={accepted} onChange={setAccepted} hideLink />
            <Button label="Aceptar el aviso vigente" disabled={!accepted || busy} onPress={accept} />
          </>}
        </Card>
        <Card>
          <Text style={heading}>Lo que aceptaste</Text>
          {!center.consents.length && <Empty text="Todavía no hay aceptaciones registradas." />}
          {center.consents.map((c, i) => <Text key={i} style={{ color: colors.ink, paddingVertical: 5 }}>
            {c.kind === ConsentKind.PrivacyNotice ? 'Aviso de privacidad' : 'Contacto de emergencia'} · {channels[c.channel]}
            {'\n'}{new Date(c.at).toLocaleString('es-AR', { timeZone: clinicZone, hour12: false })} · Versión {c.noticeVersion}
          </Text>)}
        </Card>
        <Card>
          <Text style={heading}>Tus datos</Text>
          <Empty text="Con tu ficha vinculada podés guardar una copia en JSON. Elegí una carpeta privada. Para otros cambios, contactá a recepción." />
          <Download label="Descargar mis datos" path="/api/cuenta/privacidad/datos" name="mis-datos" />
          <Button label="Mi perfil y avisos por WhatsApp" tone="ghost" onPress={() => router.push('/(tabs)/perfil')} />
          <Button label="Historia clínica y accesos" tone="ghost" onPress={() => router.push('/(tabs)/historia')} />
        </Card>
        {!confirm ? <Button label="Cerrar mi cuenta" tone="ghost" onPress={() => setConfirm(true)} /> :
          <Card>
            <Text style={heading}>Cerrar la cuenta</Text>
            <Empty text="Se borran tus solicitudes sin turno y tu lugar en la lista de espera. La clínica conserva la historia y los comprobantes. Cancelá los turnos futuros antes de continuar. Esta acción es irreversible." />
            <Field label="Tu contraseña" secureTextEntry value={closePassword} onChangeText={setClosePassword} autoComplete="current-password" />
            <ErrorText text={closeError} />
            <Button label={closing ? 'Cerrando…' : 'Confirmar cierre'} tone="pulse" disabled={closing || !closePassword} onPress={closeAccount} />
            <Button label="Volver" tone="ghost" disabled={closing} onPress={() => { setConfirm(false); setClosePassword(''); setCloseError(''); }} />
          </Card>}
      </>}
    </Screen>
  );
}
