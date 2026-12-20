import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { passwordIssue } from '../src/account';
import { ApiError, changeTemporaryPassword, login } from '../src/api';
import { AuthFrom, LoginAccount } from '../src/status';
import { Button, ErrorText, Field, Screen } from '../src/ui';

// The API answers 409 only when the password opens both the staff and the patient account of one document.
const AccountChoice = 409;

export default function Ingreso() {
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
        const result = await login(documentNumber.trim(), password, account);
        if ('temporary' in result) {
          setTemporary(result.token);
          setChoosing(false);
          setPassword('');
          return;
        }
      }
      router.replace(params.desde === AuthFrom.Solicitud ? '/(tabs)/turnos' : '/(tabs)/panel');
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === AccountChoice) setChoosing(true);
      setError(reason instanceof Error ? reason.message : 'No se pudo ingresar.');
    } finally {
      setBusy(false);
    }
  }

  if (temporary) {
    return (
      <Screen title="Cambiá tu clave temporal" subtitle="Elegí una contraseña personal para continuar.">
        <Field label="Nueva contraseña" secureTextEntry value={password} onChangeText={setPassword} />
        <Field label="Confirmar contraseña" secureTextEntry value={repeat} onChangeText={setRepeat} />
        <ErrorText text={error} />
        <Button label="Guardar y entrar" disabled={busy} onPress={() => void submit()} />
        <Button label="Volver al ingreso" tone="ghost" disabled={busy} onPress={() => {
          setTemporary(''); setRepeat(''); setPassword(''); setError('');
        }} />
      </Screen>
    );
  }

  if (choosing) {
    return (
      <Screen title="Ingreso" subtitle={error}>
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
      </Screen>
    );
  }

  return (
    <Screen title="Ingreso" subtitle="Entrá con el documento de tu cuenta.">
      <Field label="Documento" autoCapitalize="none" value={documentNumber} onChangeText={setDocumentNumber} />
      <Field label="Contraseña" secureTextEntry value={password} onChangeText={setPassword} />
      <ErrorText text={error} />
      <Button label={busy ? 'Entrando…' : 'Entrar'} disabled={busy} onPress={() => void submit()} />
    </Screen>
  );
}
