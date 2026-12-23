<p align="center">
  <img src="assets/images/icon.png" width="112" alt="Penerjemah Komik icon">
</p>

<h1 align="center">Penerjemah Komik</h1>

<p align="center">
  Read comics on the web with the speech bubbles translated into Indonesian or English as you go.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/platform-Android-3DDC84" alt="Android">
  <img src="https://img.shields.io/badge/Expo-SDK%2058-000020" alt="Expo SDK 58">
  <img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT license">
</p>

<p align="center">
  <img src="docs/reader.jpg" width="300" alt="A test page with Japanese bubbles translated into Indonesian">
</p>

## Features

- Built-in browser: open a comic page and the translation is drawn over the bubbles. Tap a bubble to see the original text.
- On-device bubble detection (ONNX); the original text is covered following the shape of the bubble.
- Three translation engines, one of which runs entirely on the phone.
- Automatic translation per site, with the next three pages prepared in the background.
- Character names remembered per series, so they stay consistent.
- 7-day cache: reopening a page costs no quota.
- Falls back to on-device translation when the Gemini quota runs out.
- Basic ad blocking. The API key is stored in the device Keystore.

The app's interface is in Indonesian.

## Translation engines

| Engine (in-app name) | How it works | API key |
| --- | --- | --- |
| **Teks** (recommended) | Bubbles are found on the phone and only the cut-out bubbles are sent to Gemini | Required |
| **Gambar** | The whole image is sent to Gemini; the slowest option | Required |
| **Di HP** | ML Kit OCR and translation; images never leave the phone, lower quality | Not needed |

Supported source languages: Japanese and Chinese.

## Getting started

You need Node 22 or newer, pnpm, Bun (for the tests) and the Android SDK. The app uses native
modules, so it does not run in Expo Go.

```bash
pnpm install
pnpm android
```

Then open Settings (Pengaturan) in the app and paste a key from <https://aistudio.google.com>.

### Release APK

```bash
pnpm expo run:android --variant release
```

The APK is signed with the debug key: fine for your own phone, not for publishing to an app store.

## Checks

```bash
pnpm test
pnpm typecheck
pnpm lint
```

The end-to-end flows in `.maestro/` and `e2e/` are out of date with the current interface.

## Project layout

```
src/app                  routes (Expo Router)
src/screens              screen bodies: home, reader, settings
src/components           shared UI components
src/features/translator  queue, Gemini client, detector, overlay script, cache
src/stores               persisted settings (zustand)
assets/models            bubble detection model
patches                  build fixes for onnxruntime-react-native
```

Stack: Expo, Expo Router, Uniwind (Tailwind 4), TanStack Query, zustand, zod, ML Kit, ONNX Runtime.

The reader injects `overlay-script.ts` into the page. The script reports comic-sized images; the app
downloads them, finds the bubbles, translates them, caches the result by image hash and sends the
text boxes back to the page. The original images are not modified.

## Limitations

- Sites that lock their images (canvases that cannot be read) cannot be translated.
- Read-ahead only works for numbered URLs (`/1/`, `/2/`) whose images are in the HTML.
- Tested on an Android emulator only, not on iOS.

## Usage

For personal reading. Respect copyright, each site's terms and the Gemini terms of service.

## Credits

Bubble detection model from
[ogkalu/comic-text-and-bubble-detector](https://huggingface.co/ogkalu/comic-text-and-bubble-detector)
(Apache-2.0), see [assets/models](assets/models/README.md).

## License

[MIT](LICENSE). The bubble detection model keeps its own license (Apache-2.0).
