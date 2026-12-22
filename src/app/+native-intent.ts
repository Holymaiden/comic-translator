import { clearSharedPayloads, getSharedPayloads } from 'expo-sharing';

import { normalizeAddress } from '@/features/translator/url';

/** "Share" from another browser (Opera, Chrome) opens the shared page in the reader. */
export function redirectSystemPath({ path }: { path: string; initial: boolean }) {
  try {
    if (new URL(path).hostname !== 'expo-sharing') return path;
    const address = getSharedPayloads()
      .map((payload) => normalizeAddress(payload.value))
      .find(Boolean);
    clearSharedPayloads();
    return address ? `/reader?url=${encodeURIComponent(address)}` : '/';
  } catch {
    return '/';
  }
}
