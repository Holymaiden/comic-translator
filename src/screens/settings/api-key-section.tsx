import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

import { Button } from '@/components/button';
import { TextField } from '@/components/text-field';
import { useApiKey, useSaveApiKey } from '@/features/translator/api-key';
import { checkKey, GeminiError } from '@/features/translator/gemini';
import { useSettings } from '@/stores/settings';

function reason(error: Error) {
  if (!(error instanceof GeminiError)) return 'Tidak bisa terhubung. Periksa koneksi internet.';
  if (error.kind === 'model') return 'Kunci diterima, tetapi model tidak ditemukan.';
  if (error.kind === 'key') return 'Kunci ditolak. Salin ulang dari Google AI Studio.';
  return 'Gemini sedang tidak bisa dihubungi. Coba lagi nanti.';
}

export function ApiKeySection() {
  const saved = useApiKey();
  const save = useSaveApiKey();
  const model = useSettings((s) => s.model);
  const [draft, setDraft] = useState<string>();
  const [field, setField] = useState(0);
  const value = draft ?? saved.data ?? '';

  const test = useMutation({
    mutationFn: async () => checkKey(await save.mutateAsync(value), model),
  });

  if (saved.isPending) return <ActivityIndicator accessibilityLabel="Membaca kunci tersimpan" />;

  return (
    <View className="gap-3">
      <TextField
        label="Kunci Gemini API"
        placeholder="Tempel kunci di sini"
        secureTextEntry
        key={field}
        defaultValue={value}
        onChangeText={(text) => {
          setDraft(text);
          test.reset();
        }}
        hint="Dibuat di aistudio.google.com. Disimpan terenkripsi di perangkat ini."
        error={saved.isError || save.isError ? 'Penyimpanan aman tidak bisa dibuka.' : test.error ? reason(test.error) : ''}
      />
      {test.isSuccess ? (
        <Text accessibilityLiveRegion="polite" className="text-sm font-semibold text-ink">
          Kunci tersimpan dan berfungsi.
        </Text>
      ) : null}
      <Button label="Simpan dan uji kunci" busy={test.isPending} disabled={!value.trim()} onPress={() => test.mutate()} />
      {saved.data ? (
        <Button
          label="Hapus kunci"
          variant="secondary"
          onPress={() => {
            setDraft('');
            setField((n) => n + 1);
            test.reset();
            save.mutate('');
          }}
        />
      ) : null}
    </View>
  );
}
