import { useClinic } from '../src/clinic';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Text } from 'react-native';
import { passwordIssue } from '../src/account';
import { ApiError, changeTemporaryPassword, login } from '../src/api';
import { AuthFrom, AuthLabel, LoginAccount } from '../src/status';
import { Button, ErrorText } from '../src/ui';
import { AuthField, AuthScreen, PasswordRules, styles, LoginHelp } from '../src/auth';

// The API answers 409 only when the password opens both the staff and the patient account of one document.
const AccountChoice = 409;

export default function Ingreso() {
  const { clinic } = useClinic();
  const router = useRouter();
  const params = useLocalSearchParams<{ desde?: string }>();
  const [documentNumber, setDocumentNumber] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [temporary, setTemporary] = useState('');
  const [repeat, setRepeat] = useState('');
  const [choosing, setChoosing] = useState(false);

  async function submit(account?: LoginAccount) {
    setBusy(true);
    setError('');
    try {
      if (temporary) {
        const issue = passwordIssue(password);
        if (issue) throw new Error(issue);
        if (password !== repeat) throw new Error('Las contraseñas no coinciden.');
        await changeTemporaryPassword(temporary, password);
      } else {
        const result = await login(documentNumber.trim(), password, clinic.setupRequired ? LoginAccount.Staff : account);
        if ('temporary' in result) {
          setTemporary(result.token);
          setChoosing(false);
          setPassword('');
          return;
        }
      }
      router.replace(clinic.setupRequired ? '/' : params.desde === AuthFrom.Solicitud ? '/(tabs)/turnos' : '/(tabs)/panel');
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === AccountChoice) setChoosing(true);
      setError(reason instanceof Error ? reason.message : 'No se pudo ingresar.');
    } finally {
      setBusy(false);
    }
  }

  if (temporary) {
    return (
      <AuthScreen key="temporary" title="Nueva contraseña" subtitle="Tu clave es temporal. Elegí una contraseña personal para continuar.">
        <AuthField label="Contraseña nueva" autoComplete="new-password" secureTextEntry value={password} onChangeText={setPassword} />
        <AuthField label="Confirmar contraseña" autoComplete="new-password" secureTextEntry value={repeat} onChangeText={setRepeat} />
        <PasswordRules password={password} confirm={repeat} />
        <ErrorText text={error} />
        <Button label="Guardar contraseña" disabled={busy || !!passwordIssue(password) || password !== repeat} onPress={() => void submit()} />
        <Button label="Volver al ingreso" tone="ghost" disabled={busy} onPress={() => {
          setTemporary(''); setRepeat(''); setPassword(''); setError('');
        }} />
      </AuthScreen>
    );
  }

  if (choosing) {
    return (
      <AuthScreen key="choice" title="Elegí tu cuenta" subtitle={error}>
        <Button label="Equipo del consultorio" disabled={busy} onPress={() => void submit(LoginAccount.Staff)} />
        <Button label="Paciente" tone="ghost" disabled={busy} onPress={() => void submit(LoginAccount.Patient)} />
        <Button
          label="Usar otro documento"
          tone="ghost"
          disabled={busy}
          onPress={() => {
            setChoosing(false);
            setError('');
            setPassword('');
          }}
        />
      </AuthScreen>
    );
  }

  return (
    <AuthScreen key="login" title={AuthLabel.SignIn} subtitle="Ingresá con tu documento y contraseña.">
      <AuthField label="Documento" autoComplete="username" placeholder="Número de documento" value={documentNumber} onChangeText={(value) => { setError(''); setDocumentNumber(value); }} />
      <AuthField label="Contraseña" autoComplete="current-password" secureTextEntry placeholder="Tu contraseña" value={password} onChangeText={(value) => { setError(''); setPassword(value); }} />
      {!clinic.setupRequired && <LoginHelp />}
      <ErrorText text={error} />
      <Button label={busy ? 'Entrando…' : AuthLabel.SignIn} disabled={busy} onPress={() => void submit()} />
      {!clinic.setupRequired && <>
        <Text style={styles.prompt}>¿Todavía no tenés cuenta?</Text>
      <Button label={AuthLabel.CreatePatient} tone="ghost" disabled={busy}
        onPress={() => router.replace({ pathname: '/registro', params: { desde: params.desde ?? '' } })} />
      <Button label={AuthLabel.Guest} tone="ghost" disabled={busy} onPress={() => router.push('/reservar')} />
      </>}
    </AuthScreen>
  );
}
