import { testOrigin } from './test-origin';

/** Turns what the user typed or shared into a web address, or null if it is not one. */
export function normalizeAddress(input: string): string | null {
  const text = input.trim();
  const shared = text.match(/https?:\/\/\S+/i)?.[0];
  const candidate = shared ?? (/^[^\s/]+\.[^\s/]{2,}(\/\S*)?$/.test(text) ? `https://${text}` : null);
  if (!candidate) return null;
  try {
    return new URL(candidate).toString();
  } catch {
    return null;
  }
}

const PRIVATE_HOST =
  /^(localhost|.*\.local|.*\.internal|0\.|10\.|127\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|\[)/i;

/** Image addresses come from untrusted pages: public https only. */
export function isAllowedImageUrl(value: string): boolean {
  try {
    const url = new URL(value);
    if (testOrigin && url.origin === testOrigin) return true;
    return url.protocol === 'https:' && !PRIVATE_HOST.test(url.hostname);
  } catch {
    return false;
  }
}

export function hostOf(value: string): string {
  try {
    return new URL(value).hostname;
  } catch {
    return '';
  }
}

/** Pages of one series share this: the address without its page number. */
export const seriesKey = (url: string) =>
  url.replace(/^[a-z]+:\/\//i, '').split(/[?#]/)[0].replace(/(\/\d+)?\/?$/, '');
