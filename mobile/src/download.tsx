import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useState } from 'react';
import { Platform, Text } from 'react-native';
import { fetchResponse } from './api';
import { colors } from './theme';
import { Button, ErrorText } from './ui';

const extensions: Record<string, string> = {
  'application/pdf': 'pdf', 'application/json': 'json', 'image/jpeg': 'jpg', 'image/png': 'png',
};

async function download(path: string, name: string) {
  const response = await fetchResponse(path);
  const mime = response.headers.get('content-type')?.split(';')[0] ?? '';
  if (!extensions[mime]) throw new Error('El formato del archivo no es compatible.');
  const filename = `${name}-${Date.now()}.${extensions[mime]}`;
  if (Platform.OS === 'web') {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(await response.blob());
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    return;
  }

  const bytes = new Uint8Array(await response.arrayBuffer());
  if (Platform.OS === 'android') {
    const folder = await Directory.pickDirectoryAsync();
    const file = folder.createFile(filename, mime);
    file.write(bytes);
    return;
  }

  if (!(await Sharing.isAvailableAsync())) throw new Error('No hay opciones para guardar archivos en este dispositivo.');
  const file = new File(Paths.cache, filename);
  try {
    file.create();
    file.write(bytes);
    await Sharing.shareAsync(file.uri, { mimeType: mime });
  } finally {
    if (file.exists) file.delete();
  }
}

export function Download({ label, path, name }: { label: string; path: string; name: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  async function save() {
    setError('');
    setSaved(false);
    setBusy(true);
    try {
      await download(path, name);
      setSaved(Platform.OS === 'android');
    } catch (e) {
      if (!(e instanceof Error && /cancel/i.test(e.message)))
        setError(e instanceof Error ? e.message : 'No se pudo descargar el archivo.');
    } finally {
      setBusy(false);
    }
  }
  return <>
    <Button label={busy ? 'Preparando archivo…' : label} disabled={busy} tone="ghost" onPress={save} />
    {saved && <Text style={{ color: colors.deep }}>Archivo guardado.</Text>}
    <ErrorText text={error} />
  </>;
}
