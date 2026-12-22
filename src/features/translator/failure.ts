import { GeminiError } from './gemini';

/** Why one image failed, in words the reader can act on. */
export function failureReason(error: Error) {
  if (error instanceof GeminiError) {
    if (error.kind === 'server') return 'server Gemini sedang penuh';
    if (error.kind === 'blocked') return 'Gemini menolak isi halaman ini';
    if (error.kind === 'response') return 'jawaban Gemini tidak terbaca';
  }
  if (/download failed|Image address|redirected/i.test(error.message)) return 'situs menolak unduhan gambar';
  if (/too large/i.test(error.message)) return 'gambar terlalu besar';
  if (/network|fetch|connect|timed? ?out/i.test(error.message)) return 'koneksi terputus';
  return 'gambar tidak bisa diproses';
}
