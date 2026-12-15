# Pak Arif · tiga benda (jalur opt-in *handling*)

Satu karakter berjalan ke meja, mengambil, menunjukkan, lalu mengembalikan tiga benda: botol Ø5,2 cm, jeruk Ø10,8 cm,
kotak 8,4×7,4×12 cm. Durasinya 16 detik (384 frame, 24 fps, 1200×900), dengan dialog bahasa Indonesia.

| Berkas | Isi |
|---|---|
| `scene.json` | data adegan: karakter, meja, benda (bentuk padat yang digenggam engine), koreografi (frame mulai/selesai, putaran saat ditunjukkan) |
| `fixture.ts` | mengubah `scene.json` menjadi nilai Rigo |
| `direction.ts` | arahan adegan: set, model benda, kamera tiap mode, ekspresi, kedipan, lip-sync |
| `app.ts`, `view.html` | halaman interaktif; hanya impor publik (`@usemosio/rigo`, `/figure`, `/locomotion`) |
| `build.ts` | membundel halaman dari paket yang sudah dibangun (`dist/`, lewat `exports`) |
| `tools/` | audit per frame, ekspor MP4 + uji seek, perbandingan, still |
| `variants/` | uji variasi (ukuran/posisi benda berubah) dan uji target tak terjangkau |
| `assets/` | `dialog.wav`, `phones.json` (timing fonem), lisensi Three.js |

## Reproduksi

```bash
npm ci
npm run build:lib
node examples/handling/pak-arif/build.ts out/v5/Pak-Arif-Engine.html
node examples/handling/pak-arif/tools/audit.ts out/v5/Pak-Arif-Engine.html out/v5/audit-main.json
node examples/handling/pak-arif/tools/export.ts out/v5/Pak-Arif-Engine.html out/v5/Pak-Arif-Engine.mp4
node examples/handling/pak-arif/tools/compare.ts grip out/v5/Pak-Arif-Engine.html out/v5/Pak-Arif-Engine-Grip.mp4
node examples/handling/pak-arif/tools/compare.ts beforeafter out/v5/Pak-Arif-Engine.html out/v5/Pak-Arif-BeforeAfter.mp4
node examples/handling/pak-arif/tools/audit.ts out/v5/Pak-Arif-Engine.html out/v5/audit-variation.json examples/handling/pak-arif/variants/variation.json
node examples/handling/pak-arif/tools/audit.ts out/v5/Pak-Arif-Engine.html out/v5/audit-unreachable.json examples/handling/pak-arif/variants/unreachable.json
```

Butuh Playwright Chromium (atau `CHROME_BIN`) dan FFmpeg. Di halaman, `?renderer=default` menampilkan renderer bawaan,
dan `?variant=<json>` memuat varian.

## Yang khusus untuk Pak Arif (hanya di folder ini)

Ini mencakup:
- karakter;
- tata letak meja dan benda;
- waktu tiap aksi;
- putaran dan titik tunjuk tiap benda (`present`);
- ekspresi, kedipan, dialog;
- kamera;
- set;
- model visual botol, jeruk dan kotak.

Engine tidak mengenal nama, indeks benda, koordinat meja maupun timestamp mana pun.

## Kredit dan lisensi

- Rigo by Mosio.
- three-procedural-locomotion v0.11.1 © 2026 Pablo Mesquida (MIT). Disalin di `src/adopted/locomotion`; lihat
  `ORIGIN.md`.
- Three.js r172 (MIT).
- Ide artikulasi tangan dari apekshik/procedural-arm-rig, tanpa penyalinan kode.
- Suara demo sintetis Piper id_ID-news_tts-medium. Data INDspeech_NEWS_TTS (ATR Japan, Sakti et al.) berlisensi
  **CC BY-NC-SA 4.0, nonkomersial**. Jangan gunakan suara atau demo ini dalam produk komersial. Aset ini tidak masuk
  paket npm.
