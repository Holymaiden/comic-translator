import type { QueryClient } from '@tanstack/react-query';

import { cacheKey, readCache, writeCache, type OverlayBlock } from './cache';
import { GeminiError, translateTexts, translateTile, type GeminiBlock, type Language } from './gemini';
import { tilesFor, toImageRect } from './geometry';
import { downloadImage, imageSize, saveImage, tileToJpeg, type PageContext } from './image-file';
import { plainBlock, readBubbles, translateOnDevice, type SourceLanguage } from './offline';

export class BudgetError extends Error {}

type Options = {
  client: QueryClient;
  url: string;
  /** Pixels already read by the page (blob: images); skips the download. */
  data?: string;
  context: PageContext;
  apiKey: string;
  model: string;
  language: Language;
  /** Set to read the text on the device instead of sending the image. */
  ocr?: SourceLanguage;
  /** With `ocr`: Gemini translates the text. Otherwise the device does, with no key or quota. */
  textOnly?: boolean;
  glossary?: string;
  /** Ignore the stored result and ask again. */
  fresh?: boolean;
  spend: () => boolean;
  signal: AbortSignal;
};

/** Image address in, overlay blocks out. Cached results cost no quota. */
export async function translateImage(options: Options): Promise<OverlayBlock[]> {
  const { client, url, data, context, apiKey, model, language, ocr, textOnly, glossary = '', fresh, spend, signal } = options;
  const file = data ? saveImage(data) : await downloadImage(url, context, signal);

  try {
    const key = cacheKey(file.md5 ?? url, !ocr ? [model, glossary].filter(Boolean).join('|') : `${textOnly ? model : 'mlkit'}|${ocr}|${glossary}`, language);
    if (fresh) client.removeQueries({ queryKey: ['tile', key] });
    const cached = fresh ? null : await readCache(key);
    if (cached) return cached;

    const { width, height } = await imageSize(file.uri);
    const blocks: OverlayBlock[] = [];

    for (const [index, tile] of tilesFor(width, height).entries()) {
      const image = await tileToJpeg(file.uri, width, tile);
      let found: GeminiBlock[];
      try {
        signal.throwIfAborted();
        // A request already sent is not cancelled: it has cost quota, and its result is cached for a return visit.
        const ask = <T,>(request: () => Promise<T>) =>
          client.fetchQuery({
            queryKey: ['tile', key, index],
            queryFn: () => {
              if (!spend()) throw new BudgetError('Daily budget reached');
              return request();
            },
            // Per-minute rate limits and server hiccups clear up; a bad key or blocked page does not.
            retry: (failures, error) =>
              !signal.aborted && failures < 3 && error instanceof GeminiError && ['quota', 'server'].includes(error.kind),
            retryDelay: (attempt) => Math.min(5000 * 2 ** attempt, 30_000),
            staleTime: Infinity,
          });

        if (!ocr) {
          found = await ask(() => translateTile({ apiKey, model, language, glossary, jpegBase64: image.base64 }));
        } else {
          const bubbles = await readBubbles(image, ocr, glossary);
          if (!textOnly) {
            found = await translateOnDevice(bubbles, ocr, language, signal);
          } else if (!bubbles.length) {
            found = [];
          } else {
            const texts = await ask(() =>
              translateTexts({ apiKey, model, language, texts: bubbles.map((b) => b.text) }),
            );
            found = bubbles.flatMap((bubble, i) => (texts[i] ? [plainBlock(bubble, texts[i])] : []));
          }
        }
      } finally {
        image.delete();
      }

      for (const item of found) {
        const rect = toImageRect(item.box_2d, tile, height);
        if (rect) blocks.push({ rect, text: item.text, original: item.original, background: item.background, color: item.color });
      }
    }

    await writeCache(key, blocks);
    return blocks;
  } finally {
    file.delete();
  }
}
