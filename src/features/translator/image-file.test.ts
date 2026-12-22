import { expect, mock, test } from 'bun:test';

// The real `write` is asynchronous, so the bytes must already be there when saveImage returns.
let written = 0;
mock.module('expo-file-system', () => ({
  Paths: { cache: 'file:///cache' },
  File: class {
    create() {}
    write() {
      return Promise.resolve();
    }
    writeSync(bytes: Uint8Array) {
      written = bytes.length;
    }
  },
}));
mock.module('expo-image-manipulator', () => ({ ImageManipulator: {}, SaveFormat: {} }));
mock.module('expo/fetch', () => ({ fetch }));

test('a saved image is complete as soon as it is returned', async () => {
  const { saveImage } = await import(`./image-file${'?real'}`);
  saveImage('QUJD');
  expect(written).toBe(3);
});
