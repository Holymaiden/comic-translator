/** A vertical slice of a tall image, in source pixels. A block belongs to the slice if its center is in [ownFrom, ownTo). */
export type Tile = { top: number; height: number; ownFrom: number; ownTo: number };

/** Box as fractions (0..1) of the whole image. */
export type Rect = { x: number; y: number; w: number; h: number };

/**
 * Long webtoon strips are cut into overlapping slices so the model does not downscale them
 * into unreadable text. Ordinary pages stay whole (one request).
 */
export function tilesFor(width: number, height: number): Tile[] {
  if (height <= 2400 || height <= width * 2.5) {
    return [{ top: 0, height, ownFrom: 0, ownTo: height }];
  }
  const size = Math.round(width * 2);
  const overlap = Math.round(size * 0.1);
  const tiles: Tile[] = [];
  for (let top = 0; ; top += size - overlap) {
    const last = top + size >= height;
    tiles.push({
      top,
      height: last ? height - top : size,
      ownFrom: top === 0 ? 0 : top + overlap / 2,
      ownTo: last ? height : top + size - overlap / 2,
    });
    if (last) return tiles;
  }
}

/** Gemini boxes are [ymin, xmin, ymax, xmax] on a 0..1000 scale, relative to the tile it saw. */
export function toImageRect(
  box: readonly [number, number, number, number],
  tile: Tile,
  imageHeight: number,
): Rect | null {
  const clamp = (n: number) => Math.min(1000, Math.max(0, n));
  const [y0, x0, y1, x1] = box.map(clamp);
  if (x1 <= x0 || y1 <= y0) return null;

  const top = tile.top + (y0 / 1000) * tile.height;
  const bottom = tile.top + (y1 / 1000) * tile.height;
  const center = (top + bottom) / 2;
  if (center < tile.ownFrom || center >= tile.ownTo) return null;

  return { x: x0 / 1000, y: top / imageHeight, w: (x1 - x0) / 1000, h: (bottom - top) / imageHeight };
}
