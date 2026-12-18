# V5.5: kesiapan produksi

Branch: `dev/v5.3`. SHA: commit yang memuat laporan ini (lihat `git log -1 -- docs/v55/REPORT.md`). Sudah di-push ke `main` atas persetujuan pemilik. Belum dipublikasikan ke npm. Kontrak API v1 tetap berlaku dan semua perubahan bersifat aditif. Untuk scene tanpa fitur baru, jalur
lama tetap identik byte dengan `main`.

Laporan ini meneruskan `docs/v54/REPORT.md` (Three.js native, multi-aktor, Kopi Siapa) dan `docs/v53/REPORT.md`
(sistem karakter). Checklist persisten: `docs/v55/CHECKLIST.md`.

## 1. Ringkasan

- **Serah-terima antar-karakter (handover).** Satu aktor memakai `give: { actor }`, aktor lain `from: '<pemberi>'`.
  - Waktu mulai penerima diturunkan otomatis.
  - Pemberi menahan objek diam di titik serah.
  - Jari penerima menutup ke objek atau ke tangan pemberi, mana yang lebih dulu, sehingga tidak ada tangan yang
    menembus tangan lain (diukur 0,00 mm).
  - Kepemilikan berpindah tepat sekali, saat jari pemberi sudah terbuka.
- **Objek tetap di tempat terakhirnya.** Mengambil lagi setelah `place` atau setelah handover dimulai dari posisi
  terakhir objek, baik oleh aktor yang sama maupun aktor lain.
- **Diagnostik ruang.**
  - `ACTORS_OVERLAP`: dua tubuh saling tembus.
  - `ACTOR_IN_TABLE`: tubuh menembus meja.
  - `HANDOVER_INCOMPLETE`: titik serah di luar jangkauan, beserta seberapa dekat aktor harus berdiri.
- **Lip-sync dari timestamp TTS.** `phonesFromAlignment(alignment, offset)` membaca `alignment` ElevenLabs.
- **Overlapping action** di lapisan acting:
  - bahu memimpin, siku dan tangan menyusul;
  - jari menutup berurutan;
  - lengan yang bergerak lebih sedikit mulai belakangan;
  - tangan bergerak melengkung.
- **Video produksi "Kopi Terakhir"** (26 detik, Mosio):
  - empat karakter dan dua handover;
  - insert tangan, close-up, dan subtitle;
  - audio yang disintesis dari kode;
  - revisi terarah lengkap dengan laporan kontinuitas.
- **Consumer Three.js vanilla.** Cerita dan karakter yang sama berjalan di aplikasi Three.js biasa dengan renderer
  sendiri, dari folder bersih.
- **Kebebasan kreatif: tiga tingkat kontrol.**
  1. Aksi semantik.
  2. Parameter kreatif.
  3. Override deterministik tingkat rendah: `faceKeys` dan `poseKeys`, yang menang di dalam key lalu kembali halus
     ke gerak prosedural.

  Urutan prioritasnya eksplisit. Kemampuan bisa dipakai sendiri-sendiri (skeleton, locomotion, IK, tangan, ekspresi
  sebagai angka). Contoh karakter Three.js orisinal "Lumo" punya geometri dan shader sendiri, dan hanya memakai
  kemampuan Rigo yang dipilih.
- **Penyutradaraan acting (adaptasi motion-engine, MIT):**
  - 40 ekspresi FACS dipetakan ke kanal wajah Rigo, sehingga berlaku untuk wajah stylized, kartun, dan sederhana;
  - beat dan mood dengan relaksasi;
  - mulut mengalah saat bicara;
  - gerak kepala: nod, shake, tilt, bow;
  - `listen` untuk perilaku pendengar.

  Tanpa inferensi runtime: agen yang menyutradarai, Rigo yang mengeksekusi. Divalidasi dengan video dialog dan
  inspeksi close-up wajah.
- **CI.** Penyebab kegagalan lama ditemukan dan workflow diperbaiki. CI di GitHub sekarang hijau di Ubuntu, macOS dan Windows (Node 22/24), termasuk integrasi.

## 2. Status per kemampuan

Kategori: **I** = diverifikasi secara independen (agen baru / folder bersih di luar repo), **L** = diverifikasi
lokal, **E** = experimental, **U** = tidak didukung, **B** = terblokir faktor eksternal.

| Kemampuan | Status | Bukti |
|---|---|---|
| `@usemosio/rigo/three`: aktor sebagai `THREE.Group` di scene milik host | I | consumer vanilla (folder bersih), Kopi Terakhir lewat tarball (`mosio-clean`) |
| Kamera ortografik, nested group, transform dan visibilitas tetap milik host, remount stabil | L | `npm run test:three` |
| Multi-aktor: tatap, tunjuk, jalan ke aktor, aksi bersamaan | L, I | test, video |
| Handover dua tangan dengan kepemilikan eksplisit | L, I | `test/world.test.ts` (6 test), Kopi Terakhir |
| Objek tetap di tempat terakhir (`place`, rantai handover) | L | test |
| Diagnostik ruang (overlap, meja, jangkauan handover) | L | test |
| Penghindaran otomatis (steering, path finding) | U | hanya diagnostik |
| Lip-sync dari fonem eksternal (`phones`, `phonesFromAlignment`) | L | test |
| Overlapping action (acting) | L, E | video perbandingan; acting masih Experimental |
| Sistem karakter, generator, empat foundation | L (V5.3/V5.4) | sheet empat sudut `evidence/foundations-views.jpg` |
| Stickman/blocky: tanpa handling objek | E | dokumentasi |
| Produksi Mosio dengan CLI Mosio asli | L, I | §4, `mosio-clean` |
| Render di Mosio cloud | B | belum diuji: butuh akses cloud renderer |
| CI GitHub | I | run 50207533596 di `main` (c93a30f): 6 job unit (Ubuntu, macOS, Windows × Node 22/24) dan integrasi, semua sukses |
| Ekspresi FACS (40), beat, relaksasi, prioritas bicara | L | test; `evidence/dialog-closeups.jpg`, `out/v53/dialog-ekspresi.mp4` |
| Gerak kepala (nod, nod_small, shake, tilt, bow) | L | test |
| Perilaku pendengar (`listen`) | L, E | test; video dialog |
| Override `faceKeys` / `poseKeys` dengan prioritas eksplisit | L | test (menang, kembali halus, objek mengikuti, seekable) |
| Karakter Three.js custom dengan kemampuan Rigo terpilih | L | `node tools/three-custom.ts`, `evidence/custom-character.png` |
| Uji agen independen (proyek Three.js yang sudah ada) | I | §8 |
| Lisensi | B | keputusan pemilik; belum ada LICENSE |

## 3. Handover: semantik

- **Pemberi:** `{ object, hand, start, end, give: { actor, at? } }`.
  1. Mengambil objek dari meja, atau dari posisi terakhirnya.
  2. Membawanya tegak ke titik serah. Defaultnya di tengah antara kedua bahu, di bawah tinggi bahu. Titik itu
     hanya dinaikkan bila berada di atas meja.
  3. Menahannya diam. Koreksi putar pergelangan dimatikan menjelang penerima datang, supaya objek tepat di titik.
- **Penerima:** `{ object, hand, from, end, use?, place? }`.
  - Waktu mulai diturunkan: genggaman tertutup 0,05 detik sebelum jari pemberi mulai terbuka.
  - Penerima lalu menunggu (`pause` ≈ durasi jari pemberi membuka + 0,12 detik) sebelum mengangkat.
  - Jari penerima memakai SDF tangan pemberi pada frame yang sama sebagai penghalang.
- **Validasi** (pesannya memuat cara memperbaikinya):
  - `start` pada penerima;
  - give tanpa pasangan penerima, atau sebaliknya;
  - give yang juga minum, present, atau place;
  - penerima yang berakhir terlalu cepat;
  - tangan penerima tiba sebelum objek ada di titik serah;
  - handover di scene satu aktor.
- **Hasil ukur** (test):
  - objek tidak pernah melompat;
  - dari kontak sampai lepas, objek diam dalam 1 mm di kedua evaluasi;
  - tangan dalam tangan 0,00 mm;
  - tangan dalam cangkir 0,00 mm;
  - seek acak dan mundur identik.

## 4. Video: "Kopi Terakhir" (`examples/mosio/kopi-terakhir`)

- **Cerita:**
  1. Rina masuk warung dan Joni menyapa.
  2. Rina memesan, dan Joni menyerahkan kopi terakhir.
  3. Pak Darmo, yang sudah menunggu, kaget: kopinya habis.
  4. Rina memberikan kopi itu kepada Pak Darmo, yang meminumnya.
  5. Joni menutup: "Tenang, masih ada teh!"

  Di belakang, Blok si kurir lewat di balik rak.
- **Struktur proyek:**
  - empat karakter orisinal dalam `characters/*.json`;
  - performa di `src/story.ts`;
  - dunia, tipografi, dan GSAP di `scenes/01-toko.html`;
  - kamera di `shared/shots.js`, berisi 11 setup kamera: wide, two-shot, profil handover, insert tangan ×2,
    close-up Darmo, close-up Rina dari balik meja, medium, dari balik meja, Joni dan teh, serta wide penutup;
  - audio di `tools/audio.mjs`.
- **Audio** (hak pakai jelas karena dibuat dari kode):
  - suara "babble" kartun per karakter, dengan waktu dari fonem yang sama dengan yang menggerakkan mulut;
  - bel pintu, langkah, dan denting cangkir;
  - musik petik.

  Loudness hasil render Mosio: −14,3 LUFS.
- **Render:** 780 frame, 1280×720, dengan CLI Mosio asli. Setiap render sekitar 4,5 menit di mesin ini.
- **Tinjauan visual:** tiga putaran perbaikan framing sebelum versi final.
  - Masalah yang ditemukan:
    - close-up yang menyorot belakang kepala;
    - kamera di dalam tubuh karakter;
    - mesin kopi dan rak yang menutupi aksi;
    - Joni melangkah ke samping karena tangan yang salah.
  - Semua sudah diperbaiki, dan pelajarannya masuk ke skill (`production.md`).
- **QA gerak gaya Ricks** (`qa_motion.py`, hanya informasi): 5 dari 7 lolos.
  - Gagal: hard cut 9 (target ≤ 2) dan area bergerak 15,7 % (target ≥ 30 %).
  - Video ini sengaja memakai coverage multi-shot dengan cut, sesuai permintaan direktif (close-up, insert tangan,
    over-the-shoulder). Target kit Ricks, yaitu satu kamera kontinu dengan gerak besar, tidak berlaku di sini.
- **Warning yang tersisa:** `APPROACH_CLEARANCE` −27 mm (Rina) dan −34 mm (Darmo).
  - Lengan bawah lewat lebih dekat ke badan dari margin yang disarankan saat mengambil dan menerima di samping
    badan.
  - Tidak terlihat sebagai tembusan di render.
- **Revisi terarah** (`evidence/revision.diff`, `evidence/revision-before-after.jpg`,
  `evidence/revision-continuity.json`):
  1. Baju Rina: teal menjadi koral.
  2. Kalimat Darmo: "Lho, itu kopi terakhir?" menjadi "Lho, kopinya tinggal satu?" (teks, mulut, suara, subtitle).
  3. Kamera close-up Darmo diganti menjadi lebih lebar dan rendah.

  Kontinuitas:
  - Rina: selisih sendi 0 m di semua frame.
  - Blok: tidak berubah.
  - Darmo: berubah hanya pada 10,2–12,7 detik, karena pose acting dipilih dari kata-kata kalimatnya.
  - Rina dan Joni: hanya bola mata yang ikut bergeser, karena mereka menatap kepala Darmo.

## 5. Portabilitas: consumer Three.js vanilla

`node tools/vanilla-clean.ts`:
1. `npm pack`, lalu proyek baru di luar repo yang hanya memasang tarball, `three@0.187.0`, dan esbuild.
2. `story.ts` dan `characters/` dari proyek Mosio, tanpa diubah.
3. Dunia lain (warung malam), renderer dan kamera milik aplikasi.
4. Chromium headless merender 780 frame, lalu dijadikan MP4 dengan suara yang sama.

Hasil (`evidence/vanilla-clean.json`):
- deterministik untuk seek acak;
- hanya ada 1 canvas;
- tidak ada error;
- bundle 2,77 MB (termasuk three);
- 234 ms per frame dengan GPU software.

Video: `out/v53/vanilla-kopi.mp4`.

## 6. Validasi

Semua dijalankan di mesin ini pada 2026-12-17.

| Cek | Hasil |
|---|---|
| `npm test` | **170/170** |
| `npm run typecheck` | OK |
| Jalur default vs `main` (17 still dari 7 scene) | **identik byte 17/17** |
| `node tools/three-native.ts` (aktor di host, ortografik, transform host, remount, handover native) | PASS |
| `node tools/player-lifecycle.ts` | PASS |
| `node tools/three-custom.ts` (karakter custom Lumo) | PASS: deterministik, 7/7 frame berbeda |
| `node tools/mosio-clean.ts kopi-terakhir` (tarball, folder bersih, CLI Mosio) | PASS, hash seek langsung = hash render |
| `node tools/mosio-clean.ts warung-kopi` | PASS, hash seek sama |
| `node tools/joni-clean.ts` (consumer Joni, tidak diubah) | PASS |
| `node tools/consumer-short.ts` (fixture kontrak v1, Pak Arif) | CONSUMER PASS |
| `node tools/consumer-characters.ts` | PASS |
| `node tools/vanilla-clean.ts` | PASS |
| `node tools/integration.ts` (commit 4643b4f) | **INTEGRATION PASS**, 49 langkah, 0 FAIL |
| CI GitHub (run 50207533596, c93a30f) | **semua hijau**, termasuk integrasi. Dua bug Windows ditemukan CI dan diperbaiki: path `URL.pathname` dan CRLF di pemeriksaan docs |

## 7. Performa

Rinciannya ada di `PERFORMANCE.md` dan `evidence/perf-world.json`. Mesinnya 4 vCPU dengan GPU software.

- **Sampling per frame (Node):** 1,2–1,3 ms untuk 1–4 aktor, 0,6 ms untuk 16 aktor tanpa objek, dan 3,9–4,6 ms
  untuk Kopi Terakhir.
- **Persiapan sekali per scene:** 0,65 s (1 aktor) dan 1,8 s (4 aktor) untuk Kopi Siapa; 8–10 s untuk Kopi Terakhir.
- **Di browser:** `evaluate` 3,8 / 7,7 / 8,2 ms dan render 12,7 / 22,3 / 27,2 ms per frame untuk 1 / 2 / 4 aktor.
- **Bottleneck** (diprofil dengan `--cpu-prof`): pencarian jalur lengan oleh perencana handling (SDF, scoring
  kandidat, GC). Penghindaran tangan-ke-tangan hanya sekitar 1 %. Biaya ini terjadi sekali di `setup()`, bukan per
  frame. Optimisasinya ditunda supaya hasil tetap identik.
- **Tidak ada skala yang di-hardcode:** 16 aktor dievaluasi dalam 1,1 s.

## 8. Uji agen independen

Agen baru (subagent tanpa akses ke source repo) hanya diberi tarball, dokumentasi di dalam paket, sebuah proyek video
Three.js yang sudah ada (alun-alun kota dengan renderer, kamera dan `renderAt(t)` sendiri), dan brief kreatif.
Laporan lengkapnya ada di `evidence/fresh-agent-report.md`, sheet di `evidence/fresh-agent-sheet.jpg`, dan video di
`out/v53/fresh-agent-taman.mp4`.

- **Berhasil:**
  - meng-install paket;
  - membuat tiga karakter orisinal (stylized, cartoon, blocky), menyimpannya ke JSON dan memuatnya lagi;
  - memasukkan aktor ke scene host yang sudah ada;
  - menyutradarai handover dari penjual ke pembeli, pejalan kaki yang bereaksi, dan empat kalimat dengan subtitle;
  - tiga framing kamera dari host, lima putaran perbaikan visual dari still, satu revisi, dan perbandingan
    kontinuitas.
- **Kesalahan yang dialami** (diselesaikan dari pesan diagnostik): cangkir 6 mm di luar jangkauan dan bahu 1,08 m
  terpisah. Setelah dipindah menjadi 0,88 m, semuanya lolos.
- **11 temuan dokumentasi, semuanya ditangani:**
  1. Rentang three di INSTALL masih 0.170–0.179: diperbaiki.
  2. objects.md dan scenes.md belum memuat handover: diperbaiki.
  3. Prefiks `PLAN_` di `verify core` tidak dijelaskan: dijelaskan.
  4. Bentuk objek diagnostik tidak didokumentasikan: didokumentasikan.
  5. Teks `APPROACH_MARGIN` membingungkan: diklarifikasi.
  6. Tidak ada cara memeriksa video yang dirender host: checklist baru.
  7. Mengubah kalimat ikut menggeser gerak lain: dijelaskan.
  8. Arti "round-trip" tidak jelas: dijelaskan (teks yang identik).
  9. Masalah tampilan (brim topi kartun, mata jauh menyembul): dicatat sebagai batasan yang diketahui.
  10. Contoh vanilla tidak berdiri sendiri: README contoh.
  11. Angka waktu setup terlalu optimis: angka diperbarui.

## 9. Batasan, hal terbuka, dan reproduksi

### Batasan dan hal terbuka

- **Tidak didukung:**
  - penghindaran otomatis antar-aktor dan rintangan (hanya diagnostik);
  - lebih dari satu meja;
  - handover lebih dari dua tangan;
  - impor skeleton glTF sebagai rig Rigo;
  - deformasi per-vertex selain kanal stretch.
- **Experimental:** acting (`acting`, overlapping action) dan jalur basic (stickman, blocky: tanpa objek).
- **Tampilan:** brim topi kartun kadang memunculkan garis di profil, dan mata jauh bisa menyembul di sudut 3/4 yang
  tajam. Keduanya didokumentasikan.
- **Video yang dirender host:** `rigo verify full` hanya untuk render player Rigo. Untuk render host ada checklist di
  `production.md`.
- **Terblokir faktor eksternal:**
  - render di Mosio cloud belum diuji;
  - lisensi menunggu keputusan pemilik.
- **Status git:** sudah di-push ke `main` atas persetujuan pemilik (2026-12-18). Publikasi npm belum dilakukan.

### Atribusi dan lisensi

Rinciannya di `docs/LICENSING.md`, `src/adopted/locomotion/ORIGIN.md` dan `src/adopted/facs/ORIGIN.md`.
- **Locomotion:** three-procedural-locomotion (MIT, tetap dalam `src/adopted/locomotion`).
- **Katalog FACS dan gerak kepala:** motion-engine (MIT, `src/adopted/facs`). Avatar demonya (non-komersial)
  tidak diambil, dan tidak ada kode classifier yang dipakai.
- **procedural-arm-rig:** hanya referensi perilaku, tanpa kode.
- **Audio contoh:** dibuat dari kode.
- **Lisensi Rigo sendiri:** belum dipilih.

### Reproduksi (dari repo, Node ≥ 22.18, ffmpeg, Chromium Playwright)

```bash
npm ci
```

```bash
npm test
```

```bash
node tools/three-native.ts
```

```bash
node tools/three-custom.ts
```

```bash
node tools/vanilla-clean.ts
```

```bash
MOSIO_BIN=/path/to/mosio node tools/mosio-clean.ts kopi-terakhir
```

```bash
node tools/integration.ts
```

```bash
node tools/release-bundle.ts
```

Video dialog ekspresif:

```bash
node src/cli/main.ts render examples/acting/dialog.scene.ts --size 1280x720
```

### Deliverable

| # | Deliverable | Lokasi |
|---|---|---|
| 1–4 | Source, tarball, kontrak API, deklarasi TypeScript | repo; `npm pack` / release bundle; `docs/API.md`; `dist/*.d.ts` |
| 5–7 | Three.js native, player kompatibel-mundur, multi-aktor | `src/three`, `src/player`, `src/scene/world.ts` |
| 8–9 | Skema karakter, empat foundation | `docs/CHARACTER-SCHEMA.md`, `examples/foundations`, `evidence/foundations-views.jpg` |
| 10 | Skill | `skills/rigo` (termasuk §4b penyutradaraan acting) |
| 11 | Consumer Three.js vanilla | `examples/three/vanilla-kopi`, `tools/vanilla-clean.ts`; karakter custom `examples/three/custom-character.ts` |
| 12–14 | Proyek Mosio, proyek video, MP4 | `examples/mosio/kopi-terakhir`; `out/v53/kopi-terakhir.mp4` (dan `-v1`) |
| 15–16 | Contact sheet dan frame inspeksi | `evidence/foundations-views.jpg`, `evidence/kopi-terakhir-sheet.jpg`, `evidence/dialog-closeups.jpg`, `evidence/revision-before-after.jpg` |
| 17–18 | Performa, regresi dan determinisme | `PERFORMANCE.md`, §6 |
| 19 | Reproduksi | di atas; `REPRODUCE.md` di bundle |
| 20 | Atribusi dan lisensi | `docs/LICENSING.md`, `src/adopted/*/ORIGIN.md` |
| 21 | Batasan | di atas, `README.md`, `skills/rigo/SKILL.md` §6 |
| Bundle | Release bundle portabel | `out/release/rigo-release-<sha>.tar.gz` |

Video tambahan:
- `out/v53/dialog-ekspresi.mp4`: dialog ekspresif dengan katalog FACS, gerak kepala dan `listen`;
- `out/v53/vanilla-kopi.mp4`;
- `out/v53/fresh-agent-taman.mp4`;
- `out/v53/gerak-tangan-overlap.mp4`.
