# V5.5: kesiapan produksi

Branch: `dev/v5.3`. SHA final ada di §9. Semua commit masih lokal: belum di-push, belum di-merge, dan belum
dipublikasikan. Kontrak API v1 tetap berlaku dan semua perubahan bersifat aditif. Untuk scene tanpa fitur baru, jalur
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
- **CI.** Penyebab kegagalan ditemukan dan workflow diperbaiki. Belum diverifikasi di GitHub karena butuh push.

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
| CI GitHub | B | workflow diperbaiki, belum jalan (butuh push) |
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

PENDING_VALIDATION

## 7. Performa

PENDING_PERF

## 8. Uji agen independen

PENDING_AGENT

## 9. Batasan, hal terbuka, dan reproduksi

PENDING_FINAL
