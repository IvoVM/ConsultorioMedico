import { useState } from 'react';
import { Text } from 'react-native';
import { api, type LinkStatus } from './api';
import { colors, type } from './theme';
import { Button, Choice, ErrorText, Field } from './ui';

type Props = { appointmentId?: string; patient?: LinkStatus; onLinked?: () => void };

export function VerifyAccount({ appointmentId, patient, onLinked }: Props) {
  const [detail, setDetail] = useState<LinkStatus>();
  const [verified, setVerified] = useState(false);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      if (!detail) {
        setDetail(appointmentId ? await api.deskLinkStatus(appointmentId) : patient);
      } else {
        await api.activateHistory({
          patientId: detail.patientId, documentNumber: detail.documentNumber,
          identityVerified: verified, code, appointmentId,
        });
        setDetail({ ...detail, linked: true });
        onLinked?.();
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo verificar la cuenta.');
    } finally {
      setBusy(false);
      setCode('');
    }
  }

  return (
    <>
      {detail?.linked ? (
        <Text style={{ fontFamily: type.sansBold, color: colors.deep }}>Cuenta vinculada · {detail.name}</Text>
      ) : detail ? (
        <>
          <Text style={{ fontFamily: type.sansBold, color: colors.deep }}>{detail.name} · Documento {detail.documentNumber}</Text>
          <Field label="Código que muestra el paciente desde Historia clínica" keyboardType="number-pad" maxLength={8} value={code} onChangeText={setCode} />
          <Choice label="Verifiqué en persona la identidad del paciente con su documento." selected={verified} onPress={() => setVerified(!verified)} />
          <Button label="Verificar y vincular cuenta" disabled={!verified || !/^\d{8}$/.test(code) || busy} onPress={() => void submit()} />
          <Button label="Cancelar" tone="ghost" disabled={busy} onPress={() => {
            setVerified(false);
            setDetail(undefined);
            setCode('');
            setError('');
          }} />
        </>
      ) : (
        <Button label="Verificar identidad y vincular cuenta" tone="ghost" disabled={busy} onPress={() => void submit()} />
      )}
      <ErrorText text={error} />
    </>
  );
}
