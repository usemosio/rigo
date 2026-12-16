# V5.2.1 + V5.3 — Stabilisasi dan sistem karakter terpadu

Branch `dev/v5.3`, dari `main` (c1764a1). Semua commit lokal: belum di-push, belum di-merge, belum dipublikasikan ke
npm. Kontrak API v1 dipertahankan. Semua perubahan aditif, dan consumer lama berjalan tanpa diubah.

## 1. Ringkasan

- **V5.2.1:**
  - Instalasi sekarang portabel: tidak ada lagi path mesin.
  - Siklus hidup player dirapikan, dengan uji regresi di browser.
  - Joni divalidasi dari folder bersih memakai CLI Mosio asli.
  - README, API dan skill disinkronkan.
- **V5.3:**
  - Karakter sekarang berupa JSON berversi (`rigo.character/1`).
  - Satu tabel parameter menjadi sumber tunggal untuk validasi, dokumentasi, JSON Schema dan metadata UI.
  - Tambahan: `generateCharacter` (seeded), empat foundation, dan `capabilities()`.
  - Karakter tanpa tangan artikulasi mendapat jalur gerak *basic*. Jalur ini memakai verb `shot()` yang sudah ada,
    bukan API ketiga.
  - Aksi yang tidak didukung ditolak dengan pesan yang jelas, tidak pernah diganti diam-diam.
  - Benchmark komparatif empat foundation sudah dirender dan diperiksa secara visual.

## 2. Status per kemampuan

| Kemampuan | Status | Bukti |
|---|---|---|
| Instalasi portabel (Joni: `file:../../..`, lockfile tanpa path tmp) | Diimplementasikan, diverifikasi | `tools/joni-clean.ts` dari folder bersih |
| Lifecycle player: dispose idempoten, listener mati saat dispose, mount ulang tanpa menumpuk listener, gagal init dibersihkan, banyak instance, WebGL dilepas | Diimplementasikan, diverifikasi | `npm run test:player`: 7 skenario, 30× create/dispose, tanpa peringatan WebGL |
| `mountMosio` (delayFrame, `fail('E_RIGO_SETUP')`), seek langsung | Diverifikasi dengan CLI Mosio asli | Hash frame urutan acak = urutan replay (Joni dan Bu Sri) |
| Kamera perspektif host (`camera`) | Experimental, diverifikasi visual | Joni di Taman |
| Skema JSON berversi, validasi, save/load | Diimplementasikan, diverifikasi | `test/characters.test.ts` |
| Metadata kustomisasi (label, tipe, default, opsi, min/max, rentang teruji, grup, aturan dependensi) | Diimplementasikan; dokumen digenerate dan dicek basi di test | `docs/CHARACTER-SCHEMA.md`, `docs/character.schema.json` |
| `generateCharacter` (deterministik, beragam, override menang, tanpa `Math.random`) | Diimplementasikan, diverifikasi | Test memakai `Math.random` yang melempar error; 12 seed → ≥ 11 hasil berbeda per foundation |
| `capabilities()` (motion, ekspresi, tangan, attachment, objek, lip-sync, kustomisasi) | Diimplementasikan, diverifikasi | `examples/foundations/CAPABILITIES.md` |
| Penolakan aksi yang tidak didukung | Diimplementasikan, diverifikasi | `scene()` menyebut aksi, jalur gerak, jenis tangan dan alasannya |
| Foundation stylized dan cartoon (jalur handling V5.1) | Diverifikasi | Benchmark dan consumer: jalan, lambai, bicara, objek |
| Foundation stickman dan blocky (jalur basic) | **Experimental** | Benchmark: jalan, berhenti, tatap, lambai, reaksi, bicara, putar, pergi |
| Objek, kepalan, dan `drink`/`place` untuk stickman/blocky | **Unsupported**, ditolak eksplisit | Test dan matriks |

## 3. Validasi (dijalankan, bukan diasumsikan)

| Cek | Hasil |
|---|---|
| `npm test` | **153/153** (144 lama + 9 test karakter) |
| `node tools/integration.ts` | **PASS**: 41 langkah, 0 FAIL. Sekarang setiap `.scene.ts` yang dikirim di paket ikut menjalani verify + still |
| Jalur default vs `main` (c1764a1) | still **identik byte 17/17**: Pak Arif cup, inflation, street-food, stickman, robot (kepala kotak), nenek, mascot |
| `tools/consumer-short.ts` (fixture kontrak v1, source tidak diubah sejak `main`) | **PASS** (render + `verify full`) |
| `tools/joni-clean.ts` + CLI Mosio | **PASS**: check, frames (seekHashesEqual = true), stills, render |
| `tools/consumer-characters.ts` + CLI Mosio (consumer baru, folder bersih, tarball) | **PASS 14/14**: alur karakter, `rigo verify core/still/render/verify full`, lalu Mosio check/frames/stills/render; seekHashesEqual = true |
| `npm run test:player` | **PASS** |
| Paket | 521 file, 869 kB; tanpa WAV/MP3/MP4 dan tanpa path mesin |

Inspeksi visual (bukan hanya angka) dilakukan pada:
- contact sheet benchmark;
- sheet empat sudut pandang;
- frame video perbandingan;
- stills Mosio consumer;
- stills blocky sebelum dan sesudah perbaikan.

## 4. Benchmark empat foundation

Satu skrip (`examples/foundations/bench.ts`) dengan panggung, cahaya dan kamera yang sama. Urutannya: Idle → Walk →
Stop → Look → Wave → React → Speak → Show cup (hanya stylized dan cartoon) → Turn → Walk away. Hasilnya:
- `out/v53/foundations-comparison.mp4` (grid 2×2, 1280×1280, 16 s);
- `foundations-contact-sheet.png`;
- `foundations-views.png` (depan, 3/4, samping, belakang).

Pengamatan:
- **Keempatnya:** semua beat terbaca, kaki menapak lantai, dan tatapan ke kamera jelas.
- **Stylized dan cartoon:** perilakunya sama dengan V5.1. Lengan, siku, pergelangan dan jari tetap dari jalur
  handling, dan cangkir diangkat lalu dikembalikan.
- **Stickman dan blocky:** gerak jalan dan isyarat datang dari sistem `shot()`. Jalannya lebih cepat, jadi mereka
  keluar frame lebih awal. Saat bicara, satu lengan terangkat ke samping (gesture bicara bawaan).
- **Sudut pandang:**
  - wajah stickman berupa piringan datar, sehingga dari samping terlihat sebagai garis;
  - mata besar kartun menonjol keluar garis kepala saat profil;
  - torso blocky masih panjang, mirip jubah.

## 5. Perubahan engine (kecil, generik)

- `capabilities()` dan `scene()` memakai default yang sama: `hands` kosong berarti `'articulated'`. Ini kontrak scene
  V5.2.
- `scene()` tidak lagi menolak semua karakter tanpa tangan artikulasi. Sekarang ia memeriksa per aksi.
- Jalur basic memetakan aksi scene ke verb yang sudah ada:

  | Aksi scene | Verb `shot()` |
  |---|---|
  | jalan | `walkTo` + `turn` |
  | wave | `wave` |
  | point | `point` |
  | palm | `present` |
  | look | `glanceAt` |
  | speech | `speak` + visem |

- Opsi aditif di figure: `head.material` (`look.headMaterial`). Kepala kotak tetap memakai material baju secara
  default, sehingga robot tidak berubah (identik byte). Blocky memakai `'skin'`.
- Tidak ada hack khusus karakter di core.

## 6. Keterbatasan yang diketahui

- Jalur basic belum memakai locomotion yang diadopsi. Jalannya memakai walk sistem `shot()` dengan foot-locking,
  tetapi kualitasnya di bawah jalur handling.
- Tanpa tangan artikulasi, tidak ada objek dan tidak ada kepalan. `palm` disederhanakan menjadi gesture `present`.
- Satu karakter per scene, satu meja, dan satu tangan per objek.
- Variasi generator terbatas pada palet dan rentang yang dikurasi. Tidak ada desain proprietary.
- Lip-sync dari `text` masih perkiraan. Untuk sinkron yang tepat, berikan `phones` dari TTS.
- Opsi `camera` host masih experimental, dan `view()` hanya ortografis.
- **Belum diverifikasi:**
  - render di renderer Mosio yang di-hosting (cloud); yang sudah dijalankan hanya CLI lokal;
  - perilaku WebGL pada renderer software di cloud.

## 7. Rekomendasi milestone berikutnya

1. Pindahkan stickman dan blocky ke locomotion yang diadopsi, dengan tangan "grip" sederhana supaya bisa memegang
   objek tanpa jari.
2. Perbaikan tampilan:
   - wajah stickman sebagai billboard atau piringan yang mengikuti kamera;
   - mata kartun yang dipotong garis kepala saat profil;
   - pinggang dan torso blocky yang lebih pendek.
3. Verifikasi render di Mosio cloud, dengan bundle Rigo sebagai shared asset.
4. Banyak karakter per scene di API `scene()`, dengan tetap memakai jalur `shot()` di bawahnya.
5. Agen baru (hanya diberi tarball dan skill) diminta membuat karakter dari foundation, lalu menyematkannya di Mosio.
   Ini menguji SKILL.md dan `characters.md`.

## 8. Reproduksi

```bash
npm test
```

```bash
node tools/integration.ts
```

```bash
node tools/consumer-short.ts out/consumer-short
```

```bash
MOSIO_BIN=/path/to/mosio node tools/joni-clean.ts out/joni-clean
```

```bash
MOSIO_BIN=/path/to/mosio node tools/consumer-characters.ts out/consumer-characters
```

```bash
node tools/foundations-bench.ts
```

```bash
node tools/character-docs.ts --check
```

Bukti ringan (JSON, JPG) ada di `docs/v53/evidence/`. MP4 dan tarball tidak masuk repo.
