<p align="center">
  <img src="assets/images/icon.png" width="112" alt="Ikon Penerjemah Komik">
</p>

<h1 align="center">Penerjemah Komik</h1>

<p align="center">
  Baca komik di web, teks di dalam bubble langsung diterjemahkan ke bahasa Indonesia atau Inggris.
</p>

<p align="center">
  <a href="https://github.com/Holymaiden/comic-translator/actions/workflows/ci.yml"><img src="https://github.com/Holymaiden/comic-translator/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <img src="https://img.shields.io/badge/platform-Android-3DDC84" alt="Android">
  <img src="https://img.shields.io/badge/Expo-SDK%2058-000020" alt="Expo SDK 58">
</p>

<p align="center">
  <img src="docs/reader.jpg" width="300" alt="Halaman uji dengan teks Jepang yang sudah diterjemahkan">
</p>

## Fitur

- Browser bawaan: buka halaman komik, terjemahan digambar di atas bubble. Ketuk bubble untuk melihat teks asli.
- Deteksi bubble di perangkat (ONNX), teks asli ditutup mengikuti bentuk bubble.
- Tiga mesin terjemahan, termasuk satu yang berjalan sepenuhnya di HP.
- Otomatis per situs, dan tiga halaman berikutnya disiapkan di belakang layar.
- Daftar nama karakter per seri, supaya nama konsisten.
- Cache 7 hari: membuka ulang halaman tidak memakai kuota.
- Pindah ke terjemahan di perangkat saat kuota Gemini habis.
- Pemblokir iklan sederhana. Kunci API disimpan di Keystore perangkat.

## Mesin terjemahan

| Mesin | Cara kerja | Butuh kunci API |
| --- | --- | --- |
| **Teks** (disarankan) | Bubble dicari di HP, hanya potongan bubble yang dikirim ke Gemini | Ya |
| **Gambar** | Seluruh gambar dikirim ke Gemini; paling lambat | Ya |
| **Di HP** | OCR dan terjemahan ML Kit; gambar tidak keluar dari HP, kualitas lebih rendah | Tidak |

Bahasa sumber yang didukung: Jepang dan Mandarin.

## Menjalankan

Butuh Node 22 ke atas, pnpm, Bun (untuk test), dan Android SDK. Aplikasi memakai modul native,
jadi tidak bisa dijalankan di Expo Go.

```bash
pnpm install
pnpm android
```

Lalu buka Pengaturan di aplikasi dan tempel kunci dari <https://aistudio.google.com>.

### APK rilis

```bash
pnpm expo run:android --variant release
```

APK ditandatangani dengan kunci debug: cukup untuk HP sendiri, bukan untuk dipublikasikan di toko aplikasi.

## Pemeriksaan

```bash
pnpm test
pnpm typecheck
pnpm lint
```

Alur end-to-end di `.maestro/` dan `e2e/` belum diperbarui mengikuti antarmuka terbaru.

## Struktur

```
src/app                  route (Expo Router)
src/screens              isi layar: beranda, pembaca, pengaturan
src/components           komponen UI bersama
src/features/translator  antrean, klien Gemini, detektor, script overlay, cache
src/stores               pengaturan tersimpan (zustand)
assets/models            model detektor bubble
patches                  perbaikan build untuk onnxruntime-react-native
```

Teknologi: Expo, Expo Router, Uniwind (Tailwind 4), TanStack Query, zustand, zod, ML Kit, ONNX Runtime.

Pembaca menyuntikkan `overlay-script.ts` ke halaman. Script melaporkan gambar berukuran komik;
aplikasi mengunduhnya, mencari bubble, menerjemahkan, menyimpan hasil berdasarkan hash gambar,
lalu mengirim kotak teks kembali ke halaman. Gambar asli tidak diubah.

## Keterbatasan

- Situs yang mengunci gambarnya (canvas yang tidak boleh dibaca) tidak bisa diterjemahkan.
- Prefetch hanya untuk alamat bernomor (`/1/`, `/2/`) dengan gambar yang sudah tertulis di HTML.
- Baru diuji di emulator Android, belum di iOS.

## Penggunaan

Untuk bacaan pribadi. Hormati hak cipta, ketentuan situs, dan ketentuan layanan Gemini.

## Kredit

Model deteksi bubble dari
[ogkalu/comic-text-and-bubble-detector](https://huggingface.co/ogkalu/comic-text-and-bubble-detector)
(Apache-2.0), lihat [assets/models](assets/models/README.md).
