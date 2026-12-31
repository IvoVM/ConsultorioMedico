import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Switch, Text, View } from 'react-native';
import { api } from '../../src/api';
import { EditionLink, RequestFields, RequestSummary, dateLabel, heading, timestamp } from '../../src/privacy-controls';
import {
  PrivacyRequestKind, PrivacyOrigin, PrivacyRequestState as State, privacyLabels as labels,
  type PrivacyDeskDto, type PrivacyRequestDto, type RetentionDto,
} from '../../src/privacy';
import { colors } from '../../src/theme';
import { Button, Card, Choice, Empty, ErrorText, Field, Screen } from '../../src/ui';

const tabs = ['Solicitudes', 'Versiones', 'Conservación'];

export default function GestionPrivacidad() {
  const [data, setData] = useState<PrivacyDeskDto>();
  const [tab, setTab] = useState(tabs[0]);
  const [external, setExternal] = useState(false);
  const [selected, setSelected] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);

  useFocusEffect(useCallback(() => {
    let active = true;
    setError('');
    api.privacyDesk().then(d => { if (active) setData(d); })
      .catch(e => { if (active) setError(e.message); });
    return () => { active = false; };
  }, [reload]));

  async function save(work: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await work();
      setSelected('');
      setExternal(false);
      setReload(x => x + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo registrar la operación.');
    } finally { setBusy(false); }
  }

  const actions = { busy, error, save };
  return (
    <Screen title="Gestión de privacidad">
      <View style={{ flexWrap: 'wrap', flexDirection: 'row', gap: 6 }}>
        {tabs.map(t => <Choice key={t} label={t} selected={tab === t} onPress={() => {
          setTab(t); setSelected(''); setExternal(false); setError('');
        }} />)}
      </View>
      <Button label="Actualizar" tone="ghost" disabled={busy} onPress={() => setReload(x => x + 1)} />
      <ErrorText text={error} />
      {tab === 'Solicitudes' && <>
        <Button label={external ? 'Cancelar carga' : 'Registrar solicitud externa'} disabled={busy} onPress={() => setExternal(!external)} />
        {external && <Intake {...actions} />}
        {data?.requests.length === 0 && <Empty text="No hay solicitudes." />}
        {data?.requests.map(r => <Card key={r.id}>
          <Text style={heading}>{r.applicant}</Text>
          <RequestSummary item={r} />
          {!r.answeredAt && <>
            <Button tone="ghost" label={selected === r.id ? 'Cerrar' : 'Gestionar'} onPress={() => setSelected(selected === r.id ? '' : r.id)} />
            {selected === r.id && <Review key={r.state} row={r} {...actions} />}
          </>}
        </Card>)}
      </>}
      {tab === 'Versiones' && <>
        <Empty text="Textos archivados desde la habilitación del historial." />
        {data?.editions.map(doc => <Card key={doc.version}>
          <Text style={{ color: colors.ink }}>{timestamp(doc.archivedAt)}</Text>
          <EditionLink admin version={doc.version} />
        </Card>)}
      </>}
      {tab === 'Conservación' && data?.retention.map(row => <Card key={row.area}>
        <Text style={heading}>{labels.areas[row.area]}</Text>
        <Text style={{ color: colors.ink }}>{row.policy}</Text>
        {!!row.evidence && <Text style={{ color: colors.ink }}>Último control · {row.evidence}</Text>}
        <Text style={{ color: row.due ? colors.pulse : colors.deep }}>
          {row.due ? 'Revisión pendiente' : 'Próxima revisión'} {row.nextReview && dateLabel(row.nextReview)}
        </Text>
        <Button tone="ghost" label={selected === row.area ? 'Cancelar' : 'Registrar revisión'}
          onPress={() => setSelected(selected === row.area ? '' : row.area)} />
        {selected === row.area && <Retention row={row} {...actions} />}
      </Card>)}
    </Screen>
  );
}

type Actions = { busy: boolean; error: string; save: (work: () => Promise<void>) => Promise<void> };

function Intake({ save, busy, error }: Actions) {
  const [kind, setKind] = useState(PrivacyRequestKind.Access);
  const [origin, setOrigin] = useState(PrivacyOrigin.Reception);
  const [applicant, setApplicant] = useState('');
  const [received, setReceived] = useState('');
  const [detail, setDetail] = useState('');
  return <Card>
    <Field label="Solicitante y referencia interna" maxLength={180} value={applicant} onChangeText={setApplicant} />
    {[PrivacyOrigin.Reception, PrivacyOrigin.Email].map(o =>
      <Choice key={o} label={labels.origins[o]} selected={o === origin} onPress={() => setOrigin(o)} />)}
    <Field label="Recibida el (por defecto hoy)" placeholder="AAAA-MM-DD" maxLength={10} value={received} onChangeText={setReceived} />
    <RequestFields kind={kind} onKind={setKind} detail={detail} onDetail={setDetail} />
    <ErrorText text={error} />
    <Button label="Registrar" disabled={busy || !applicant.trim() || !detail.trim()}
      onPress={() => save(() => api.deskRequest({ kind, origin, applicant, received: received || null, detail }))} />
  </Card>;
}

function Review({ row, busy, error, save }: Actions & { row: PrivacyRequestDto }) {
  const [verified, setVerified] = useState(false);
  const [response, setResponse] = useState('');
  const router = useRouter();
  const send = (state: State) => save(() => api.reviewPrivacyRequest({ id: row.id, state, identityVerified: verified, response }));
  return <>
    {row.state === State.Pending ? <>
      <Empty text="Verifiqué la identidad del solicitante o su representación." />
      <Switch accessibilityLabel="Identidad verificada" value={verified} onValueChange={setVerified} />
      <Button label="Iniciar revisión" disabled={!verified || busy} onPress={() => send(State.Reviewing)} />
    </> : <>
      <Empty text="Identidad verificada. Realizá el trámite antes de resolver. Podés corregir la ficha desde Pacientes." />
      <Button label={row.linkedPatientId ? 'Abrir ficha vinculada' : 'Buscar en Pacientes'} tone="ghost"
        onPress={() => router.push({ pathname: '/(tabs)/pacientes', params: { patientId: row.linkedPatientId ?? '' } })} />
    </>}
    <Empty text="La respuesta se publica en la cuenta. Para pedidos externos, entregala por el canal verificado. Omití información de salud." />
    <Field label="Respuesta o motivo de rechazo" value={response} onChangeText={setResponse} multiline maxLength={1000} />
    <ErrorText text={error} />
    {row.state === State.Reviewing && <Button label="Marcar como resuelta" disabled={!response.trim() || busy} onPress={() => send(State.Resolved)} />}
    <Button label="Rechazar con motivo" tone="pulse" disabled={!response.trim() || busy} onPress={() => send(State.Rejected)} />
  </>;
}

function Retention({ row, busy, error, save }: Actions & { row: RetentionDto }) {
  const [evidence, setEvidence] = useState('');
  const [nextReview, setNextReview] = useState('');
  return <>
    <Empty text="Registrar el control no elimina datos." />
    <Field label="Medida tomada y referencia de evidencia" value={evidence} onChangeText={setEvidence} multiline maxLength={600} />
    <Field label="Próxima revisión" placeholder="AAAA-MM-DD" maxLength={10} value={nextReview} onChangeText={setNextReview} />
    <ErrorText text={error} />
    <Button label="Guardar revisión" disabled={busy || !evidence.trim() || !nextReview}
      onPress={() => save(() => api.reviewRetention({ area: row.area, evidence, nextReview }))} />
  </>;
}
