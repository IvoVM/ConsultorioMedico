import { useFocusEffect } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { useCallback, useState } from 'react';
import { Image } from 'react-native';
import { api, fetchResponse, type SignatureStamp } from '../../src/api';
import { Button, Card, Empty, ErrorText, Field, Screen } from '../../src/ui';

async function signatureImage() {
  const response = await fetchResponse('/api/historia/mi-firma/imagen');
  const blob = await response.blob();
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('No se pudo leer la firma.'));
    reader.readAsDataURL(blob);
  });
}

export default function Firma() {
  const [stamp, setStamp] = useState<SignatureStamp>();
  const [image, setImage] = useState('');
  const [preview, setPreview] = useState('');
  const [password, setPassword] = useState('');
  const [remove, setRemove] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  function reset() {
    setRemove(false);
    setPassword('');
    setPreview('');
  }

  useFocusEffect(useCallback(() => {
    let active = true;
    setError('');
    setSaved(false);
    api.signature().then(async data => {
      if (!active) return;
      setStamp(data);
      const uri = data.hasImage ? await signatureImage() : '';
      if (active) setImage(uri);
    }).catch(e => { if (active) setError(e.message); });
    return () => { active = false; reset(); setImage(''); };
  }, []));

  async function choose() {
    setBusy(true);
    setSaved(false);
    setError('');
    try {
      const picker = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'] });
      if (picker.canceled) return;
      const { uri, width, height } = picker.assets[0];
      const scale = Math.min(1, 1200 / width, 600 / height);
      const photo = await ImageManipulator.manipulate(uri).resize({ width: Math.round(width * scale) }).renderAsync();
      const jpeg = await photo.saveAsync({ format: SaveFormat.JPEG, compress: 0.82, base64: true });
      if (!jpeg.base64 || jpeg.base64.length > 409600) throw new Error('Elegí una imagen de firma más liviana.');
      setPreview(jpeg.base64);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo preparar la firma.');
    } finally { setBusy(false); }
  }

  async function save() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      setStamp(remove ? await api.removeSignature() : await api.saveSignature(preview, password));
      setImage(remove ? '' : 'data:image/jpeg;base64,' + preview);
      reset();
      setSaved(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo actualizar la firma.');
    } finally { setBusy(false); setPassword(''); }
  }

  return <Screen title="Firma y sello" subtitle="Esta imagen acompaña las próximas firmas. Los folios anteriores conservan su firma original.">
    <ErrorText text={error} />
    {stamp && <Card>
      <Empty text={[stamp.name, stamp.specialty, stamp.license].filter(Boolean).join(' · ')} />
      {!!(preview || image) && <Image source={{ uri: preview ? 'data:image/jpeg;base64,' + preview : image }}
        resizeMode="contain" style={{ width: '100%', height: 150 }} accessibilityLabel="Vista previa de la firma" />}
      {preview || remove ? <>
        {!remove && <Field label="Contraseña actual" value={password} secureTextEntry onChangeText={setPassword} />}
        <Button label={remove ? 'Confirmar eliminación' : 'Guardar firma'} disabled={busy || (!remove && !password)} onPress={save} />
        <Button label="Cancelar" disabled={busy} tone="ghost" onPress={reset} />
      </> : <>
        <Button label={stamp.hasImage ? 'Reemplazar firma' : 'Elegir imagen de firma'} disabled={busy} onPress={choose} />
        {stamp.hasImage && <Button label="Quitar firma" tone="ghost" disabled={busy} onPress={() => { setRemove(true); setSaved(false); }} />}
      </>}
      {saved && <Empty text="Firma actualizada." />}
    </Card>}
  </Screen>;
}
