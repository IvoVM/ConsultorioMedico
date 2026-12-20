import { useEffect, useState, type ReactNode } from 'react';
import { Text } from 'react-native';
import { api, type Activation, type HistoryStatus } from './api';
import { colors, type } from './theme';
import { Button, Card, Choice, Empty, ErrorText, Field } from './ui';

export function HistoryAccess({ patientId, children }: { patientId?: string; children: ReactNode }) {
  const [status, setStatus] = useState<HistoryStatus>();
  const [verified, setVerified] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [urgent, setUrgent] = useState(false);
  const [reason, setReason] = useState('');
  const [issued, setIssued] = useState<Activation>();
  const [code, setCode] = useState('');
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

  async function submit() {
    if (!status || busy) return;
    setError('');
    setBusy(true);
    try {
      if (!patientId) {
        await api.activateHistory(code);
        setCode('');
        setStatus({ opened: true, linked: true });
      } else if (status.documentNumber) {
        const patient = { patientId, documentNumber: status.documentNumber, identityVerified: verified };
        if (status.opened) {
          setIssued(await api.issueActivation(patient));
        } else {
          await api.openHistory({ ...patient, confirmCreation: confirmed, emergencyReason: urgent ? reason.trim() : undefined });
          setStatus({ ...status, opened: true });
          setReason('');
          setUrgent(false);
          setConfirmed(false);
        }
        setVerified(false);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo completar la operación.');
    } finally {
      setBusy(false);
    }
  }

  if (!status) return error ? <ErrorText text={error} /> : <Empty text="Verificando el acceso…" />;
  if (status.linked && status.opened) return <>{children}</>;
  const body = { fontFamily: type.sans, color: colors.ink };
  return (
    <>
      <Card>
        {!patientId ? (
          <>
            <Text style={body}>Pedile al profesional que verifique tu identidad y te entregue un código de un solo uso. Vence en 15 minutos o tras cinco intentos fallidos. Podés seguir solicitando turnos.</Text>
            <Field label="Código de vinculación" keyboardType="number-pad" maxLength={8} value={code} onChangeText={setCode} />
            <Button label="Vincular mi historia" disabled={busy || !/^\d{8}$/.test(code)} onPress={() => void submit()} />
          </>
        ) : issued ? (
          <>
            <Text style={body}>Entregá este código únicamente a {status.name} en persona. Vence en 15 minutos.</Text>
            <Text style={{ fontFamily: type.sansBold, fontSize: 28, color: colors.deep }}>{issued.code}</Text>
            <Button label="Ocultar código" tone="ghost" onPress={() => setIssued(undefined)} />
          </>
        ) : (
          <>
            <Text style={body}>{status.name} · Documento {status.documentNumber} · Nacimiento {status.birthDate?.split('-').reverse().join('/') || 'sin informar'}</Text>
            {urgent ? (
              <Field label="Motivo de la urgencia sin identificación (mínimo 10 caracteres)" multiline maxLength={180} value={reason} onChangeText={setReason} />
            ) : (
              <Choice label="Verifiqué la identidad con el documento y corresponde a esta ficha." selected={verified} onPress={() => setVerified(!verified)} />
            )}
            {status.opened ? (
              <>
                <Text style={body}>El acceso del paciente sigue pendiente. Un código nuevo invalida el anterior.</Text>
                <Button label="Generar código" disabled={busy || !verified} onPress={() => void submit()} />
              </>
            ) : (
              <>
                <Choice label="Confirmo la creación de la historia clínica." selected={confirmed} onPress={() => setConfirmed(!confirmed)} />
                <Button label="Crear historia clínica" disabled={busy || !confirmed || (urgent ? reason.trim().length < 10 : !verified)} onPress={() => void submit()} />
                <Button tone="ghost" disabled={busy} label={urgent ? 'Volver a verificar identidad' : 'Urgencia sin identificación'} onPress={() => {
                  setUrgent(!urgent);
                  setVerified(false);
                  setConfirmed(false);
                  setReason('');
                }} />
                {urgent ? <Text style={body}>La excepción quedará registrada y el paciente seguirá sin acceso.</Text> : null}
              </>
            )}
          </>
        )}
        <ErrorText text={error} />
      </Card>
      {status.opened ? children : null}
    </>
  );
}
