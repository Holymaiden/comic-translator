import Storage from 'expo-sqlite/kv-store';

import { PROMPT_VERSION, type Language } from './gemini';
import type { Rect } from './geometry';

export type OverlayBlock = {
  rect: Rect;
  text: string;
  original?: string;
  background: string;
  color: string;
  /** The balloon around the text: painted over as a whole, along its outline. */
  bubble?: { rect: Rect; outline: [number, number][] };
};

const PREFIX = 'tr:';
/** Results are temporary: long enough to reread a chapter, short enough not to pile up. */
const KEEP_MS = 7 * 24 * 60 * 60 * 1000;

export const cacheKey = (imageHash: string, model: string, language: Language) =>
  `${PREFIX}${imageHash}:${model}:${language}:v${PROMPT_VERSION}`;

export async function readCache(key: string): Promise<OverlayBlock[] | null> {
  const value = await Storage.getItem(key);
  if (!value) return null;
  const entry = JSON.parse(value) as { at?: number; blocks: OverlayBlock[] };
  if (entry.at && Date.now() - entry.at < KEEP_MS) return entry.blocks;
  await Storage.removeItem(key);
  return null;
}

export const writeCache = (key: string, blocks: OverlayBlock[]) =>
  Storage.setItem(key, JSON.stringify({ at: Date.now(), blocks }));

export async function clearCache() {
  const keys = (await Storage.getAllKeys()).filter((key) => key.startsWith(PREFIX));
  await Promise.all(keys.map((key) => Storage.removeItem(key)));
  return keys.length;
}

/** Expired results are otherwise removed only when their page is opened again. */
export async function purgeExpired() {
  const keys = (await Storage.getAllKeys()).filter((key) => key.startsWith(PREFIX));
  await Promise.all(keys.map(readCache));
}
