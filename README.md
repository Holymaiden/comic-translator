# Penerjemah Komik

Android app that opens a comic page in a built-in browser and draws Indonesian or English
translations over the speech bubbles, using your own Gemini API key.

## Run

```bash
pnpm install
pnpm android
```

Then open Settings in the app and paste a key from <https://aistudio.google.com>.

## Check

```bash
pnpm test        # unit tests
pnpm typecheck
pnpm lint
```

### End to end (Maestro, Android emulator)

The flows use a local fixture server that serves a comic page and a fake Gemini API, so they cost
no quota. Start an emulator, then in two terminals:

```bash
pnpm e2e:server
```

```bash
EXPO_PUBLIC_E2E_ORIGIN=http://10.0.2.2:4599 pnpm android
```

With the app running, `pnpm e2e`. The variable is ignored by release builds.
Restart Metro without it before using real sites.

## Layout

```
src/app                  routes only (Expo Router)
src/screens              screen bodies: home, reader, settings
src/components           shared UI: button, icon button, text field
src/features/translator  queue, Gemini client, image handling, page overlay script, cache
src/stores               persisted settings (zustand)
e2e, .maestro            fixture server and end-to-end flows
```

Stack: Expo, Expo Router, Uniwind (Tailwind 4), TanStack Query, zustand, zod.

## Flow

The reader injects `overlay-script.ts` into the page. It reports comic-sized images; the app
downloads each one, cuts very tall strips into tiles, sends them to Gemini, caches the result by
image hash, and posts the boxes back to the page, which draws them without modifying the images.

## Not supported yet

Canvases the page is not allowed to read back (cross-origin) and scrambled image pieces, inpainting
of text over artwork, a bubble detection model and a bundled comic font.

## Translation engines

Chosen in Pengaturan.

- **Gambar (Gemini):** needs an API key. Translates speech bubbles and narration boxes only.
- **Teks (Gemini):** ML Kit finds the text on the device; only the cut-out bubbles go to Gemini, which reads
  and translates them. Read-ahead pages share one request, and names are remembered per series.
- **Di HP:** Google ML Kit OCR and translation, no key or quota, images stay on the device. The source
  language (Japanese or Chinese) is set by hand. Each language model (about 30 MB) downloads on first use.
  Names and vertical text are often wrong, text outside bubbles is translated too, and boxes are always
  white with black text. Needs a development build (native module).

Translations are cached on the device for 7 days, so returning to a page costs no request.

On sites set to translate automatically, numbered readers (`/1/`, `/2/`, ...) have the next three pages
translated in the background.

When the Gemini quota or the daily limit runs out, the rest of the page is translated on the device.

## Release build

```bash
pnpm expo run:android --variant release
```

The APK is signed with the debug key: fine for your own phone, not for publishing.
