import { Download } from '../../src/download';
import type { ClinicalAccess } from '../../src/api';
import type { ClinicalAccessAction } from '../../src/status';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { HistoryAccess } from '../../src/history-access';
import { Text } from 'react-native';
import { api, clinicZone, fechaCorta, todayIso, type Appointment, type History } from '../../src/api';
import { backgroundLabels, entryTitle } from '../../src/clinical';
import { TenantRole } from '../../src/role';
import { useSession } from '../../src/session';
import { colors, type } from '../../src/theme';
import { Button, Card, Empty, ErrorText, Screen } from '../../src/ui';

// The signed clinical record: background first, then the folios, newest first. Adding background, consents or
// corrections is done from the portal, where the scanned consent can be attached.
export default function Historia() {
  const { current } = useSession();
  const [today, setToday] = useState<Appointment[]>([]);
  const [selected, setSelected] = useState<string>();
  const [focused, setFocused] = useState(false);
  useFocusEffect(useCallback(() => {
    setFocused(true);
    return () => { setFocused(false); setSelected(undefined); };
  }, []));
  const staff = current?.role === TenantRole.Doctor;
  const patientRole = current?.role === TenantRole.Patient;

  useEffect(() => {
    if (!staff || !focused) return;
    let alive = true;
    api.day(todayIso()).then((day) => { if (alive) setToday(day); }).catch(() => { if (alive) setToday([]); });
    return () => { alive = false; };
  }, [staff, focused, current]);

  const patients = [...new Map(today.map((item) => [item.patientId, item])).values()];

  return (
    <Screen title="Historia clínica" subtitle={staff ? 'Abrí la historia de un paciente de hoy.' : 'Tu historia clínica, firmada por cada profesional.'}>
      {staff
        ? patients.map((item) => <Button key={item.patientId} tone="ghost" label={item.patient} onPress={() => setSelected(item.patientId)} />)
        : null}
      {staff && patients.length === 0 ? <Empty text="No tenés pacientes hoy." /> : null}
      {focused && (patientRole || (staff && selected)) ? (
        <HistoryAccess key={staff ? selected : current?.email} patientId={staff ? selected : undefined}>
          <Folios patientId={staff ? selected : undefined} />
        </HistoryAccess>
      ) : null}
    </Screen>
  );
}

function Folios({ patientId }: { patientId?: string }) {
  const [history, setHistory] = useState<History | null>(null);
  const [specialty, setSpecialty] = useState<string>();
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError('');
    api.history(patientId, specialty)
      .then((next) => { if (alive) setHistory(next); })
      .catch((reason: unknown) => {
        if (!alive) return;
        setHistory(null);
        setError(reason instanceof Error ? reason.message : 'No se pudo abrir la historia.');
      })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [patientId, specialty]);

  return (
    <>
      <ErrorText text={error} />
      {loading ? <Empty text="Abriendo la historia…" /> : null}
      {history ? (
        <>
          <Text style={{ fontFamily: type.serif, fontSize: 24, color: colors.deep }}>{history.patient.name}</Text>
          <Text style={{ fontFamily: type.sans, color: colors.ink }}>
            Historia N.º {history.patient.historyNumber} · DNI {history.patient.documentNumber}
          </Text>
          <Text style={{ fontFamily: type.sansBold, color: history.brokenFolio == null ? colors.deep : colors.ink }}>
            {history.brokenFolio == null ? 'Integridad verificada' : `El folio ${history.brokenFolio} no coincide con su sello`}
          </Text>
          <Download label="Descargar historia completa en PDF" name="historia" path={'/api/historia/copia' + (patientId ? '?patientId=' + patientId : '')} />
          {!patientId && <AccessLog />}
          {history.background.map((item) => (
            <Card key={item.kind}>
              <Text style={{ fontFamily: type.sansBold, color: colors.deep }}>{backgroundLabels[item.kind]}</Text>
              <Text style={{ fontFamily: type.sans, color: colors.ink }}>{item.text}</Text>
            </Card>
          ))}
          {!patientId && history.specialties.length > 1
            ? history.specialties.map((item) => (
                <Button
                  key={item.id}
                  tone={item.id === history.specialty?.id ? undefined : 'ghost'}
                  label={`${item.name} (${item.encounters})`}
                  onPress={() => setSpecialty(item.id)}
                />
              ))
            : null}
          {history.entries.length === 0 ? <Empty text="Todavía no hay folios." /> : null}
          {history.entries.map((item) => (
            <Card key={item.id}>
              <Text style={{ fontFamily: type.sansBold, color: colors.deep }}>
                Folio {item.folio} · {entryTitle(item)} · {fechaCorta(item.recordedAt)}
              </Text>
              <Text style={{ fontFamily: type.sans, color: colors.ink }}>
                {item.signed ? `Firmó ${item.authorName}${item.authorLicense ? `, ${item.authorLicense}` : ''}` : 'Sin firma: cargado antes de la firma electrónica'}
              </Text>
              <Text style={{ fontFamily: type.sans, color: colors.ink }}>{item.text}</Text>
              {[item.bloodPressure, item.heartRate, item.temperature, item.weightKg].some(Boolean) &&
                <Empty text={[item.bloodPressure, item.heartRate && item.heartRate + ' lpm', item.temperature && item.temperature + ' °C', item.weightKg && item.weightKg + ' kg'].filter(Boolean).join(' · ')} />}
              {item.hasAttachment && <Download label="Descargar adjunto" name={`folio-${item.folio}`} path={`/api/historia/folios/${item.id}/adjunto`} />}
              {item.plan ? <Text style={{ fontFamily: type.sans, color: colors.ink }}>Indicaciones: {item.plan}</Text> : null}
              {item.diagnoses ? <Text style={{ fontFamily: type.sans, color: colors.ink }}>CIE-10: {item.diagnoses}</Text> : null}
            </Card>
          ))}
        </>
      ) : null}
    </>
  );
}

const labels: Record<ClinicalAccessAction, string> = {
  View: 'Consulta', Copy: 'Copia', Sign: 'Firma', Amend: 'Corrección', Attachment: 'Adjunto',
  Emergency: 'Acceso de urgencia', OpenHistory: 'Apertura', EndTreatment: 'Fin del seguimiento',
};

function AccessLog() {
  const [log, setLog] = useState<ClinicalAccess[]>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function toggle() {
    if (log) return setLog(undefined);
    setError('');
    setBusy(true);
    try { setLog(await api.accesses()); }
    catch (e) { setError(e instanceof Error ? e.message : 'No se pudieron leer los accesos.'); }
    finally { setBusy(false); }
  }
  return <>
    <Button label={log ? 'Ocultar accesos' : 'Quién consultó mi historia'} tone="ghost" disabled={busy} onPress={toggle} />
    <ErrorText text={error} />
    {log?.length === 0 && <Empty text="Sin accesos registrados." />}
    {log?.map((access, index) => <Card key={index}>
      <Empty text={`${access.userName} · ${labels[access.action]}`} />
      <Empty text={new Date(access.at).toLocaleString('es-AR', { timeZone: clinicZone, hour12: false })} />
      {!!access.detail && <Empty text={access.detail} />}
    </Card>)}
  </>;
}
