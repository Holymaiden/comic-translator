import Storage from 'expo-sqlite/kv-store';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { Language } from '@/features/translator/gemini';
import type { SourceLanguage } from '@/features/translator/offline';
import { seriesKey } from '@/features/translator/url';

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
  /** Names the bubble engine picked up by itself, per series. */
  learnedNames: Record<string, string>;
  fontSize: keyof typeof FONT_SCALES;
  language: Language;
  model: string;
  dailyBudget: number;
  maxImagesPerPage: number;
  autoHosts: string[];
  recent: string[];
  usage: { day: string; count: number };
  update: (patch: Partial<Pick<Settings, 'engine' | 'sourceLanguage' | 'glossary' | 'seriesGlossaries' | 'learnedNames' | 'fontSize' | 'language' | 'model' | 'dailyBudget' | 'maxImagesPerPage'>>) => void;
  toggleAutoHost: (host: string) => void;
  learnNames: (series: string, names: string[]) => void;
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
      learnedNames: {},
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
      learnNames: (series, names) =>
        set(({ learnedNames }) => {
          const lines = learnedNames[series]?.split('\n') ?? [];
          // The first spelling stays, so a name does not drift from page to page.
          const known = new Set(lines.map((line) => line.split('=')[0]));
          for (const name of names) {
            const [original, spelling] = name.split('=').map((part) => part.trim());
            if (!original || !spelling || original === spelling || known.has(original)) continue;
            known.add(original);
            lines.push(`${original}=${spelling.replaceAll('\n', ' ')}`);
          }
          return { learnedNames: { ...learnedNames, [series]: lines.slice(-40).join('\n') } };
        }),
      // One entry per series, pointing at the last page read.
      addRecent: (url) =>
        set(({ recent }) => ({
          recent: [url, ...recent.filter((u) => seriesKey(u) !== seriesKey(url))].slice(0, 8),
        })),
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
