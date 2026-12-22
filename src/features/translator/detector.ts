import { Asset } from 'expo-asset';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { File } from 'expo-file-system';
import { decode } from 'jpeg-js';
import { NativeModules } from 'react-native';
import type { InferenceSession } from 'onnxruntime-react-native';

import model from '../../../assets/models/comic-detector.onnx';
import { INPUT, outlineOf, readDetections, toTensor, type Box, type Outline } from './bubbles';

type Scaled = [number, number, number, number];
/** Boxes are [ymin, xmin, ymax, xmax] on a 0-1000 scale, like Gemini's. */
export type Detected = { textBox: Scaled; bubble?: { box: Scaled; outline: Outline } };

let loading: Promise<{ session: InferenceSession; ort: typeof import('onnxruntime-react-native') } | null> | undefined;

/** Null in builds without the native module; the caller then finds text by OCR instead. */
function load() {
  loading ??= (async () => {
    // Checked first: Metro reports an error thrown while loading a module as fatal, even inside try.
    if (!NativeModules.Onnxruntime) return null;
    try {
      // Required here, not imported: loading the package without its native half throws.
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const ort = require('onnxruntime-react-native') as typeof import('onnxruntime-react-native');
      const asset = await Asset.fromModule(model).downloadAsync();
      return { ort, session: await ort.InferenceSession.create(asset.localUri!.replace('file://', '')) };
    } catch (error) {
      if (__DEV__) console.log('bubble detector unavailable', error);
      return null;
    }
  })();
  return loading;
}

const scaled = ([x0, y0, x1, y1]: Box) => [y0, x0, y1, x1].map((n) => (n / INPUT) * 1000) as Scaled;

export async function detectBubbles(uri: string): Promise<Detected[] | null> {
  const loaded = await load();
  if (!loaded) return null;
  const { ort, session } = loaded;

  const square = await ImageManipulator.manipulate(uri).resize({ width: INPUT, height: INPUT }).renderAsync();
  const saved = await square.saveAsync({ format: SaveFormat.JPEG, compress: 0.92, base64: true });
  new File(saved.uri).delete();
  const { data: rgba } = decode(Uint8Array.from(atob(saved.base64!), (c) => c.charCodeAt(0)), { useTArray: true });

  const out = await session.run({
    images: new ort.Tensor('float32', toTensor(rgba), [1, 3, INPUT, INPUT]),
    orig_target_sizes: new ort.Tensor('int64', BigInt64Array.from([BigInt(INPUT), BigInt(INPUT)]), [1, 2]),
  });
  const found = readDetections(
    out.labels.data as BigInt64Array,
    out.boxes.data as Float32Array,
    out.scores.data as Float32Array,
  );

  return found.map(({ textBox, bubble }) => {
    const outline = bubble && outlineOf(rgba, bubble, textBox);
    return { textBox: scaled(textBox), bubble: outline ? { box: scaled(bubble!), outline } : undefined };
  });
}
