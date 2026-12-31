import { AccessibilityInfo, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useEffect, useState, type ReactNode } from 'react';
import { colors, type } from './theme';

const Press = Animated.createAnimatedComponent(Pressable);

let reduceMotion = false;
AccessibilityInfo.isReduceMotionEnabled().then((value) => {
  reduceMotion = value;
});

export function Screen({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  return (
    <ScrollView automaticallyAdjustKeyboardInsets style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Text style={styles.title}>{title}</Text>
      {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      <View style={styles.body}>{children}</View>
    </ScrollView>
  );
}

export function Button({
  label,
  onPress,
  tone = 'clinic',
  disabled,
}: {
  label: string;
  onPress: () => void;
  tone?: 'clinic' | 'ghost' | 'pulse';
  disabled?: boolean;
}) {
  const scale = useSharedValue(1);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <Press
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      onPressIn={() => {
        if (!reduceMotion) scale.value = withSpring(0.97, { damping: 18, stiffness: 280 });
      }}
      onPressOut={() => {
        scale.value = withSpring(1, { damping: 16, stiffness: 220 });
      }}
      style={[styles.button, tone === 'ghost' && styles.ghost, tone === 'pulse' && styles.pulse, disabled && styles.disabled, animated]}
    >
      <Text style={[styles.buttonText, tone === 'ghost' && styles.ghostText]}>{label}</Text>
    </Press>
  );
}

export function Field({ label, style, ...props }: { label: string } & TextInputProps) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput placeholderTextColor={colors.muted} style={[styles.input, style]} {...props} />
    </View>
  );
}

export function Card({ children, onPress }: { children: ReactNode; onPress?: () => void }) {
  if (!onPress) return <View style={styles.card}>{children}</View>;
  return (
    <Pressable onPress={onPress} style={styles.card}>
      {children}
    </Pressable>
  );
}

export function Empty({ text }: { text: string }) {
  return <Text style={styles.empty}>{text}</Text>;
}

export function ErrorText({ text }: { text: string }) {
  return text ? <Text style={styles.error}>{text}</Text> : null;
}

export function Option({
  title,
  detail,
  selected,
  onPress,
}: {
  title: string;
  detail?: string;
  selected?: boolean;
  onPress: () => void;
}) {
  const scale = useSharedValue(1);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <Press
      accessibilityRole="button"
      onPress={onPress}
      onPressIn={() => {
        if (!reduceMotion) scale.value = withSpring(0.98, { damping: 18, stiffness: 280 });
      }}
      onPressOut={() => {
        scale.value = withSpring(1, { damping: 16, stiffness: 220 });
      }}
      style={[styles.option, selected && styles.optionOn, animated]}
    >
      <Text style={[styles.optionTitle, selected && styles.optionTitleOn]}>{title}</Text>
      {detail ? <Text style={[styles.optionDetail, selected && styles.optionDetailOn]}>{detail}</Text> : null}
    </Press>
  );
}

export function Choice({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  const scale = useSharedValue(1);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <Press
      onPress={onPress}
      onPressIn={() => {
        if (!reduceMotion) scale.value = withSpring(0.96, { damping: 18, stiffness: 320 });
      }}
      onPressOut={() => {
        scale.value = withSpring(selected ? 1.02 : 1, { damping: 14, stiffness: 240 });
      }}
      style={[styles.choice, selected && styles.choiceOn, animated]}
    >
      <Text style={[styles.choiceText, selected && styles.choiceTextOn]}>{label}</Text>
    </Press>
  );
}

export function useLoad(task: () => Promise<void>, deps: unknown[] = []) {
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let alive = true;
    setLoading(true);
    task()
      .then(() => {
        if (alive) setError('');
      })
      .catch((reason: unknown) => {
        if (alive) setError(reason instanceof Error ? reason.message : 'No se pudo completar la operación.');
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return { error, setError, loading, setLoading };
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  content: { padding: 20, paddingBottom: 40, gap: 8 },
  title: { fontFamily: type.serif, fontSize: 32, color: colors.deep, lineHeight: 36 },
  subtitle: { fontFamily: type.sans, fontSize: 16, color: colors.ink, lineHeight: 22 },
  body: { gap: 12, marginTop: 12 },
  button: { minHeight: 48, borderRadius: 9, backgroundColor: colors.clinic, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  ghost: { backgroundColor: 'transparent', borderWidth: 1, borderColor: colors.rule },
  pulse: { backgroundColor: colors.pulse },
  disabled: { opacity: 0.5 },
  buttonText: { textAlign: 'center', fontFamily: type.sansBold, color: colors.onAccent, fontSize: 16 },
  ghostText: { color: colors.deep },
  field: { gap: 6 },
  label: { fontFamily: type.sansBold, color: colors.ink, fontSize: 14 },
  input: {
    minHeight: 48,
    borderRadius: 9,
    backgroundColor: colors.input,
    paddingHorizontal: 12,
    fontFamily: type.sans,
    fontSize: 16,
    color: colors.ink,
    borderWidth: 1,
    borderColor: colors.outline,
  },
  card: { backgroundColor: colors.surface, borderRadius: 12, padding: 14, gap: 9, borderWidth: 1, borderColor: colors.rule },
  empty: { fontFamily: type.sans, color: colors.ink, fontSize: 16, lineHeight: 22 },
  error: { fontFamily: type.sans, color: colors.pulse, fontSize: 15, lineHeight: 21 },
  option: {
    minHeight: 72,
    borderRadius: 9,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.rule,
    paddingHorizontal: 16,
    paddingVertical: 14,
    justifyContent: 'center',
    gap: 2,
  },
  optionOn: { backgroundColor: colors.clinic, borderColor: colors.clinic },
  optionTitle: { fontFamily: type.sansBold, fontSize: 18, lineHeight: 24, color: colors.ink },
  optionTitleOn: { color: colors.onAccent },
  optionDetail: { fontFamily: type.sans, fontSize: 15, lineHeight: 20, color: colors.ink },
  optionDetailOn: { color: colors.onAccent },
  choice: { minHeight: 48, paddingVertical: 12, paddingHorizontal: 16, borderRadius: 9, backgroundColor: colors.mist, justifyContent: 'center' },
  choiceOn: { backgroundColor: colors.clinic },
  choiceText: { fontFamily: type.sansBold, color: colors.ink, fontSize: 16 },
  choiceTextOn: { color: colors.onAccent },
});
