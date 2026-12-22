import type { QueryClient } from '@tanstack/react-query';

import { cacheKey, readCache, writeCache, type OverlayBlock } from './cache';
import { GeminiError, translateCrops, translateTile, type CropLine, type GeminiBlock, type Language } from './gemini';
import { detectBubbles, type Detected } from './detector';
import { tilesFor, toImageRect, type Tile } from './geometry';
import { cropToBase64, downloadImage, imageSize, saveImage, tileToJpeg, type PageContext } from './image-file';
import { plainBlock, readBubbles, translateOnDevice, type Bubble, type SourceLanguage } from './offline';

export class BudgetError extends Error {}

/** One request stays small enough to answer quickly. */
const CROPS_PER_REQUEST = 30;

type Shared = {
  client: QueryClient;
  apiKey: string;
  model: string;
  language: Language;
  /** Set to read the text on the device instead of sending the whole image. */
  ocr?: SourceLanguage;
  /** With `ocr`: Gemini reads and translates cut-out bubbles. Otherwise the device does it all, with no key or quota. */
  textOnly?: boolean;
  /** Names the reader typed. Part of the cache key, so editing them translates again. */
  glossary?: string;
  /** Names and lines picked up while reading. Hints only: they do not invalidate the cache. */
  learned?: string;
  previous?: string[];
  onNames?: (names: string[]) => void;
  /** Ignore the stored result and ask again. */
  fresh?: boolean;
  spend: () => boolean;
  signal: AbortSignal;
};

export type Source = {
  url: string;
  /** Pixels already read by the page (blob: images); skips the download. */
  data?: string;
  context: PageContext;
};

const load = ({ url, data, context }: Source, signal: AbortSignal) =>
  data ? saveImage(data) : downloadImage(url, context, signal);

const keyFor = ({ ocr, textOnly, model, glossary = '', language }: Shared, hash: string) =>
  cacheKey(
    hash,
    !ocr ? [model, glossary].filter(Boolean).join('|') : `${textOnly ? model : 'mlkit'}|${ocr}|${glossary}`,
    language,
  );

/** A request already sent is not cancelled: it has cost quota, and its result is cached for a return visit. */
function ask<T>({ client, spend, signal }: Shared, queryKey: unknown[], request: () => Promise<T>) {
  signal.throwIfAborted();
  return client.fetchQuery({
    queryKey,
    queryFn: () => {
      if (!spend()) throw new BudgetError('Daily budget reached');
      return request();
    },
    // Server hiccups clear up. A used-up quota rarely does, so it is tried once more and then handed
    // to the on-device engine. A bad key or blocked page is never retried.
    retry: (failures, error) =>
      !signal.aborted &&
      error instanceof GeminiError &&
      failures < (error.kind === 'server' ? 3 : error.kind === 'quota' ? 1 : 0),
    retryDelay: (attempt) => Math.min(5000 * 2 ** attempt, 30_000),
    staleTime: Infinity,
  });
}

function toBlocks(found: GeminiBlock[], tile: Tile, height: number): OverlayBlock[] {
  return found.flatMap((item) => {
    const rect = toImageRect(item.box_2d, tile, height);
    return rect
      ? [{ rect, text: item.text, original: item.original, background: item.background, color: item.color }]
      : [];
  });
}

/** Whole picture to Gemini, or everything on the device. */
async function translateWhole(options: Shared, source: Source): Promise<OverlayBlock[]> {
  const { client, apiKey, model, language, ocr, glossary = '', fresh, signal } = options;
  const file = await load(source, signal);

  try {
    const key = keyFor(options, file.md5 ?? source.url);
    if (fresh) client.removeQueries({ queryKey: ['tile', key] });
    const cached = fresh ? null : await readCache(key);
    if (cached) return cached;

    const { width, height } = await imageSize(file.uri);
    const blocks: OverlayBlock[] = [];
    for (const [index, tile] of tilesFor(width, height).entries()) {
      const image = await tileToJpeg(file.uri, width, tile);
      try {
        const found = ocr
          ? await translateOnDevice(await readBubbles(image, ocr, glossary), ocr, language, signal)
          : await ask(options, ['tile', key, index], () =>
              translateTile({ apiKey, model, language, glossary, jpegBase64: image.base64 }),
            );
        blocks.push(...toBlocks(found, tile, height));
      } finally {
        image.delete();
      }
    }

    await writeCache(key, blocks);
    return blocks;
  } finally {
    file.delete();
  }
}

type Cut = { tile: Tile; height: number; bubble: Bubble; balloon?: Detected['bubble']; jpegBase64: string };

/** Pages being read by a request that is still running, so a page opened meanwhile is not paid for twice. */
const running = new Map<string, Promise<unknown>>();

/** Bubbles are found on the device; their pictures, from all the pages at once, go in as few requests as possible. */
async function translateByBubble(options: Shared, sources: Source[]): Promise<(OverlayBlock[] | Error)[]> {
  const { client, apiKey, model, language, ocr, glossary = '', learned, previous, onNames, fresh, signal } = options;
  const results: (OverlayBlock[] | Error)[] = sources.map(() => []);
  const pages: { index: number; key: string; cuts: Cut[] }[] = [];
  let release = () => {};
  const done = new Promise<void>((resolve) => (release = resolve));

  try {
    for (const [index, source] of sources.entries()) {
      try {
        const file = await load(source, signal);
        try {
          const key = keyFor(options, file.md5 ?? source.url);
          await running.get(key);
          const cached = fresh ? null : await readCache(key);
          if (cached) {
            results[index] = cached;
            continue;
          }
          running.set(key, done);
          const { width, height } = await imageSize(file.uri);
          const cuts: Cut[] = [];
          for (const tile of tilesFor(width, height)) {
            const image = await tileToJpeg(file.uri, width, tile);
            try {
              // The detector is the better finder; OCR stands in when the build does not have it.
              const detected = await detectBubbles(image.uri);
              const places = detected
                ? detected.map((d) => ({ bubble: { text: '', original: '', box_2d: d.textBox }, balloon: d.bubble }))
                : (await readBubbles(image, ocr!, glossary)).map((bubble) => ({ bubble, balloon: undefined }));
              for (const place of places) {
                cuts.push({ tile, height, ...place, jpegBase64: await cropToBase64(image, place.bubble.box_2d) });
              }
            } finally {
              image.delete();
            }
          }
          pages.push({ index, key, cuts });
        } finally {
          file.delete();
        }
      } catch (error) {
        results[index] = error as Error;
      }
    }

    const cuts = pages.flatMap((page) => page.cuts);
    const answers: (CropLine | null)[] = cuts.map(() => null);
    const names = [glossary, learned].filter(Boolean).join('\n');
    const keys = pages.map((page) => page.key);
    if (fresh) client.removeQueries({ queryKey: ['bubbles'] });

    const send = async (ids: number[], round: number) => {
      for (let start = 0; start < ids.length; start += CROPS_PER_REQUEST) {
        const part = ids.slice(start, start + CROPS_PER_REQUEST);
        const lines = await ask(options, ['bubbles', keys, round, start], () =>
          translateCrops({
            apiKey,
            model,
            language,
            names,
            previous,
            crops: part.map((id) => ({ jpegBase64: cuts[id].jpegBase64, guess: cuts[id].bubble.original })),
          }),
        );
        part.forEach((id, i) => (answers[id] = lines[i]));
      }
    };

    try {
      await send([...cuts.keys()], 0);
      // Bubbles the model skipped get one more chance; if that fails, what there is still counts.
      await send([...cuts.keys()].filter((id) => !answers[id]), 1).catch(() => {});
    } catch (error) {
      for (const page of pages) results[page.index] = error as Error;
      return results;
    }

    onNames?.(answers.flatMap((line) => line?.names ?? []));
    let next = 0;
    for (const page of pages) {
      let complete = true;
      const blocks = page.cuts.flatMap(({ tile, height, bubble, balloon }) => {
        const line = answers[next++];
        if (!line) complete = false;
        if (!line?.text) return [];
        const { text, original, background, color } = line;
        const plain = plainBlock(bubble, text);
        const blocks = toBlocks([{ ...plain, background, color, original: original || bubble.original }], tile, height);
        // The balloon may reach past the slice that owns its text.
        const rect = balloon && toImageRect(balloon.box, { ...tile, ownFrom: -Infinity, ownTo: Infinity }, height);
        return rect ? blocks.map((block) => ({ ...block, bubble: { rect, outline: balloon.outline } })) : blocks;
      });
      results[page.index] = blocks;
      // A page with a hole in it is asked again on the next visit, so the answer in memory goes too.
      if (complete) await writeCache(page.key, blocks);
      else client.removeQueries({ queryKey: ['bubbles', keys] });
    }
    return results;
  } finally {
    for (const [key, promise] of running) if (promise === done) running.delete(key);
    release();
  }
}

/** Image addresses in, overlay blocks (or what went wrong) out, in the same order. Cached results cost no quota. */
export async function translateImages(options: Shared, sources: Source[]): Promise<(OverlayBlock[] | Error)[]> {
  if (options.ocr && options.textOnly) return translateByBubble(options, sources);

  const results: (OverlayBlock[] | Error)[] = [];
  for (const source of sources) {
    results.push(await translateWhole(options, source).catch((error: Error) => error));
  }
  return results;
}
