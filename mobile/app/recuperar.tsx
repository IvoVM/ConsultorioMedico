import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text } from 'react-native';
import { passwordIssue } from '../src/account';
import { requestRecovery, recoverPassword, type RegistrationCode } from '../src/api';
import { AuthField, AuthScreen, PasswordRules, styles } from '../src/auth';
import { AuthLabel } from '../src/status';
import { Button, ErrorText } from '../src/ui';

export default function Recuperar() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [challenge, setChallenge] = useState<RegistrationCode | null>(null);
  const [remaining, setRemaining] = useState(0);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!challenge || done) return;
    const until = Date.now() + challenge.resendAfterSeconds * 1000;
    const timer = setInterval(() => {
      const left = Math.max(0, Math.ceil((until - Date.now()) / 1000));
      setRemaining(left);
      if (!left) clearInterval(timer);
    }, 1000);
    return () => clearInterval(timer);
  }, [challenge, done]);

  async function submit(resend = false) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      if (!challenge || resend) {
        const sent = await requestRecovery(email.trim());
        setChallenge(sent);
        setRemaining(sent.resendAfterSeconds);
        setCode('');
      } else {
        const issue = passwordIssue(password);
        if (issue) return setError(issue);
        if (password !== confirm) return setError('Las contraseñas no coinciden.');
        await recoverPassword({ email: email.trim(), challengeId: challenge.challengeId, code, password });
        setCode(''); setPassword(''); setConfirm(''); setDone(true);
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'No se pudo completar la solicitud.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthScreen title={AuthLabel.Recover}
      subtitle={done ? AuthLabel.RecoveryDone : challenge ? AuthLabel.RecoveryHint : 'Ingresá el correo con el que verificaste tu cuenta de paciente.'}>
      {!done && (
        <>
          <AuthField label={AuthLabel.Email} value={email} onChangeText={setEmail} keyboardType="email-address"
            autoComplete="email" editable={!busy && !challenge} maxLength={254} />
          {challenge && (
            <>
              {challenge.simulated && <Text style={styles.hint}>Demo sin envío real. Buscá el código en la consola de la API.</Text>}
              <AuthField label="Código de 6 dígitos" keyboardType="number-pad" autoComplete="one-time-code" maxLength={6}
                value={code} onChangeText={setCode} />
              <Button label={remaining ? 'Reenviar en ' + remaining + ' s' : 'Reenviar código'} tone="ghost"
                disabled={busy || !!remaining} onPress={() => void submit(true)} />
              <AuthField label="Nueva contraseña" autoComplete="new-password" secureTextEntry value={password} onChangeText={setPassword} />
              <AuthField label="Confirmar contraseña" autoComplete="new-password" secureTextEntry value={confirm} onChangeText={setConfirm} />
              <PasswordRules password={password} confirm={confirm} />
            </>
          )}
          <ErrorText text={error} />
          <Button label={challenge ? 'Guardar contraseña' : AuthLabel.SendEmail}
            disabled={busy || !email.trim() || (!!challenge && code.length !== 6)} onPress={() => void submit()} />
          <Text style={styles.note}>{AuthLabel.RecoveryHelp}</Text>
        </>
      )}
      <Button label={AuthLabel.SignIn} tone="ghost" disabled={busy} onPress={() => router.replace('/ingreso')} />
    </AuthScreen>
  );
}
