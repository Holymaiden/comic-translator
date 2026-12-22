/**
 * End-to-end tests serve a comic page and a fake Gemini from the developer's machine.
 * Only honored in development builds, so release builds keep the public-https rule.
 */
export const testOrigin: string | undefined =
  typeof __DEV__ !== 'undefined' && __DEV__ ? process.env.EXPO_PUBLIC_E2E_ORIGIN : undefined;
