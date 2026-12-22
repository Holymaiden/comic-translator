import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { Icon } from '@/components/icon';
import { IconButton } from '@/components/icon-button';
import { TextField } from '@/components/text-field';
import { useApiKey } from '@/features/translator/api-key';
import { hostOf, normalizeAddress, seriesKey } from '@/features/translator/url';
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

  const [last, ...older] = recent;
  const path = (url: string) => seriesKey(url).replace(/^[^/]+/, '') || '/';
  const page = (url: string) => url.match(/\/(\d+)\/?(?:[?#]|$)/)?.[1];

  return (
    <ScrollView
      className="flex-1 bg-paper"
      contentContainerClassName="gap-6 p-4"
      contentContainerStyle={{ paddingBottom: insets.bottom + 16 }}
      keyboardShouldPersistTaps="handled">
      <Stack.Screen
        options={{
          headerRight: () => <IconButton icon="settings" label="Pengaturan" onPress={() => router.push('/settings')} />,
        }}
      />

      {needsKey && apiKey.data === '' ? (
        <View className="gap-3 rounded-2xl border border-accent bg-surface p-4">
          <Text className="text-base text-ink">
            Terjemahan memakai kunci Gemini API milik Anda. Isi dulu sebelum mulai membaca.
          </Text>
          <Button label="Isi kunci API" variant="secondary" onPress={() => router.push('/settings')} />
        </View>
      ) : null}

      {/* The one corner left square makes it a speech bubble: the app's motif. */}
      {last ? (
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={`Lanjutkan membaca ${hostOf(last)}`}
          onPress={() => open(last)}
          className="gap-1 rounded-3xl rounded-bl-none bg-accent p-5 active:opacity-80">
          <Text className="text-sm font-semibold text-on-accent">Lanjutkan membaca</Text>
          <Text className="text-2xl font-bold text-on-accent" numberOfLines={1}>
            {hostOf(last)}
          </Text>
          <Text className="text-sm text-on-accent" numberOfLines={1}>
            {page(last) ? `Halaman ${page(last)} · ` : ''}
            {path(last)}
          </Text>
        </Pressable>
      ) : (
        <View className="gap-1 rounded-3xl rounded-bl-none border border-line/30 bg-surface p-5">
          <Text className="text-2xl font-bold text-ink">Baca komik dalam bahasa Anda</Text>
          <Text className="text-base text-muted">
            Tempel alamat di bawah, atau bagikan halaman dari browser lain ke aplikasi ini.
          </Text>
        </View>
      )}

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
        <Button label="Buka halaman" variant={last ? 'secondary' : 'primary'} onPress={submit} />
      </View>

      {older.length ? (
        <View className="gap-2">
          <Text accessibilityRole="header" className="px-1 text-lg font-bold text-ink">
            Terakhir dibuka
          </Text>
          <View className="rounded-2xl border border-line/30 bg-surface">
            {older.map((url, index) => (
              <Pressable
                key={url}
                accessibilityRole="link"
                onPress={() => open(url)}
                className={`min-h-16 flex-row items-center gap-3 px-4 py-2 active:opacity-60 ${index ? 'border-t border-line/30' : ''}`}>
                <View className="flex-1">
                  <Text className="text-base font-semibold text-ink" numberOfLines={1}>
                    {hostOf(url)}
                  </Text>
                  <Text className="text-sm text-muted" numberOfLines={1}>
                    {page(url) ? `Halaman ${page(url)} · ` : ''}
                    {path(url)}
                  </Text>
                </View>
                <Icon name="next" size={20} variable="--color-muted" />
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}

      {recent.length ? (
        <Pressable accessibilityRole="button" onPress={clearRecent} className="min-h-12 items-center justify-center">
          <Text className="text-sm font-semibold text-muted underline">Hapus riwayat</Text>
        </Pressable>
      ) : null}
    </ScrollView>
  );
}
