import { Stack, useRouter } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { passwordRules } from './account';
import { AuthLabel } from './status';
import { api } from './api';
import { colors, type } from './theme';

export function AuthScreen({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  const [clinic, setClinic] = useState('Consultorio');

  useEffect(() => {
    api.clinic().then((profile) => setClinic(profile.name || 'Consultorio')).catch(() => undefined);
  }, []);

  return (
    <>
      <Stack.Screen options={{ title: clinic, headerTitleAlign: 'center' }} />
      <ScrollView automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled" contentContainerStyle={styles.page}>
        <View style={styles.card}>
          <View style={styles.heading}>
            <Text accessibilityRole="header" style={styles.title}>{title}</Text>
            <Text style={styles.subtitle}>{subtitle}</Text>
          </View>
          {children}
        </View>
      </ScrollView>
    </>
  );
}

export function AuthField({ label, secureTextEntry, ...props }: TextInputProps & { label: string }) {
  const [visible, setVisible] = useState(false);
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <View style={[styles.control, focused && styles.focus]}>
        <TextInput
          autoCapitalize="none"
          autoCorrect={false}
          placeholderTextColor={colors.muted}
          {...props}
          accessibilityLabel={label}
          secureTextEntry={secureTextEntry && !visible}
          onFocus={() => setFocused(true)}
          onBlur={(e) => { setFocused(false); props.onBlur?.(e); }}
          style={styles.input}
        />
        {secureTextEntry && (
          <Pressable accessibilityRole="button" accessibilityLabel={(visible ? 'Ocultar ' : 'Mostrar ') + label.toLowerCase()}
            onPress={() => setVisible(!visible)} style={styles.toggle}>
            <Text style={styles.link}>{visible ? 'Ocultar' : 'Mostrar'}</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

export function PasswordRules({ password, confirm }: { password: string; confirm: string }) {
  return (
    <View style={styles.rules}>
      {passwordRules.map(({ label, test }) => {
        const met = test(password);
        return (
          <Text key={label} style={[styles.rule, met && styles.met]} accessibilityLabel={label + (met ? ', cumplido' : ', pendiente')}>
            {met ? '✓' : '○'}  {label}
          </Text>
        );
      })}
      {!!confirm && (
        <Text accessibilityLiveRegion="polite" style={confirm === password ? styles.met : styles.warning}>
          {confirm === password ? 'Las contraseñas coinciden.' : 'Las contraseñas no coinciden.'}
        </Text>
      )}
    </View>
  );
}

export function LoginHelp() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  return (
    <View>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)} style={styles.help}>
        <Text style={styles.link}>¿Olvidaste tu contraseña?</Text>
      </Pressable>
      {open && (
        <View style={{ gap: 8 }}>
          <Text accessibilityRole="link" style={styles.link} onPress={() => router.push('/recuperar')}>Recuperar por correo electrónico</Text>
          <Text style={styles.note}>{AuthLabel.RecoveryHelp}</Text>
        </View>
      )}
    </View>
  );
}

export const styles = StyleSheet.create({
  page: { padding: 16, paddingBottom: 48, alignItems: 'center' },
  card: { width: '100%', maxWidth: 520, gap: 16, padding: 20, backgroundColor: colors.surface, borderRadius: 22, borderColor: colors.rule, borderWidth: 1 },
  heading: { gap: 6, marginBottom: 6 },
  title: { fontFamily: type.sansBold, color: colors.deep, fontSize: 32, lineHeight: 36, letterSpacing: -0.9 },
  subtitle: { fontFamily: type.sans, color: colors.ink, fontSize: 17, lineHeight: 23 },
  field: { gap: 6 },
  label: { fontFamily: type.sansBold, color: colors.ink, fontSize: 16 },
  control: { flexDirection: 'row', alignItems: 'center', borderWidth: 1.25, borderColor: colors.outline, backgroundColor: colors.input, borderRadius: 12 },
  focus: { borderColor: colors.clinic, backgroundColor: colors.paper },
  input: { flex: 1, minHeight: 50, paddingHorizontal: 12, fontFamily: type.sans, fontSize: 17, color: colors.ink },
  toggle: { paddingHorizontal: 12, minHeight: 48, justifyContent: 'center' },
  link: { color: colors.clinic, fontFamily: type.sansBold, fontSize: 16 },
  help: { alignSelf: 'flex-end', minHeight: 44, marginVertical: -10, justifyContent: 'center' },
  note: { backgroundColor: colors.wash, padding: 12, color: colors.deep, borderRadius: 12, marginTop: 10, fontSize: 16, fontFamily: type.sans },
  rules: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 6 },
  rule: { minWidth: '50%', color: colors.muted, fontFamily: type.sans, fontSize: 15 },
  met: { color: colors.clinic, fontFamily: type.sansBold, fontSize: 15 },
  warning: { color: colors.pulse, fontFamily: type.sans, fontSize: 15 },
  hint: { color: colors.muted, fontFamily: type.sans, fontSize: 15, marginTop: -10 },
  prompt: { textAlign: 'center', color: colors.ink, fontFamily: type.sans, fontSize: 16 },
  switch: { textAlign: 'center', paddingVertical: 10, color: colors.clinic, fontFamily: type.sansBold, fontSize: 16 },
});
