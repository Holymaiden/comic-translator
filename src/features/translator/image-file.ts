import { File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { fetch } from 'expo/fetch';

import type { Tile } from './geometry';
import { isAllowedImageUrl } from './url';

const MAX_BYTES = 15 * 1024 * 1024;
const MAX_WIDTH = 1600;
const MAX_CROP = 512;

export type PageContext = { referer: string; userAgent: string };

/** Downloads with the app's HTTP client, so page CORS rules do not apply. */
export async function downloadImage(url: string, context: PageContext, signal: AbortSignal) {
  if (!isAllowedImageUrl(url)) throw new Error('Image address not allowed');
  const response = await fetch(url, {
    signal,
    credentials: 'include',
    headers: { Referer: context.referer, 'User-Agent': context.userAgent },
  });
  if (!response.ok) throw new Error(`Image download failed (${response.status})`);
  if (!isAllowedImageUrl(response.url)) throw new Error('Image redirected to a blocked address');
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.byteLength > MAX_BYTES) throw new Error('Image is too large');

  return tempFile(bytes);
}

/** Stores pixels the page sent for an image only it can read. */
export const saveImage = (base64: string) => tempFile(Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)));

function tempFile(bytes: Uint8Array) {
  const file = new File(Paths.cache, `page-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
  file.create();
  // Synchronous on purpose: `write` returns a promise, and the hash used as cache key would see an empty file.
  file.writeSync(bytes);
  return file;
}

export async function imageSize(uri: string) {
  const { width, height } = await ImageManipulator.manipulate(uri).renderAsync();
  return { width, height };
}

/** One slice of the image as a JPEG file, shrunk to a size the model reads well. The caller deletes it. */
export async function tileToJpeg(uri: string, width: number, tile: Tile) {
  const context = ImageManipulator.manipulate(uri).crop({
    originX: 0,
    originY: tile.top,
    width,
    height: tile.height,
  });
  if (width > MAX_WIDTH) context.resize({ width: MAX_WIDTH });
  const image = await context.renderAsync();
  const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.85, base64: true });
  if (!saved.base64) throw new Error('Could not encode image');
  return { uri: saved.uri, width: saved.width, height: saved.height, base64: saved.base64, delete: () => new File(saved.uri).delete() };
}

/** One bubble cut out of a slice, with a little air around it so no character is clipped. */
export async function cropToBase64(
  image: { uri: string; width: number; height: number },
  [y0, x0, y1, x1]: readonly [number, number, number, number],
) {
  const pad = Math.max(8, image.width * 0.012);
  const originX = Math.max(0, Math.floor((x0 / 1000) * image.width - pad));
  const originY = Math.max(0, Math.floor((y0 / 1000) * image.height - pad));
  const width = Math.min(image.width - originX, Math.ceil(((x1 - x0) / 1000) * image.width + pad * 2));
  const height = Math.min(image.height - originY, Math.ceil(((y1 - y0) / 1000) * image.height + pad * 2));

  const context = ImageManipulator.manipulate(image.uri).crop({ originX, originY, width, height });
  if (Math.max(width, height) > MAX_CROP) context.resize(width > height ? { width: MAX_CROP } : { height: MAX_CROP });
  const saved = await (await context.renderAsync()).saveAsync({ format: SaveFormat.JPEG, compress: 0.85, base64: true });
  new File(saved.uri).delete();
  if (!saved.base64) throw new Error('Could not encode image');
  return saved.base64;
}
