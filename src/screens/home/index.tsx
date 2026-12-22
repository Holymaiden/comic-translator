import { Link, router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { TextField } from '@/components/text-field';
import { useApiKey } from '@/features/translator/api-key';
import { hostOf, normalizeAddress } from '@/features/translator/url';
import { useSettings } from '@/stores/settings';

const open = (url: string) => router.push({ pathname: '/reader', params: { url } });

export function HomeScreen() {
  const insets = useSafeAreaInsets();
  const [input, setInput] = useState('');
  const [error, setError] = useState('');
  const recent = useSettings((s) => s.recent);
  const clearRecent = useSettings((s) => s.clearRecent);
  const apiKey = useApiKey();
  const needsKey = useSettings((s) => s.engine !== 'offline');

  const submit = () => {
    const url = normalizeAddress(input);
    if (!url) return setError('Masukkan alamat web, misalnya example.com/bab-1');
    setError('');
    open(url);
  };

  return (
    <ScrollView
      className="flex-1 bg-paper"
      contentContainerClassName="gap-6 p-4"
      contentContainerStyle={{ paddingBottom: insets.bottom + 16 }}
      keyboardShouldPersistTaps="handled">
      {needsKey && apiKey.data === '' ? (
        <View className="gap-3 rounded-lg border border-line bg-surface p-4">
          <Text className="text-base text-ink">
            Terjemahan memakai kunci Gemini API milik Anda. Isi dulu sebelum mulai membaca.
          </Text>
          <Button label="Isi kunci API" variant="secondary" onPress={() => router.push('/settings')} />
        </View>
      ) : null}

      <View className="gap-3">
        <TextField
          label="Alamat halaman komik"
          placeholder="https://"
          keyboardType="url"
          returnKeyType="go"
          onChangeText={setInput}
          onSubmitEditing={submit}
          error={error}
        />
        <Button label="Buka halaman" onPress={submit} />
      </View>

      <View>
        <Text accessibilityRole="header" className="mb-1 text-lg font-bold text-ink">
          Terakhir dibuka
        </Text>
        {recent.length === 0 ? (
          <Text className="text-base text-muted">
            Belum ada. Tempel alamat di atas, atau bagikan halaman dari browser lain ke aplikasi ini.
          </Text>
        ) : (
          <>
            {recent.map((url) => (
              <Pressable
                key={url}
                accessibilityRole="link"
                onPress={() => open(url)}
                className="min-h-14 justify-center border-b border-line/40 py-2 active:opacity-60">
                <Text className="text-base font-semibold text-ink" numberOfLines={1}>
                  {hostOf(url)}
                </Text>
                <Text className="text-sm text-muted" numberOfLines={1}>
                  {url}
                </Text>
              </Pressable>
            ))}
            <Pressable accessibilityRole="button" onPress={clearRecent} className="min-h-12 justify-center">
              <Text className="text-sm font-semibold text-muted underline">Hapus riwayat</Text>
            </Pressable>
          </>
        )}
      </View>

      <Link href="/settings" asChild>
        <Button label="Pengaturan" variant="secondary" />
      </Link>
    </ScrollView>
  );
}
