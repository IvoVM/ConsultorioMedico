import { useEffect, useState, type ReactNode } from 'react';
import { Text } from 'react-native';
import { api, type Activation, type HistoryStatus } from './api';
import { VerifyAccount } from './verify-account';
import { colors, type } from './theme';
import { Button, Card, Choice, Empty, ErrorText, Field } from './ui';

export function HistoryAccess({ patientId, children }: { patientId?: string; children: ReactNode }) {
  const [status, setStatus] = useState<HistoryStatus>();
  const [verified, setVerified] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [urgent, setUrgent] = useState(false);
  const [reason, setReason] = useState('');
  const [issued, setIssued] = useState<Activation>();
  const [ending, setEnding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    api.historyStatus(patientId)
      .then((next) => { if (active) setStatus(next); })
      .catch((e: unknown) => { if (active) setError(e instanceof Error ? e.message : 'No se pudo verificar el acceso.'); });
    return () => { active = false; };
  }, [patientId]);

  useEffect(() => {
    if (!issued) return;
    const timer = setTimeout(() => setIssued(undefined), Math.max(0, Date.parse(issued.expiresAt) - Date.now()));
    return () => clearTimeout(timer);
  }, [issued]);

  async function submit(action: 'refresh' | 'issue' | 'open' | 'end') {
    if (!status || busy) return;
    setBusy(true);
    setError('');
    try {
      if (action === 'issue') {
        setIssued(await api.issueActivation());
        return;
      }
      if (patientId && action === 'open' && status.documentNumber) {
        await api.openHistory({
          patientId, documentNumber: status.documentNumber, identityVerified: verified && !urgent,
          confirmCreation: confirmed, emergencyReason: urgent ? reason.trim() : undefined,
        });
        setUrgent(false);
        setReason('');
      }
      if (action === 'end' && patientId) {
        await api.endTreatment(patientId);
        setEnding(false);
        setStatus(undefined);
      }
      const next = await api.historyStatus(patientId);
      setStatus(next);
      if (next.linked) setIssued(undefined);
      else if (action === 'refresh') setError('La vinculación sigue pendiente.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo completar la operación.');
    } finally {
      setBusy(false);
    }
  }

  if (!status) return error ? <ErrorText text={error} /> : <Empty text="Verificando el acceso…" />;
  const body = { fontFamily: type.sans, color: colors.ink };
  return (
    <>
      {!patientId && !status.opened ? (
        <Card>
          {status.linked ? (
            <Text style={body}>Cuenta vinculada. Podrás ver la historia cuando el profesional la cree.</Text>
          ) : (
            <>
              <Text style={body}>Mostrá el código junto con tu documento en recepción o al profesional. Es de un solo uso y vence en 15 minutos o tras cinco intentos fallidos.</Text>
              {issued ? (
                <>
                  <Text style={{ fontFamily: type.sansBold, fontSize: 28, color: colors.deep }}>{issued.code}</Text>
                  <Button label="Ocultar código" tone="ghost" onPress={() => setIssued(undefined)} />
                </>
              ) : (
                <Button label="Generar mi código" disabled={busy} onPress={() => void submit('issue')} />
              )}
            </>
          )}
          <Button label="Actualizar estado" disabled={busy} tone="ghost" onPress={() => void submit('refresh')} />
        </Card>
      ) : null}
      {patientId && !status.opened ? (
        <Card>
          <Text style={body}>{status.name} · Documento {status.documentNumber} · Nacimiento {status.birthDate?.split('-').reverse().join('/') || 'sin informar'}</Text>
          {status.verified ? (
            <Text style={body}>Identidad verificada · Cuenta vinculada</Text>
          ) : urgent ? (
            <Field label="Motivo de la urgencia sin identificación (mínimo 10 caracteres)" multiline maxLength={180} value={reason} onChangeText={setReason} />
          ) : (
            <Choice label="Verifiqué la identidad con el documento y corresponde a esta ficha." selected={verified} onPress={() => setVerified(!verified)} />
          )}
          <Choice label="Confirmo la creación de la historia clínica." selected={confirmed} onPress={() => setConfirmed(!confirmed)} />
          <Button label="Crear historia clínica" disabled={busy || !confirmed || (urgent ? reason.trim().length < 10 : !status.verified && !verified)} onPress={() => void submit('open')} />
          {!status.verified ? (
            <Button tone="ghost" disabled={busy} label={urgent ? 'Volver a verificar identidad' : 'Urgencia sin identificación'} onPress={() => {
              setUrgent(!urgent);
              setVerified(false);
              setConfirmed(false);
              setReason('');
            }} />
          ) : null}
          {urgent ? <Text style={body}>La excepción quedará registrada y el paciente seguirá sin acceso.</Text> : null}
        </Card>
      ) : null}
      {patientId && status.canLink && !urgent ? (
        <VerifyAccount patient={{ patientId, name: status.name ?? '', documentNumber: status.documentNumber ?? '', linked: false }} onLinked={() => {
          setStatus({ ...status, linked: true, verified: true, canLink: false });
          setConfirmed(false);
          setVerified(false);
        }} />
      ) : null}
      {patientId && status.treatmentThrough ? (
        <Card>
          <Text style={body}>Seguimiento activo hasta el {status.treatmentThrough.split('-').reverse().join('/')}</Text>
          {ending ? (
            <>
              <Text style={body}>Se cerrarán tus seguimientos activos de este paciente. Los permisos de otras consultas vigentes se conservan.</Text>
              <Button label="Confirmar finalización" disabled={busy} onPress={() => void submit('end')} />
              <Button label="Cancelar" tone="ghost" disabled={busy} onPress={() => setEnding(false)} />
            </>
          ) : <Button label="Finalizar seguimiento" tone="ghost" onPress={() => setEnding(true)} />}
        </Card>
      ) : null}
      <ErrorText text={error} />
      {status.opened ? children : null}
    </>
  );
}
