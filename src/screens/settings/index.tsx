import { useMutation } from '@tanstack/react-query';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { Section } from '@/components/section';
import { TextField } from '@/components/text-field';
import { clearCache } from '@/features/translator/cache';
import { quotaDay, useSettings } from '@/stores/settings';

import { ApiKeySection } from './api-key-section';
import { Choice } from './choice';

const LANGUAGE_OPTIONS = [
  { value: 'id', label: 'Indonesia' },
  { value: 'en', label: 'Inggris' },
] as const;

const ENGINE_OPTIONS = [
  { value: 'gemini', label: 'Gambar' },
  { value: 'hybrid', label: 'Teks' },
  { value: 'offline', label: 'Di HP' },
] as const;

const ENGINE_HINTS = {
  gemini: 'Seluruh gambar halaman dikirim ke Gemini. Hasil paling rapi.',
  hybrid: 'Teks dibaca di perangkat, hanya kalimatnya yang dikirim ke Gemini. Butuh kunci API.',
  offline:
    'Tanpa kunci API dan kuota, tidak ada yang dikirim keluar. Hasilnya paling kaku, teks vertikal bisa salah baca, dan teks di luar bubble ikut diterjemahkan.',
} as const;

const SOURCE_OPTIONS = [
  { value: 'ja', label: 'Jepang' },
  { value: 'zh', label: 'Mandarin' },
] as const;

const FONT_OPTIONS = [
  { value: 'small', label: 'Kecil' },
  { value: 'normal', label: 'Sedang' },
  { value: 'large', label: 'Besar' },
] as const;

const toLimit = (text: string) => Math.min(9999, Number(text.replace(/\D/g, '')) || 0);

export function SettingsScreen({ series }: { series?: string }) {
  const insets = useSafeAreaInsets();
  const { engine, sourceLanguage, glossary, seriesGlossaries, fontSize, language, model, dailyBudget, maxImagesPerPage, usage, update, learnedNames } = useSettings();
  const clear = useMutation({
    mutationFn: clearCache,
    // Names picked up while reading are part of what may have gone wrong.
    onSuccess: () => update({ learnedNames: {} }),
  });
  const usedToday = usage.day === quotaDay() ? usage.count : 0;

  return (
    <ScrollView
      className="flex-1 bg-paper"
      contentContainerClassName="gap-6 p-4"
      contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
      keyboardShouldPersistTaps="handled">
      <Section title="Mesin">
        <View className="gap-2">
        <Choice
          label="Mesin terjemahan"
          options={ENGINE_OPTIONS}
          value={engine}
          onChange={(value) => update({ engine: value })}
        />
        <Text className="text-sm text-muted">{ENGINE_HINTS[engine]}</Text>
        </View>

        {engine !== 'gemini' ? (
          <Choice
            label="Bahasa asli komik"
            options={SOURCE_OPTIONS}
            value={sourceLanguage}
            onChange={(value) => update({ sourceLanguage: value })}
          />
        ) : null}
        {engine !== 'offline' ? <ApiKeySection /> : null}
      </Section>

      <Section title="Nama karakter">
        {series ? (
          <TextField
            label="Nama karakter seri ini"
            multiline
            defaultValue={seriesGlossaries[series] ?? ''}
            onChangeText={(text) => update({ seriesGlossaries: { ...seriesGlossaries, [series]: text } })}
            hint={`Hanya untuk ${series}. Satu nama per baris, ditulis asli=hasil. Contoh: 桐人=Kirito`}
          />
        ) : null}
        {series && learnedNames[series] ? (
          <View className="gap-2">
            <Text className="text-sm text-ink">Nama yang terisi otomatis untuk seri ini</Text>
            <Text className="text-sm text-muted">{learnedNames[series]}</Text>
            <Button
              label="Hapus nama otomatis"
              variant="secondary"
              onPress={() => update({ learnedNames: { ...learnedNames, [series]: '' } })}
            />
          </View>
        ) : null}
        <TextField
          label="Nama karakter untuk semua komik"
          multiline
          defaultValue={glossary}
          onChangeText={(text) => update({ glossary: text })}
          hint="Satu nama per baris, ditulis asli=hasil."
        />
      </Section>

      <Section title="Terjemahan">
        <Choice
          label="Ukuran huruf terjemahan"
          options={FONT_OPTIONS}
          value={fontSize}
          onChange={(value) => update({ fontSize: value })}
        />
        <Choice
          label="Bahasa hasil terjemahan"
          options={LANGUAGE_OPTIONS}
          value={language}
          onChange={(value) => update({ language: value })}
        />
        {engine === 'gemini' ? (
          <TextField
            label="Model"
            defaultValue={model}
            onChangeText={(text) => update({ model: text.trim() })}
            hint="gemini-3.8-flash paling tepat posisinya. gemini-3.5-flash-lite lebih cepat dan kuotanya lebih longgar, tetapi kotaknya sering meleset."
          />
        ) : null}
      </Section>

      <Section title="Batas">
        {engine !== 'offline' ? (
          <TextField
            label="Batas permintaan per hari"
            keyboardType="number-pad"
            defaultValue={String(dailyBudget)}
            onChangeText={(text) => update({ dailyBudget: toLimit(text) })}
            hint={`Terpakai hari ini: ${usedToday}. Hari kuota berganti mengikuti waktu Pasifik.`}
          />
        ) : null}
        <TextField
          label="Batas gambar per halaman"
          keyboardType="number-pad"
          defaultValue={String(maxImagesPerPage)}
          onChangeText={(text) => update({ maxImagesPerPage: toLimit(text) })}
        />
      </Section>

      <Section title="Data">
        <Button label="Hapus cache dan nama otomatis" variant="secondary" busy={clear.isPending} onPress={() => clear.mutate()} />
        {clear.isSuccess ? <Text className="text-sm text-muted">{clear.data} hasil dihapus.</Text> : null}
        {clear.isError ? <Text className="text-sm text-danger">Cache tidak bisa dihapus. Coba lagi.</Text> : null}
        {engine !== 'offline' ? (
        <Text className="text-sm text-muted">
          {engine === 'hybrid' ? 'Teks' : 'Gambar'} halaman dikirim ke Google untuk diterjemahkan. Pada kuota gratis, Google dapat memakainya untuk
          memperbaiki produk dan bisa dibaca peninjau manusia.
        </Text>
        ) : null}
      </Section>
    </ScrollView>
  );
}
