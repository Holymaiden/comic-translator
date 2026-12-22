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
  downloadImage: async () => ({ uri: 'file:///x', md5: 'abc', delete: () => void deleted++ }),
  saveImage: () => ({ uri: 'file:///blob', md5: 'blob', delete: () => void deleted++ }),
  imageSize: async () => size,
  tileToJpeg: async () => ({ uri: 'file:///t', width: 800, height: 1200, base64: 'AAAA', delete: () => {} }),
}));

mock.module('./offline', () => ({
  readBubbles: async () => [{ text: '你好', box_2d: [100, 100, 200, 200] }],
  plainBlock: (bubble: { box_2d: number[] }, text: string) => ({ ...bubble, text, background: '#ffffff', color: '#000000' }),
  translateOnDevice: async () => [{ box_2d: [100, 100, 200, 200], text: 'Offline', background: '#ffffff', color: '#000000' }],
}));

const { translateImage, BudgetError } = await import('./translate-image');
const { clearCache } = await import('./cache');

let calls = 0;
const reply = [{ box_2d: [100, 100, 200, 200], text: 'Halo', background: '#ffffff', color: '#000000' }];
let sent = '';
globalThis.fetch = (async (_url: string, init: RequestInit) => {
  calls++;
  sent = String(init.body);
  return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify(reply) }] } }] });
}) as unknown as typeof fetch;

const run = (spend = () => true, extra: { ocr?: 'ja'; textOnly?: boolean; fresh?: boolean; glossary?: string } = {}) =>
  translateImage({
    ...extra,
    client: new QueryClient(),
    url: 'https://cdn.example.com/1.jpg',
    context: { referer: '', userAgent: '' },
    apiKey: 'k',
    model: 'm',
    language: 'id',
    spend,
    signal: new AbortController().signal,
  });

describe('translateImage', () => {
  beforeEach(() => {
    store.clear();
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

  test('text-only mode sends the lines, never the image', async () => {
    const [block] = await run(() => true, { ocr: 'ja', textOnly: true });
    expect(sent).toContain('你好');
    expect(sent).not.toContain('inline_data');
    // The fake reply has no id, so nothing is translated and the original stays.
    expect(block).toBeUndefined();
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
});
