import 'react-native-gesture-handler';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { ClinicContext } from '../src/clinic';
import { api, type Clinic } from '../src/api';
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

  const [clinic, setClinic] = useState<Clinic>();
  const [checking, setChecking] = useState(true);

  async function check() {
    setChecking(true);
    try {
      const clinic = await api.clinic();
      if (!sessionStore.isReady()) await sessionStore.hydrate();
      setClinic(clinic);
    } catch {
      setClinic(undefined);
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
  if (!clinic) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.paper, padding: 28, gap: 20, justifyContent: 'center' }}>
        <Text accessibilityRole="header" style={{ fontFamily: type.sansBold, color: colors.deep, fontSize: 24 }}>
          {checking ? 'Comprobando disponibilidad…' : 'No pudimos conectar con el consultorio'}
        </Text>
        {!checking && (
          <>
            <Text style={{ fontFamily: type.sans, fontSize: 17, color: colors.ink }}>
              Revisá tu conexión y volvé a intentarlo.
            </Text>
            <Button label="Reintentar" onPress={() => void check()} />
          </>
        )}
      </View>
    );
  }

  return (
    <ClinicContext.Provider value={{ clinic, reload: check }}>
      <StatusBar style="dark" />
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
        <Stack.Protected guard={!clinic.setupRequired}>
          <Stack.Screen name="reservar" options={{ title: 'Reservar turno' }} />
          <Stack.Screen name="recuperar" options={{ title: AuthLabel.Recover }} />
          <Stack.Screen name="registro" options={{ title: AuthLabel.CreatePatient }} />
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        </Stack.Protected>
      </Stack>
    </ClinicContext.Provider>
  );
}
