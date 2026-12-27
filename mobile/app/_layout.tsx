import 'react-native-gesture-handler';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { api } from '../src/api';
import { Button } from '../src/ui';
import { SourceSans3_400Regular, SourceSans3_700Bold } from '@expo-google-fonts/source-sans-3';
import { SourceSerif4_600SemiBold } from '@expo-google-fonts/source-serif-4';
import { AuthLabel } from '../src/status';
import { sessionStore } from '../src/session';
import { colors, type } from '../src/theme';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [fonts] = useFonts({
    [type.serif]: SourceSerif4_600SemiBold,
    [type.sans]: SourceSans3_400Regular,
    [type.sansBold]: SourceSans3_700Bold,
  });

  const [enabled, setEnabled] = useState(false);
  const [checking, setChecking] = useState(true);
  const [failed, setFailed] = useState(false);

  async function check() {
    setChecking(true);
    try {
      const clinic = await api.clinic();
      setFailed(false);
      if (clinic.setupRequired === false) {
        await sessionStore.hydrate();
        setEnabled(true);
      }
    } catch {
      setFailed(true);
    } finally {
      setChecking(false);
    }
  }

  useEffect(() => {
    void check();
  }, []);

  useEffect(() => {
    if (fonts) void SplashScreen.hideAsync();
  }, [fonts]);

  if (!fonts) return null;
  if (!enabled) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.paper, padding: 28, gap: 20, justifyContent: 'center' }}>
        <Text accessibilityRole="header" style={{ fontFamily: type.sansBold, color: colors.deep, fontSize: 24 }}>
          {checking ? 'Comprobando disponibilidad…' : failed ? 'No pudimos conectar con el consultorio' : 'El consultorio todavía no está habilitado'}
        </Text>
        {!checking && (
          <>
            <Text style={{ fontFamily: type.sans, fontSize: 17, color: colors.ink }}>
              {failed ? 'Revisá tu conexión y volvé a intentarlo.' : 'El equipo de administración está completando la configuración inicial. Volvé a intentarlo más tarde.'}
            </Text>
            <Button label="Reintentar" onPress={() => void check()} />
          </>
        )}
      </View>
    );
  }

  return (
    <>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.paper },
          headerTintColor: colors.deep,
          headerTitleStyle: { fontFamily: type.sansBold },
          headerShadowVisible: false,
          contentStyle: { backgroundColor: colors.paper },
        }}
      >
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="ingreso" options={{ title: AuthLabel.SignIn }} />
        <Stack.Screen name="registro" options={{ title: AuthLabel.CreatePatient }} />
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      </Stack>
    </>
  );
}
