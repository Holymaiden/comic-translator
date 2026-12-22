import { expect, test } from 'bun:test';

import { failureReason } from './failure';
import { GeminiError } from './gemini';

test('each failure says what went wrong', () => {
  expect(failureReason(new Error('Image download failed (403)'))).toBe('situs menolak unduhan gambar');
  expect(failureReason(new GeminiError('server', 'x'))).toBe('server Gemini sedang penuh');
  expect(failureReason(new TypeError('Network request failed'))).toBe('koneksi terputus');
  expect(failureReason(new Error('boom'))).toBe('gambar tidak bisa diproses');
});
