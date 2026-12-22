import Storage from 'expo-sqlite/kv-store';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { Language } from '@/features/translator/gemini';
import type { SourceLanguage } from '@/features/translator/offline';

export const DEFAULT_MODEL = 'gemini-3.8-flash';
/** Text-only mode needs no box precision, so it always uses the fast model. */
export const TEXT_MODEL = 'gemini-3.5-flash-lite';

export const FONT_SCALES = { small: 0.85, normal: 1, large: 1.25 } as const;

type Settings = {
  engine: 'gemini' | 'hybrid' | 'offline';
  /** Only the on-device engine needs to be told. */
  sourceLanguage: SourceLanguage;
  /** Character names for the on-device engine, one "original=Name" per line. */
  glossary: string;
  /** The same, for one series only. Keyed by `seriesKey`. */
  seriesGlossaries: Record<string, string>;
  fontSize: keyof typeof FONT_SCALES;
  language: Language;
  model: string;
  dailyBudget: number;
  maxImagesPerPage: number;
  autoHosts: string[];
  recent: string[];
  usage: { day: string; count: number };
  update: (patch: Partial<Pick<Settings, 'engine' | 'sourceLanguage' | 'glossary' | 'seriesGlossaries' | 'fontSize' | 'language' | 'model' | 'dailyBudget' | 'maxImagesPerPage'>>) => void;
  toggleAutoHost: (host: string) => void;
  addRecent: (url: string) => void;
  clearRecent: () => void;
  /** Counts one API request. Returns false when today's budget is used up. */
  spend: () => boolean;
};

/** Gemini daily quotas reset at midnight Pacific time. */
export const quotaDay = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' });

export const useSettings = create<Settings>()(
  persist(
    (set, get) => ({
      engine: 'gemini',
      sourceLanguage: 'ja',
      glossary: '',
      seriesGlossaries: {},
      fontSize: 'normal',
      language: 'id',
      model: DEFAULT_MODEL,
      dailyBudget: 200,
      maxImagesPerPage: 40,
      autoHosts: [],
      recent: [],
      usage: { day: '', count: 0 },
      update: (patch) => set(patch),
      toggleAutoHost: (host) =>
        set(({ autoHosts }) => ({
          autoHosts: autoHosts.includes(host) ? autoHosts.filter((h) => h !== host) : [...autoHosts, host],
        })),
      addRecent: (url) => set(({ recent }) => ({ recent: [url, ...recent.filter((u) => u !== url)].slice(0, 8) })),
      clearRecent: () => set({ recent: [] }),
      spend: () => {
        const { usage, dailyBudget } = get();
        const day = quotaDay();
        const count = usage.day === day ? usage.count : 0;
        if (count >= dailyBudget) return false;
        set({ usage: { day, count: count + 1 } });
        return true;
      },
    }),
    { name: 'settings', storage: createJSONStorage(() => Storage) },
  ),
);
