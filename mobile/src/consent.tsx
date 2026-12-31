import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { api, type PrivacyNotice } from './api';
import { colors, type } from './theme';

export const patientConsentLabel = 'Leí el aviso de privacidad y acepto que el consultorio use mis datos para darme turnos y atenderme.';
export const staffConsentLabel = 'Le conté al paciente el aviso de privacidad y aceptó que carguemos sus datos.';

export function usePrivacyNotice(onError?: (message: string) => void) {
  const [notice, setNotice] = useState<PrivacyNotice | null>(null);
  useEffect(() => {
    api.privacyNotice().then(setNotice).catch(() => {
      setNotice(null);
      onError?.('No pudimos cargar el aviso de privacidad. Volvé a intentarlo más tarde.');
    });
  }, [onError]);
  return notice;
}

// A box to agree to the privacy notice, with a link that opens the full text.
export function Consent({
  notice,
  accepted,
  onChange,
  label = patientConsentLabel,
  hideLink = false,
}: {
  notice: PrivacyNotice | null;
  accepted: boolean;
  onChange: (value: boolean) => void;
  label?: string;
  hideLink?: boolean;
}) {
  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityLabel={label}
        accessibilityState={{ checked: accepted, disabled: !notice }}
        disabled={!notice}
        onPress={() => onChange(!accepted)}
        style={[styles.box, accepted && styles.boxOn]}
      >
        {accepted ? <Text style={styles.tick}>✓</Text> : null}
      </Pressable>
      <View style={{ flex: 1, gap: 4 }}>
        <Text style={styles.text} onPress={() => notice && onChange(!accepted)}>{label}</Text>
        {!hideLink && <PrivacyInfo notice={notice} linkOnly />}
      </View>
    </View>
  );
}

export function PhoneHint({ staff = false }: { staff?: boolean }) {
  return (
    <Text style={styles.text}>
      {staff ? 'Para que el consultorio pueda comunicarse con vos por temas de trabajo.'
        : 'Administración necesita este número para confirmar turnos y avisar si se reprograman o cancelan. Sin publicidad.'}
    </Text>
  );
}

export function PrivacyInfo({ notice, linkOnly = false }: { notice: PrivacyNotice | null; linkOnly?: boolean }) {
  const [reading, setReading] = useState(false);
  return (
    <View style={{ gap: 4 }}>
      {!linkOnly && <Text style={styles.text}>{notice?.phoneSummary}</Text>}
      <Text accessibilityRole="link" style={styles.link} disabled={!notice} onPress={() => setReading(true)}>Leer el aviso de privacidad</Text>
      <Modal visible={reading && !!notice} animationType="slide" onRequestClose={() => setReading(false)}>
        <ScrollView contentContainerStyle={styles.sheet}>
          <Text style={styles.title}>Aviso de privacidad</Text>
          {notice?.sections.map((section) => (
            <View key={section.title} style={{ gap: 4 }}>
              <Text style={styles.heading}>{section.title}</Text>
              <Text style={styles.text}>{section.body}</Text>
            </View>
          ))}
          <Text style={styles.version}>{notice ? `${notice.clinic} · versión ${notice.version}` : ''}</Text>
          <Text accessibilityRole="button" style={styles.link} onPress={() => setReading(false)}>Cerrar</Text>
        </ScrollView>
      </Modal>
    </View>
  );
}

export function Terms({ notice }: { notice: PrivacyNotice | null }) {
  const [reading, setReading] = useState(false);
  return <>
    <Text accessibilityRole="link" style={styles.link} disabled={!notice} onPress={() => setReading(true)}>Leer los términos y condiciones de uso</Text>
    <Modal visible={reading && !!notice} animationType="slide" onRequestClose={() => setReading(false)}>
      <ScrollView contentContainerStyle={styles.sheet}>
        <Text style={styles.title}>Términos y condiciones</Text>
        <Text style={styles.text}>{notice?.terms}</Text>
        <Text style={styles.version}>{notice?.clinic} · versión {notice?.termsVersion}</Text>
        <Text accessibilityRole="button" style={styles.link} onPress={() => setReading(false)}>Cerrar</Text>
      </ScrollView>
    </Modal>
  </>;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  box: { width: 26, height: 26, borderRadius: 4, borderWidth: 2, borderColor: colors.clinic, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.input },
  boxOn: { backgroundColor: colors.clinic },
  tick: { color: colors.onAccent, fontFamily: type.sansBold, fontSize: 16, lineHeight: 18 },
  text: { fontFamily: type.sans, fontSize: 15, lineHeight: 21, color: colors.ink },
  link: { fontFamily: type.sansBold, fontSize: 15, color: colors.clinic, textDecorationLine: 'underline' },
  sheet: { padding: 20, paddingTop: 48, gap: 16, backgroundColor: colors.paper },
  title: { fontFamily: type.serif, fontSize: 28, lineHeight: 32, color: colors.deep },
  heading: { fontFamily: type.sansBold, fontSize: 16, color: colors.deep },
  version: { fontFamily: type.sans, fontSize: 13, color: colors.ink },
});
