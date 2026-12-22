import { router } from 'expo-router';
import { Text, View } from 'react-native';

import { Button } from '@/components/button';
import { IconButton } from '@/components/icon-button';
import type { TranslationStatus } from '@/features/translator/use-page-translation';

const PROBLEMS = {
  'no-key': 'Kunci API belum diisi.',
  key: 'Kunci API ditolak. Periksa di Pengaturan.',
  model: 'Model tidak ditemukan. Periksa nama model di Pengaturan.',
  offline: 'Terjemahan di perangkat gagal. Sambungkan internet untuk mengunduh model bahasa, lalu coba lagi.',
};

function message({ phase, done, failed, total, problem }: TranslationStatus) {
  if (problem) return PROBLEMS[problem];
  if (phase === 'working') return total ? `Menerjemahkan ${done + failed + 1} dari ${total} gambar` : 'Mencari gambar komik';
  if (total === 0) return 'Tidak ada gambar komik yang ditemukan di halaman ini.';
  if (failed) return `${done} gambar diterjemahkan, ${failed} gagal.`;
  return `${done} gambar diterjemahkan.`;
}

type Props = {
  status: TranslationStatus;
  onStart: () => void;
  onRedo: () => void;
  onStop: () => void;
  onToggle: () => void;
};

export function TranslationBar({ status, onStart, onRedo, onStop, onToggle }: Props) {
  if (status.phase === 'idle') return <Button label="Terjemahkan halaman ini" onPress={onStart} />;

  const needsSettings = status.problem === 'no-key' || status.problem === 'key' || status.problem === 'model';
  return (
    <View className="gap-2">
      <View className="flex-row items-center gap-1">
        <Text accessibilityLiveRegion="polite" className="flex-1 text-sm text-ink">
          {message(status)}
        </Text>
        {status.done > 0 ? (
          <IconButton
            icon={status.hidden ? 'show' : 'hide'}
            label={status.hidden ? 'Tampilkan terjemahan' : 'Tampilkan halaman asli'}
            onPress={onToggle}
          />
        ) : null}
        <IconButton icon="close" label={status.phase === 'working' ? 'Batalkan' : 'Tutup terjemahan'} onPress={onStop} />
      </View>
      {status.fallback ? (
        <Text className="text-sm text-muted">Kuota Gemini habis. Diterjemahkan di HP, kualitasnya lebih rendah.</Text>
      ) : null}
      {needsSettings ? (
        <Button label="Buka Pengaturan" variant="secondary" onPress={() => router.push('/settings')} />
      ) : status.phase === 'done' && (status.failed > 0 || status.total === 0) ? (
        <Button label="Coba lagi" variant="secondary" onPress={onStart} />
      ) : status.phase === 'done' && status.done > 0 ? (
        <Button label="Terjemahkan ulang" variant="secondary" onPress={onRedo} />
      ) : null}
    </View>
  );
}
