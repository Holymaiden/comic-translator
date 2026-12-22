import '@/global.css';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { useColorScheme } from 'react-native';
import { useCSSVariable } from 'uniwind';

import { purgeExpired } from '@/features/translator/cache';

export default function RootLayout() {
  const [client] = useState(() => new QueryClient());
  const dark = useColorScheme() === 'dark';
  const [paper, ink, accent] = useCSSVariable(['--color-paper', '--color-ink', '--color-accent']) as string[];
  const base = dark ? DarkTheme : DefaultTheme;

  useEffect(() => {
    void purgeExpired();
  }, []);

  return (
    <QueryClientProvider client={client}>
      <ThemeProvider
        value={{ ...base, colors: { ...base.colors, background: paper, card: paper, text: ink, primary: accent } }}>
        <StatusBar style="auto" />
        <Stack screenOptions={{ headerShadowVisible: false }}>
          <Stack.Screen name="index" options={{ title: 'Penerjemah Komik' }} />
          <Stack.Screen name="reader" options={{ headerShown: false }} />
          <Stack.Screen name="settings" options={{ title: 'Pengaturan' }} />
        </Stack>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
