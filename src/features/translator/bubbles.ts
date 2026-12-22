/** Pure arithmetic around the detector model: what goes in, what comes out, and the outline of a bubble. */

export const INPUT = 640;

/** [x0, y0, x1, y1] in pixels of the INPUT square. */
export type Box = [number, number, number, number];
export type Found = { textBox: Box; bubble?: Box };
/** Outline points as percentages of the bubble box. */
export type Outline = [number, number][];

const BUBBLE = 0;
const TEXT_IN_BUBBLE = 1;
const MIN_SCORE = 0.35;

/** RGBA pixels of an INPUT x INPUT image to the model's planar 0..1 floats. */
export function toTensor(rgba: ArrayLike<number>) {
  const data = new Float32Array(3 * INPUT * INPUT);
  for (let i = 0; i < INPUT * INPUT; i++) {
    for (let c = 0; c < 3; c++) data[c * INPUT * INPUT + i] = rgba[i * 4 + c] / 255;
  }
  return data;
}

const area = (b: Box) => (b[2] - b[0]) * (b[3] - b[1]);
const overlap = (a: Box, b: Box) =>
  Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));

/** Text that sits in a bubble, each with its bubble, in manga reading order. Sound effects are left out. */
export function readDetections(labels: ArrayLike<number | bigint>, boxes: ArrayLike<number>, scores: ArrayLike<number>) {
  const hits = Array.from({ length: scores.length }, (_, i) => ({
    label: Number(labels[i]),
    score: scores[i],
    box: [0, 1, 2, 3].map((k) => Math.min(INPUT, Math.max(0, boxes[i * 4 + k]))) as Box,
  }))
    .filter((hit) => hit.score >= MIN_SCORE && area(hit.box) > 0)
    .sort((a, b) => b.score - a.score);

  // The same thing reported twice: keep the surer one.
  const kept: typeof hits = [];
  for (const hit of hits) {
    const twice = kept.some((other) => other.label === hit.label && overlap(other.box, hit.box) > 0.6 * area(hit.box));
    if (!twice) kept.push(hit);
  }

  const bubbles = kept.filter((hit) => hit.label === BUBBLE).map((hit) => hit.box);
  const texts = kept.filter((hit) => hit.label === TEXT_IN_BUBBLE).map((hit) => hit.box);
  const owner = (text: Box) => bubbles.find((bubble) => overlap(bubble, text) > 0.6 * area(text));
  const found: Found[] = texts.map((textBox) => {
    const bubble = owner(textBox);
    // A bubble holding two separate texts is painted text by text, or one would cover the other.
    const alone = bubble && texts.filter((other) => owner(other) === bubble).length === 1;
    return { textBox, bubble: alone ? bubble : undefined };
  });

  // Rows from top to bottom, right to left inside a row.
  const row = (f: Found) => Math.floor((f.textBox[1] + f.textBox[3]) / 2 / (INPUT / 5));
  return found.sort((a, b) => row(a) - row(b) || b.textBox[0] - a.textBox[0]);
}

/**
 * The inside of a bubble: everything of the paper's brightness that connects to the area around the text.
 * Returns its outline, or nothing when the result does not look like a closed bubble.
 */
export function outlineOf(rgba: ArrayLike<number>, bubble: Box, text: Box, rows = 18): Outline | undefined {
  const [x0, y0, x1, y1] = bubble.map(Math.round) as Box;
  const width = x1 - x0;
  const height = y1 - y0;
  if (width < 16 || height < 16) return;
  const light = (x: number, y: number) => {
    const i = (y * INPUT + x) * 4;
    return (rgba[i] * 3 + rgba[i + 1] * 6 + rgba[i + 2]) / 10;
  };

  // The ring just around the text is paper.
  const tx0 = Math.max(x0, Math.round(text[0]) - 2);
  const ty0 = Math.max(y0, Math.round(text[1]) - 2);
  const tx1 = Math.min(x1 - 1, Math.round(text[2]) + 2);
  const ty1 = Math.min(y1 - 1, Math.round(text[3]) + 2);
  const ring: [number, number][] = [];
  for (let x = tx0; x <= tx1; x++) ring.push([x, ty0], [x, ty1]);
  for (let y = ty0; y <= ty1; y++) ring.push([tx0, y], [tx1, y]);
  const levels = ring.map(([x, y]) => light(x, y)).sort((a, b) => a - b);
  const paper = levels[levels.length >> 1];

  const seen = new Uint8Array(width * height);
  const min = new Array<number>(height).fill(width);
  const max = new Array<number>(height).fill(-1);
  const queue: number[] = [];
  const visit = (x: number, y: number) => {
    if (x < x0 || y < y0 || x >= x1 || y >= y1) return;
    const at = (y - y0) * width + (x - x0);
    if (seen[at]) return;
    seen[at] = 1;
    if (Math.abs(light(x, y) - paper) > 40) return;
    min[y - y0] = Math.min(min[y - y0], x - x0);
    max[y - y0] = Math.max(max[y - y0], x - x0);
    queue.push(x, y);
  };
  for (const [x, y] of ring) visit(x, y);
  for (let head = 0; head < queue.length; head += 2) {
    const x = queue[head];
    const y = queue[head + 1];
    visit(x + 1, y);
    visit(x - 1, y);
    visit(x, y + 1);
    visit(x, y - 1);
  }

  const filled = min.reduce((sum, left, y) => sum + Math.max(0, max[y] - left + 1), 0);
  // A real balloon fills most of its box; less means an open shape or a busy background.
  if (filled < width * height * 0.45) return;

  const left: Outline = [];
  const right: Outline = [];
  for (let i = 0; i < rows; i++) {
    const y = Math.round((i / (rows - 1)) * (height - 1));
    if (max[y] < 0) continue;
    const at = Math.round((y / height) * 1000) / 10;
    left.push([Math.round((min[y] / width) * 1000) / 10, at]);
    right.push([Math.round(((max[y] + 1) / width) * 1000) / 10, at]);
  }
  return left.length >= 3 ? [...right, ...left.reverse()] : undefined;
}
