import { describe, expect, test } from 'bun:test';

import { GeminiError, parseBlocks, translateCrops } from './gemini';
import { tilesFor, toImageRect } from './geometry';
import { parsePageMessage } from './messages';
import { isAllowedImageUrl, normalizeAddress } from './url';

describe('geometry', () => {
  test('ordinary page is one tile', () => {
    expect(tilesFor(1200, 1700)).toHaveLength(1);
  });

  test('tall strip: owned ranges cover every row exactly once', () => {
    const tiles = tilesFor(800, 10_000);
    expect(tiles.length).toBeGreaterThan(1);
    expect(tiles[0].ownFrom).toBe(0);
    expect(tiles.at(-1)!.ownTo).toBe(10_000);
    tiles.slice(1).forEach((tile, i) => expect(tile.ownFrom).toBe(tiles[i].ownTo));
    tiles.forEach((tile) => expect(tile.top + tile.height).toBeLessThanOrEqual(10_000));
  });

  test('converts [ymin, xmin, ymax, xmax] to image fractions', () => {
    const [tile] = tilesFor(1000, 2000);
    expect(toImageRect([100, 200, 300, 600], tile, 2000)).toEqual({ x: 0.2, y: 0.1, w: 0.4, h: 0.2 });
    expect(toImageRect([300, 200, 100, 600], tile, 2000)).toBeNull();
  });
});

describe('untrusted input', () => {
  test('only public https images', () => {
    expect(isAllowedImageUrl('https://cdn.example.com/1.jpg')).toBe(true);
    for (const url of ['http://example.com/a', 'file:///etc/hosts', 'https://192.168.1.1/a', 'https://localhost/a', 'https://[::1]/a']) {
      expect(isAllowedImageUrl(url)).toBe(false);
    }
  });

  test('address bar input', () => {
    expect(normalizeAddress('example.com/ch/1')).toBe('https://example.com/ch/1');
    expect(normalizeAddress('Baca ini https://example.com/x')).toBe('https://example.com/x');
    expect(normalizeAddress('one piece')).toBeNull();
  });

  test('page messages', () => {
    expect(parsePageMessage('not json')).toBeNull();
    expect(parsePageMessage('{"type":"other"}')).toBeNull();
    expect(parsePageMessage('{"type":"ct:images","userAgent":"ua","images":[]}')).not.toBeNull();
  });

  test('gemini reply: bad entries skipped, safety block reported', () => {
    const good = { box_2d: [1, 2, 3, 4], text: 'Halo', background: 'red', color: '#000000' };
    const text = JSON.stringify([good, { text: 'no box' }]);
    expect(parseBlocks({ candidates: [{ content: { parts: [{ text }] } }] })).toEqual([
      { ...good, box_2d: [1, 2, 3, 4], background: '#ffffff' },
    ]);
    expect(() => parseBlocks({ promptFeedback: { blockReason: 'SAFETY' } })).toThrow(GeminiError);
  });
});

describe('translateCrops', () => {
  test('lines answers up by id and marks the unanswered', async () => {
    const realFetch = globalThis.fetch;
    const answer = [{ id: 0, text: '一です' }, { id: 1, text: ' Dua ', original: '二' }, { id: 9, text: 'x' }, { nope: true }];
    globalThis.fetch = (async () =>
      Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify(answer) }] } }] })) as unknown as typeof fetch;
    try {
      const crops = [{ jpegBase64: 'AA', guess: '一' }, { jpegBase64: 'BB', guess: '二' }];
      expect(await translateCrops({ apiKey: 'k', model: 'm', language: 'id', crops })).toEqual([
        null,
        { id: 1, text: 'Dua', original: '二', names: [], background: '#ffffff', color: '#000000' },
      ]);
    } finally {
      globalThis.fetch = realFetch;
    }
  });
});
