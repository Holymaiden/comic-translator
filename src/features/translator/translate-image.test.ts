import { QueryClient } from '@tanstack/react-query';
import { beforeEach, describe, expect, mock, test } from 'bun:test';

// Native modules are replaced; the cache, geometry, retry and parsing code are real.
const store = new Map<string, string>();
mock.module('expo-sqlite/kv-store', () => ({
  default: {
    getItem: async (k: string) => store.get(k) ?? null,
    setItem: async (k: string, v: string) => void store.set(k, v),
    removeItem: async (k: string) => void store.delete(k),
    getAllKeys: async () => [...store.keys()],
  },
}));

let size = { width: 800, height: 1200 };
let deleted = 0;
mock.module('./image-file', () => ({
  downloadImage: async (url: string) => ({ uri: 'file:///x', md5: url, delete: () => void deleted++ }),
  saveImage: () => ({ uri: 'file:///blob', md5: 'blob', delete: () => void deleted++ }),
  imageSize: async () => size,
  cropToBase64: async () => 'CROP',
  tileToJpeg: async () => ({ uri: 'file:///t', width: 800, height: 1200, base64: 'AAAA', delete: () => {} }),
}));

mock.module('./offline', () => ({
  readBubbles: async () => [{ text: '你好', original: '你好', box_2d: [100, 100, 200, 200] }],
  plainBlock: (bubble: { box_2d: number[] }, text: string) => ({ ...bubble, text, background: '#ffffff', color: '#000000' }),
  translateOnDevice: async () => [{ box_2d: [100, 100, 200, 200], text: 'Offline', background: '#ffffff', color: '#000000' }],
}));

let detected: object[] | null = null;
mock.module('./detector', () => ({ detectBubbles: async () => detected }));

const { translateImages, BudgetError } = await import('./translate-image');
const { clearCache } = await import('./cache');

let calls = 0;
let reply: object[] = [];
const halo: object[] = [{ box_2d: [100, 100, 200, 200], text: 'Halo', background: '#ffffff', color: '#000000' }];
let sent = '';
globalThis.fetch = (async (_url: string, init: RequestInit) => {
  calls++;
  sent = String(init.body);
  return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify(reply) }] } }] });
}) as unknown as typeof fetch;

type Extra = { ocr?: 'ja'; textOnly?: boolean; fresh?: boolean; glossary?: string; onNames?: (names: string[]) => void };

const runAll = (urls: string[], spend = () => true, extra: Extra = {}) =>
  translateImages(
    { ...extra, client: new QueryClient(), apiKey: 'k', model: 'm', language: 'id', spend, signal: new AbortController().signal },
    urls.map((url) => ({ url, context: { referer: '', userAgent: '' } })),
  );

const run = async (spend = () => true, extra: Extra = {}) => {
  const [result] = await runAll(['https://cdn.example.com/1.jpg'], spend, extra);
  if (result instanceof Error) throw result;
  return result;
};

describe('translateImage', () => {
  beforeEach(() => {
    store.clear();
    reply = halo;
    detected = null;
    calls = 0;
    deleted = 0;
    size = { width: 800, height: 1200 };
  });

  test('second run comes from cache and costs no quota', async () => {
    const first = await run();
    expect(first[0].text).toBe('Halo');
    expect(await run(() => false)).toEqual(first);
    expect(calls).toBe(1);
    expect(deleted).toBe(2);
  });

  test('translating again ignores the stored result', async () => {
    await run();
    await run(() => true, { fresh: true });
    expect(calls).toBe(2);
  });

  test('the name list reaches the image prompt', async () => {
    await run(() => true, { glossary: '桐人=Kirito' });
    expect(sent).toContain('桐人=Kirito');
  });

  test('offline mode needs no request and no budget', async () => {
    expect((await run(() => false, { ocr: 'ja' }))[0].text).toBe('Offline');
    expect(calls).toBe(0);
  });

  test('bubble mode sends cut-outs, never the page, and keeps the names', async () => {
    reply = [{ id: 0, text: 'Halo', original: '你好', names: ['你=Kamu'] }];
    const names: string[] = [];
    const [block] = await run(() => true, { ocr: 'ja', textOnly: true, onNames: (n) => names.push(...n) });
    expect(block.text).toBe('Halo');
    expect(sent).toContain('CROP');
    expect(sent).not.toContain('AAAA');
    expect(names).toEqual(['你=Kamu']);
    expect(await run(() => false, { ocr: 'ja', textOnly: true })).toEqual([block]);
    expect(calls).toBe(1);
  });

  test('several pages share one request', async () => {
    reply = [{ id: 0, text: 'Satu' }, { id: 1, text: 'Dua' }];
    const results = await runAll(['https://a.com/1.jpg', 'https://a.com/2.jpg'], () => true, { ocr: 'ja', textOnly: true });
    expect(calls).toBe(1);
    expect(results.map((r) => (r as { text: string }[])[0].text)).toEqual(['Satu', 'Dua']);
  });

  test('a skipped bubble is asked once more, and a page with a hole is not stored', async () => {
    reply = [];
    expect(await run(() => true, { ocr: 'ja', textOnly: true })).toEqual([]);
    expect(calls).toBe(2);
    expect(store.size).toBe(0);
  });

  test('a result older than a week is translated again', async () => {
    await run();
    const [key, value] = [...store][0];
    store.set(key, JSON.stringify({ ...JSON.parse(value), at: Date.now() - 8 * 24 * 60 * 60 * 1000 }));
    await run();
    expect(calls).toBe(2);
  });

  test('a tall strip is one request per tile', async () => {
    size = { width: 800, height: 6000 };
    await run();
    expect(calls).toBeGreaterThan(1);
  });

  test('budget stops the request and still removes the temp file', async () => {
    await expect(run(() => false)).rejects.toBeInstanceOf(BudgetError);
    expect(calls).toBe(0);
    expect(deleted).toBe(1);
  });

  test('clearing the cache forgets results', async () => {
    await run();
    expect(await clearCache()).toBe(1);
    await run();
    expect(calls).toBe(2);
  });

  test('a page with a hole is asked again at once, even with the answer still in memory', async () => {
    const client = new QueryClient();
    const once = () =>
      translateImages(
        { client, apiKey: 'k', model: 'm', language: 'id', ocr: 'ja', textOnly: true, spend: () => true, signal: new AbortController().signal },
        [{ url: 'https://a.com/h.jpg', context: { referer: '', userAgent: '' } }],
      );
    reply = [];
    await once();
    reply = [{ id: 0, text: 'Halo' }];
    const [second] = await once();
    expect((second as { text: string }[])[0].text).toBe('Halo');
  });

  test('with the detector, the balloon outline comes back with the text', async () => {
    detected = [{ textBox: [100, 100, 200, 200], bubble: { box: [50, 50, 250, 250], outline: [[0, 0], [100, 0], [50, 100]] } }];
    reply = [{ id: 0, text: 'Halo' }];
    const [block] = await run(() => true, { ocr: 'ja', textOnly: true });
    expect(block.bubble?.rect.w).toBeCloseTo(0.2);
    expect(block.bubble?.outline).toHaveLength(3);
  });
});
