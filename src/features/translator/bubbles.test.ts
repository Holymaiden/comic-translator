import { expect, test } from 'bun:test';

import { INPUT, outlineOf, readDetections } from './bubbles';

/** Gray page with one white ellipse holding dark "text". */
function page() {
  const rgba = new Uint8Array(INPUT * INPUT * 4).fill(150);
  for (let y = 0; y < INPUT; y++) {
    for (let x = 0; x < INPUT; x++) {
      if (((x - 200) / 80) ** 2 + ((y - 200) / 120) ** 2 > 1) continue;
      const ink = x > 180 && x < 220 && y > 160 && y < 240 && (x + y) % 3 === 0;
      rgba.fill(ink ? 0 : 255, (y * INPUT + x) * 4, (y * INPUT + x) * 4 + 3);
    }
  }
  return rgba;
}

test('text in bubbles only, paired and ordered right to left', () => {
  const boxes = [100, 80, 300, 320, 180, 160, 220, 240, 500, 80, 600, 320, 520, 160, 580, 240, 10, 500, 90, 560];
  const found = readDetections([0, 1, 0, 1, 2], boxes, [0.9, 0.8, 0.9, 0.8, 0.9]);
  expect(found.map((f) => f.textBox[0])).toEqual([520, 180]);
  expect(found[1].bubble).toEqual([100, 80, 300, 320]);
});

test('two texts in one bubble are painted separately', () => {
  const found = readDetections([0, 1, 1], [0, 0, 600, 600, 10, 10, 60, 60, 300, 300, 360, 360], [0.9, 0.9, 0.9]);
  expect(found.map((f) => f.bubble)).toEqual([undefined, undefined]);
});

test('the outline follows the balloon and stays inside it', () => {
  const outline = outlineOf(page(), [120, 80, 280, 320], [180, 160, 220, 240])!;
  const middle = outline.filter(([, y]) => y > 40 && y < 60).map(([x]) => x);
  expect(Math.min(...middle)).toBeLessThan(3);
  expect(Math.max(...middle)).toBeGreaterThan(97);
  // Near the top the ellipse is narrow.
  const top = outline.filter(([, y]) => y < 10).map(([x]) => x);
  expect(Math.max(...top) - Math.min(...top)).toBeLessThan(75);
});

test('no outline for text straight on artwork', () => {
  const rgba = new Uint8Array(INPUT * INPUT * 4);
  for (let i = 0; i < rgba.length; i++) rgba[i] = (i * 97) % 256;
  expect(outlineOf(rgba, [100, 100, 300, 300], [180, 180, 220, 220])).toBeUndefined();
});
