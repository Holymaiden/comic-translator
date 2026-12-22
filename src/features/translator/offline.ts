import TextRecognition, { TextRecognitionScript } from '@react-native-ml-kit/text-recognition';
import TranslateText, { TranslateLanguage } from '@react-native-ml-kit/translate-text';

import type { GeminiBlock, Language } from './gemini';
import { applyGlossary, groupLines } from './group-lines';

export type SourceLanguage = 'ja' | 'zh';

export class OfflineError extends Error {}

export type Bubble = { text: string; original: string; box_2d: GeminiBlock['box_2d'] };

/** OCR on the device: one entry per bubble, boxes on the same 0-1000 scale Gemini uses. */
export async function readBubbles(
  image: { uri: string; width: number; height: number },
  source: SourceLanguage,
  glossary: string,
): Promise<Bubble[]> {
  const script = source === 'ja' ? TextRecognitionScript.JAPANESE : TextRecognitionScript.CHINESE;
  const { blocks } = await TextRecognition.recognize(image.uri, script);
  const lines = blocks.flatMap((block) => block.lines).flatMap((l) => (l.frame ? [{ text: l.text, ...l.frame }] : []));

  return groupLines(lines).map((group) => ({
    text: applyGlossary(group.text, glossary),
    original: group.text,
    box_2d: [
      (group.top / image.height) * 1000,
      (group.left / image.width) * 1000,
      (group.bottom / image.height) * 1000,
      (group.right / image.width) * 1000,
    ],
  }));
}

/** ponytail: the original colors are not sampled; bubbles are nearly always black on white. */
export const plainBlock = ({ box_2d, original }: Bubble, text: string): GeminiBlock => ({
  box_2d,
  original,
  text,
  background: '#ffffff',
  color: '#000000',
});

/** Translation on the device, one bubble at a time. */
export async function translateOnDevice(bubbles: Bubble[], source: SourceLanguage, language: Language, signal: AbortSignal) {
  const found: GeminiBlock[] = [];
  for (const bubble of bubbles) {
    signal.throwIfAborted();
    let text: string;
    try {
      // The language model (about 30 MB) is downloaded once, on first use.
      text = (await TranslateText.translate({
        text: bubble.text,
        sourceLanguage: source as TranslateLanguage,
        targetLanguage: language as TranslateLanguage,
        downloadModelIfNeeded: true,
      })) as string;
    } catch (error) {
      throw new OfflineError('Translation failed', { cause: error });
    }
    found.push(plainBlock(bubble, text));
  }
  return found;
}
