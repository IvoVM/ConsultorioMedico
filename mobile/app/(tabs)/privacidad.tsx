import { PrivacyOrigin, PrivacyRequestKind, privacyLabels as labels } from '../../src/privacy';
import { EditionLink, RequestFields, RequestSummary, heading, timestamp } from '../../src/privacy-controls';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import { api, type PrivacyCenter, type PrivacyNotice } from '../../src/api';
import { Consent, Terms, PrivacyInfo } from '../../src/consent';
import { Download } from '../../src/download';
import { sessionStore } from '../../src/session';
import { ConsentChannel, ConsentKind } from '../../src/status';
import { colors } from '../../src/theme';
import { Button, Card, Empty, ErrorText, Field, Screen } from '../../src/ui';

const channels: Record<ConsentChannel, string> = {
  OnlineRequest: 'solicitud de turno', FrontDesk: 'recepción', Account: 'mi cuenta', SignUp: 'registro',
};

export default function Privacidad() {
  const [center, setCenter] = useState<PrivacyCenter>();
  const [notice, setNotice] = useState<PrivacyNotice>();
  const [kind, setKind] = useState(PrivacyRequestKind.Access);
  const [detail, setDetail] = useState('');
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

  async function run(action: () => Promise<PrivacyCenter>) {
    if (busy) return;
    setBusy(true);
    setError('');
    try { setCenter(await action()); }
    catch (e) { setError(e instanceof Error ? e.message : 'No se pudo actualizar tu información.'); }
    finally { setBusy(false); }
  }

  async function submit() {
    await api.privacyRequest({ kind, detail: detail.trim(), origin: PrivacyOrigin.Mobile });
    setDetail('');
    return api.privacyCenter();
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
          <Terms notice={notice} />
          {!center.acceptedCurrent ? <>
            <Consent notice={notice} accepted={accepted} onChange={setAccepted} hideLink label="Acepto los términos y condiciones de uso." />
            <Button label="Aceptar los términos" disabled={!accepted || busy} onPress={() => run(() => api.acceptPrivacy(notice.version, notice.termsVersion))} />
          </> : <Empty text="Ya aceptaste los términos vigentes." />}
        </Card>
        <Card>
          <Text style={heading}>Avisos por WhatsApp</Text>
          {center.whatsAppActive
            ? <Button label="Retirar permiso de WhatsApp" tone="ghost" disabled={busy} onPress={() => run(api.withdrawWhatsApp)} />
            : <Empty text="Los avisos están desactivados." />}
          <Button label="Administrar desde mi perfil" tone="ghost" onPress={() => router.push('/(tabs)/perfil')} />
        </Card>
        <Card>
          <Text style={heading}>Solicitudes de privacidad</Text>
          <RequestFields kind={kind} onKind={setKind} detail={detail} onDetail={setDetail} />
          <Button label="Enviar solicitud" disabled={!detail.trim() || busy} onPress={() => run(submit)} />
          <Button label="Actualizar estado" tone="ghost" disabled={busy} onPress={() => setRetry(retry + 1)} />
          <ErrorText text={error} />
        </Card>
        {center.requests.map(item => <Card key={item.id}><RequestSummary item={item} /></Card>)}
        <Card>
          <Text style={heading}>Historial de privacidad</Text>
          {!center.consents.length && !center.events.length && <Empty text="Todavía no hay registros." />}
          {center.events.map((e, i) => <View key={i} style={{ gap: 6 }}>
            <Text style={{ color: colors.deep }}>{labels.actions[e.action]}{e.lastDigits && ' · •••• ' + e.lastDigits}</Text>
            <Text style={{ color: colors.ink }}>{timestamp(e.at)} · {labels.origins[e.origin]}</Text>
            <EditionLink version={e.version} />
          </View>)}
          {center.consents.map((c, i) => <View key={i} style={{ gap: 5 }}>
            <Text style={{ color: colors.ink }}>
              {c.kind === ConsentKind.PrivacyNotice ? 'Aviso de privacidad' : 'Contacto de emergencia'} · {channels[c.channel]}
              {'\n'}{timestamp(c.at)}
            </Text>
            {/^[A-F0-9]{20}$/.test(c.noticeVersion) ? <EditionLink version={c.noticeVersion} /> :
              <Empty text={'Versión ' + c.noticeVersion + ' anterior al archivo de textos'} />}
          </View>)}
        </Card>
        <Card>
          <Text style={heading}>Tus datos</Text>
          <Empty text="Con tu ficha vinculada podés guardar una copia en JSON. Elegí una carpeta privada." />
          <Download label="Descargar mis datos" path="/api/cuenta/privacidad/datos" name="mis-datos" />
          <Button label="Historia clínica y accesos" tone="ghost" onPress={() => router.push('/(tabs)/historia')} />
        </Card>
        {!confirm ? <Button label="Cerrar mi cuenta" tone="ghost" onPress={() => setConfirm(true)} /> :
          <Card>
            <Text style={heading}>Cerrar la cuenta</Text>
            <Empty text="Se borran tus pedidos de turno sin concretar y tu lugar en la lista de espera. La clínica conserva la historia y los comprobantes. Cancelá los turnos futuros antes de continuar. Esta acción es irreversible." />
            <Field label="Tu contraseña" secureTextEntry value={closePassword} onChangeText={setClosePassword} autoComplete="current-password" />
            <ErrorText text={closeError} />
            <Button label={closing ? 'Cerrando…' : 'Confirmar cierre'} tone="pulse" disabled={closing || !closePassword} onPress={closeAccount} />
            <Button label="Volver" tone="ghost" disabled={closing} onPress={() => { setConfirm(false); setClosePassword(''); setCloseError(''); }} />
          </Card>}
      </>}
    </Screen>
  );
}
