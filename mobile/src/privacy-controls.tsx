import { useState } from 'react';
import { Modal, ScrollView, Text, View } from 'react-native';
import { api, clinicZone, type PrivacyNotice } from './api';
import { PrivacyInfo, Terms } from './consent';
import { PrivacyRequestKind, privacyLabels as labels, type PrivacyRequestDto } from './privacy';
import { colors, type } from './theme';
import { Button, Choice, ErrorText, Field } from './ui';

export const heading = { fontFamily: type.sansBold, fontSize: 19, color: colors.deep };
export const timestamp = (at: string) => new Date(at).toLocaleString('es-AR', { timeZone: clinicZone, hour12: false });
export const dateLabel = (day: string) => day.split('-').reverse().join('/');

export function RequestFields({ kind, onKind, detail, onDetail }: {
  kind: PrivacyRequestKind; onKind: (value: PrivacyRequestKind) => void; detail: string; onDetail: (value: string) => void;
}) {
  return <>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
      {Object.values(PrivacyRequestKind).map(k => <Choice key={k} label={labels.kinds[k]} selected={k === kind} onPress={() => onKind(k)} />)}
    </View>
    <Text style={{ color: colors.ink }}>{labels.hint}</Text>
    <Field label="Detalle de la solicitud" value={detail} onChangeText={onDetail} multiline maxLength={1000} />
  </>;
}

export function RequestSummary({ item }: { item: PrivacyRequestDto }) {
  return <>
    <Text style={heading}>{labels.kinds[item.kind]} · {labels.states[item.state]}</Text>
    <Text selectable style={{ color: colors.ink }}>{timestamp(item.submittedAt)} · {labels.origins[item.origin]} · {item.id.slice(0, 8)}</Text>
    <Text style={{ color: colors.ink }}>{item.detail}</Text>
    {item.answeredAt ? <Text style={{ color: colors.deep }}>Respuesta del {timestamp(item.answeredAt)}{'\n'}{item.response}</Text> :
      <Text style={{ color: item.overdue ? colors.pulse : colors.deep }}>{item.overdue ? 'Plazo vencido' : 'Vencimiento estimado'} · {dateLabel(item.due)}</Text>}
  </>;
}

export function EditionLink({ version, admin = false }: { version: string; admin?: boolean }) {
  const [doc, setDoc] = useState<PrivacyNotice>();
  const [error, setError] = useState('');
  async function read() {
    setError('');
    try { setDoc(await (admin ? api.deskEdition(version) : api.privacyEdition(version))); }
    catch (e) { setError(e instanceof Error ? e.message : 'No se pudo leer la versión.'); }
  }
  return <>
    <Text accessibilityRole="link" onPress={read} style={{ color: colors.clinic, textDecorationLine: 'underline' }}>Ver versión {version}</Text>
    <ErrorText text={error} />
    {doc && <Modal animationType="slide" onRequestClose={() => setDoc(undefined)}>
      <ScrollView contentContainerStyle={{ padding: 22, paddingVertical: 54, gap: 18, backgroundColor: colors.paper }}>
        <Text style={heading}>{doc.clinic} · {doc.version}</Text>
        <PrivacyInfo notice={doc} /><Terms notice={doc} />
        <Text style={heading}>Permisos independientes</Text>
        <Text style={{ color: colors.ink }}>{doc.smsConsentText}</Text>
        <Text style={{ color: colors.ink }}>{doc.whatsAppConsentText}</Text>
        <Button label="Cerrar" onPress={() => setDoc(undefined)} />
      </ScrollView>
    </Modal>}
  </>;
}
