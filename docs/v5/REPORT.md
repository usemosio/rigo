# Integrasi Pak Arif V5 ke engine Rigo — laporan

Cabang `exp/pak-arif-v5`, worktree `/home/user/mosio-character/.worktrees/v5`, dibangun dari `dev/m10-m15` @ cf58cfb.
Tidak ada push, merge, atau publish. Jalur baru bersifat **opt-in**: jalur bawaan tidak berubah dan tidak diaktifkan
sebagai default.

## 1. Langkah yang dikerjakan

1. **Melindungi pekerjaan lokal.**
   - `dev/m10-m15` (cf58cfb) bersih dan tidak disentuh.
   - PoC skinned tetap di `experiment/skinned-sdf-poc`.
   - Semua pekerjaan baru ada di worktree terpisah; `.worktrees/` hanya dikecualikan lewat `.git/info/exclude`.
2. **Melihat bukti dulu.**
   - Mengekstrak frame `Pak-Arif-Trio.mp4` dan `Pak-Arif-Grip.mp4`, lalu melihatnya.
   - Membuka HTML baseline secara offline dan menangkap mode Film/Badan/Wajah/Profil/Tangan pada frame kontak.
3. **Mereproduksi baseline di direktori sementara.**
   - Snapshot tidak menyertakan `fixtures/fixtures.json` dan `tsconfig.json`. Keduanya diambil dari ca0063b.
   - Dengan itu, `node trio/build.mjs` menghasilkan `candidate.ts` dan `Pak-Arif-Trio.html` yang **identik byte-per-byte**
     dengan paket.
   - `python trio/check.py` menghasilkan angka **identik** dengan `reference/v5-checks.json`, dan kontrolnya OK.
     `reference/v5-checks.json` tidak diubah.
4. **Memahami cara kerjanya.**
   - `src` baseline = ca0063b + `src/adopted/locomotion`. Salinan ini identik dengan upstream 03e7c43 (v0.11.1),
     tanpa `debug/`.
   - V5 dijalankan di atas `src` dev/m10-m15 hasilnya juga identik piksel. Jadi tidak ada konflik dengan M10–M13.
   - Inti V5 terdiri dari tiga bagian:
     - `sleeve.ts`: lengan baju dari torso, tangan 3 ruas, jari yang ditutup sampai menyentuh;
     - `objects.ts`: IK, pergelangan, benda yang ikut tangan;
     - `walk.ts`: lokomosi 120 Hz.
   - Hampir semua konstanta di V5 di-tune untuk adegan ini, misalnya yaw per indeks benda, timestamp, dan meja yang
     ditempatkan mengikuti posisi berhenti aktor.
5. **Mem-port secara eksplisit**, tanpa `build.mjs` string-replace dan tanpa `candidate.ts`. Rinciannya di bagian 2.
6. **Bukti visual dan terukur** (bagian 4), lalu memperbaiki regresi yang ditemukan dan mengulang pengecekan.

## 2. Apa yang masuk ke engine

| Berkas | Isi | Bergantung pada Three? |
|---|---|---|
| `src/core/handmodel.ts` | model tangan: telapak, 4 jari × 3 ruas, ibu jari 2 bagian; panjang tangan ≈10% tinggi badan | tidak (core murni) |
| `src/core/grasp.ts` | SDF silinder/bola/kotak; genggaman samping diturunkan dari bentuk, ukuran, transform benda dan arah datang; jari dan ibu jari ditutup sampai jarak 0,14 mm dari permukaan | tidak |
| `src/core/handling.ts` | rencana dan pose per frame: ambil → angkat → tunjukkan → kembalikan → lepas | tidak |
| `src/locomotion/` (entry `@usemosio/rigo/locomotion`) | simulasi 120 Hz sekali, cache, sampling acak; `handlingPerformance()` menyusun semuanya | ya (peer `three`) |
| `src/adopted/locomotion/` | three-procedural-locomotion v0.11.1, tanpa perubahan, + `LICENSE` + `ORIGIN.md` (versi, commit, asal, change log) | ya |
| `src/figure/sleeve.ts` + cabang opt-in di `figure/three.ts` | lengan baju melengkung yang menimpa torso, kerah/bahu, tangan dari model tangan core | ya |
| `character()` | opsi `hands: 'articulated'`, `top.collar`, `top.buttons`, `face.mouth.drop`, `glasses.size`, kanal wajah `seal` | — |

`src/core/handling.ts` menurunkan hal-hal berikut dari data:
- titik berdiri dari meja dan ukuran tubuh;
- yaw genggaman dari arah bahu→benda (untuk kotak: muka yang paling dekat);
- condong badan, sebatas yang dibutuhkan jangkauan;
- putaran badan ke arah benda;
- geser bahu;
- busur datang yang menghindari benda lain, benda target dan meja (dicari dari beberapa kandidat);
- IK siku;
- rotasi pergelangan yang dibagi dengan lengan bawah;
- titik tunjuk;
- tatapan yang mendahului tangan, termasuk aturan "menunjukkan": kepala hanya berputar ≤0,36 rad, sisanya mata.

Urutan juga dijaga: semua jari harus tertutup sebelum benda terangkat, dan benda sudah di tempat sebelum jari dibuka.
Target di luar jangkauan memunculkan `UNREACHABLE_TARGET` dengan selisih terukur; tangan terbuka berhenti 10 mm
sebelum benda dan benda tidak dipindah.

Hasil turunan generik ini hampir sama dengan konstanta V5 yang di-tune manual:

| | Yaw genggaman (botol/jeruk/kotak) | Yaw badan | Busur kotak |
|---|---|---|---|
| V5 (manual) | 0,06 / −0,42 / −0,88 | 0,085 / −0,155 / −0,36 | naik 0,124, maju 0,043 |
| Engine (diturunkan) | 0,049 / −0,417 / −0,880 | 0,073 / −0,160 / −0,348 | naik 0,124, maju 0,043 (dipilih otomatis) |

Titik berdiri otomatis z = 1,4436 (V5 1,4441); aktor berhenti dengan galat 1,8 mm.

**Kepemilikan sendi**:
- Track lokomosi memiliki seluruh tubuh.
- Lapisan *handling* menimpa orientasi badan atas, kepala, dan lengan yang memegang. Setiap frame mencatat `owners`.
- Arahan adegan boleh mengubah kepala lewat `sample(frame, adjust)`. Mengubah sendi lengan yang dikuasai *handling*
  akan **throw**.
- Solver jalan dan lengan bawaan Rigo tidak dipakai di jalur ini, jadi tidak ada dua solver pada sendi yang sama.
- Pose lokal, world, socket dan props dihitung dari satu pose world final (`finalizeWorld`).

## 3. Yang khusus Pak Arif (hanya di `examples/handling/pak-arif/`)

Bagian berikut hanya ada di contoh:
- `scene.json`:
  - karakter;
  - koordinat meja dan benda;
  - frame mulai/selesai tiap aksi;
  - putaran dan offset titik tunjuk tiap benda (koreografi);
  - `rig.headCenter` (kepala 3,2 cm lebih rendah di kerah). V5 melakukannya diam-diam di `walk.ts`; di sini ditulis
    sebagai data karakter.
- `direction.ts`: ekspresi, kedipan, lip-sync dialog, anggukan dan tolehan ke kamera di akhir, kamera tiap mode, set,
  model visual botol/jeruk/kotak.

Engine **tidak** mengenal nama karakter, indeks benda, koordinat meja, maupun timestamp.

Ada beberapa nilai di engine yang dikalibrasi dari V5 lalu dinyatakan relatif terhadap ukuran tubuh:
- fraksi waktu sub-fase (slot 4,5 s diskalakan ke durasi aksi);
- jarak home/ready dan titik tunjuk (×panjang lengan);
- bias pronasi 0,31 rad;
- condong dasar 0,129 rad.

Ini kalibrasi, bukan hardcode adegan. Tetapi karakter kedua belum diuji, jadi kesesuaiannya untuk proporsi lain belum
terbukti.

## 4. Bukti

Media ada di `out/v5/` (tidak di-commit):
- `Pak-Arif-Engine.mp4`: 16 s, 384 frame, 24 fps, 1200×900, dengan suara;
- `Pak-Arif-Engine-Grip.mp4`: close-up 3 kolom;
- `Pak-Arif-BeforeAfter.mp4`;
- `Pak-Arif-Engine.html`: interaktif, offline, ada tombol "Lengan bawaan".

Gambar dan JSON ada di `docs/v5/evidence/`.

### 4.1 Audit per frame, mesh tangan kiri yang dirender (fixture utama, 384 frame)

| Benda | Diam sebelum digenggam | Terangkat sebelum jari menutup | Geser saat dibawa | Galat kembali | Galat IK saat dibawa | Titik tangan terdekat saat dibawa | Penetrasi (jarak min.) | Meja (min.) | Benda lain (min.) | Sudut pergelangan puncak (V5) |
|---|---|---|---|---|---|---|---|---|---|---|
| botol | 0 mm | 0 frame | 0 mm | 0 mm | 0 mm | 0,275 mm | tidak ada (0,198 mm) | 22,0 mm | 138,6 mm | 21,6° (23,1°) |
| jeruk | 0 mm | 0 frame | 0 mm | 0 mm | 0 mm | 0,173 mm | tidak ada (0,155 mm) | 13,0 mm | 52,9 mm | 25,1° (25,1°) |
| kotak | 0 mm | 0 frame | 0 mm | 0 mm | 0 mm | 0,144 mm | tidak ada (0,143 mm) | 9,0 mm | 40,1 mm | 31,0° (31,0°) |

Frame terburuk:
- sudut pergelangan: botol f52, jeruk f167, kotak f276, semuanya saat tangan mulai berbelok ke target;
- celah saat dibawa: botol f100, jeruk f228, kotak f294;
- jarak ke meja: kotak f365 (retraksi terakhir);
- jarak ke benda lain: kotak f361.

Selisih sudut botol (21,6° vs 23,1°) datang dari yaw genggaman yang sedikit berbeda (0,049 vs 0,06) dan posisi berdiri
2,4 mm lebih belakang. Sudut itu tidak dipaksa.

**Keterbatasan audit**, sama seperti V5:
- hanya vertex tangan kiri terhadap bentuk padat sederhana dan bidang atas meja;
- detail kecil (daun, tutup, pita) dan mesh lengan/tubuh tidak diuji;
- waktu di antara frame tidak diuji.

### 4.2 Seek dan determinisme

- 21 frame dirender ulang mundur, acak, dan setelah reload halaman: **0 selisih hash**.
- Di Node, `sample()` maju, mundur, dan bake baru memberi pose identik; cache 120 Hz sama bit per bit.

### 4.3 Variasi dan target tak terjangkau (dilaporkan terpisah)

**Variasi** (`variants/variation.json`). Ukuran dan posisi ketiga benda diubah: botol Ø6,2×15 cm, jeruk Ø8,8 cm, kotak
7×10×9 cm diputar. Karakter tetap sama dan core tidak diedit.
- Semua aturan lolos:
  - celah saat dibawa ≤0,30 mm;
  - tidak ada penetrasi;
  - galat kembali 0.
- Ada satu peringatan jujur, `APPROACH_CLEARANCE` untuk jeruk: tangan terbuka lewat 6,0 mm dari benda lain (target
  8 mm).
- Jarak ke meja saat retraksi terakhir kotak 2,2 mm, di bawah target perencana 5 mm (granularitas sampling), tetapi
  tidak menembus.

**Tak terjangkau** (`variants/unreachable.json`). Kotak di sudut belakang meja, posisi berdiri sama.
- `UNREACHABLE_TARGET` dengan selisih 25,6 mm walau condong maksimum 0,36 rad.
- Kotak tidak pernah bergerak; tangan terbuka berhenti 12,4 mm darinya.
- Pergelangan menekuk sampai 58,9° pada upaya ini.
- Botol dan jeruk tetap lolos semua aturan.

### 4.4 Pengecekan visual

Saya melihat sendiri:
- contact sheet film;
- close-up genggaman;
- pose kunci dari depan, samping kiri dan kanan, 3/4 depan, 3/4 belakang (zoom bahu/lengan baju);
- sisi berjalan;
- before/after/V5 dengan kamera dan waktu yang sama.

Hasilnya:
- **Membaik dibanding renderer bawaan:**
  - bahu tidak lagi lepas dari torso;
  - lengan baju tumbuh dari torso dan siku membulat;
  - tangan berukuran wajar (14,3 cm, sebelumnya 5,8 cm);
  - jari membungkus benda, dan ibu jari menutup di atas tanpa menembus;
  - kerah dan leher tetap utuh saat lengan terangkat.
- **Dibanding V5**, hampir tidak bisa dibedakan.
  - Perbedaan yang terlihat: kepala menoleh sedikit lebih ke benda saat ditunjukkan.
  - Satu temuan yang sempat saya curigai (mata menyipit di f305) ternyata kedipan terjadwal; di V5 juga sama.
- **Kaki:** bagian kaki yang menapak (tumit/jari simulasi) bergeser < 2 mm selama menapak. Hanya pada tick pendaratan
  tumit ada gerak ≤4 mm.

Regresi yang ditemukan dan diperbaiki selama pengerjaan:

| Masalah | Perbaikan |
|---|---|
| telapak menembus sudut kotak saat datang (−2,3 mm) | busur kini juga menguji benda target |
| ibu jari menembus kotak 0,4 mm | cek memakai titik permukaan elipsoid |
| tangan lewat 6,6 mm dari jeruk | sampling busur dipadatkan |
| tangan 2 mm dari tepi meja | meja masuk penilaian busur |
| aktor berhenti 2,6 cm terlalu jauh | toleransi tiba 5 mm |
| kepala profil saat menunjukkan benda | aturan "menunjukkan" |
| leher terlalu panjang | `rig.headCenter` sebagai data karakter |
| kotak menutupi mulut | offset titik tunjuk di koreografi |
| tangan fallback menembus kotak 9,9 mm | berhenti 10 mm sebelum benda |

### 4.5 Tes yang benar-benar dijalankan

- `npm run typecheck`: lulus.
- `npm test`: **131/131 lulus**, termasuk 11 tes baru `test/handling.test.ts`.
- `node tools/integration.ts`: **semua langkah lulus**:
  - npm ci, typecheck, tes, build, pack;
  - install ke konsumer;
  - langkah baru "consumer opt-in handling path (public entries, built package)";
  - render dan `verify full` konsumer, contoh bawaan, preview.
- `npm run verify` (verifikasi video, cup scene 1080×1920 dan 1920×1080): **lulus**.
- Jalur bawaan identik byte-per-byte dengan cf58cfb pada 9 still (cup scene, b-inflation, nenek; frame 0/40/90).
- Audit browser untuk fixture utama, variasi, dan tak terjangkau; ekspor MP4 dengan uji seek/reload.

## 5. Reproduksi

```bash
cd /home/user/mosio-character/.worktrees/v5
npm ci && npm run build:lib
node examples/handling/pak-arif/build.ts out/v5/Pak-Arif-Engine.html
node examples/handling/pak-arif/tools/audit.ts out/v5/Pak-Arif-Engine.html out/v5/audit/main.json
node examples/handling/pak-arif/tools/export.ts out/v5/Pak-Arif-Engine.html out/v5/Pak-Arif-Engine.mp4
```

Perintah lain ada di `examples/handling/pak-arif/README.md`.

## 6. Kredit dan lisensi

- **three-procedural-locomotion v0.11.1** © 2026 Pablo Mesquida, MIT. Teks lisensi lengkap di
  `src/adopted/locomotion/LICENSE`, dan juga di komentar HTML dan metadata MP4.
- **Three.js r172**, MIT.
- **procedural-arm-rig**: hanya referensi teknik, tidak ada kode yang disalin.
- **Suara demo** (Piper, data INDspeech_NEWS_TTS): CC BY-NC-SA 4.0, **nonkomersial**. Aset demo ini tidak masuk paket
  npm. `docs/LICENSING.md` sudah diperbarui.

## 7. Keterbatasan yang tersisa

- **Satu karakter, satu tangan kiri, tiga bentuk primitif.**
  - Tangan kanan simetris secara kode tetapi belum diuji visual.
  - Proporsi lain dan karakter kedua belum diuji.
- **Tidak ada simulasi fisika.** Tidak ada gaya, gesekan atau benda jatuh. Benda mengikuti target animasi dan tangan
  mengikuti benda lewat IK; kontak dicek secara geometris.
- **Ibu jari tangan yang memegang selalu dalam konfigurasi genggam** sepanjang adegan, seperti di V5.
- **Bahu dan lengan baju bersifat prosedural.** Belum ada simulasi otot atau kain. Lengan baju menimpa torso;
  persambungannya visual, bukan geometri yang dilas.
- **Lokomosi hanya berjalan lurus ke satu titik lalu berhenti.** Belum ada belokan atau jalan kembali dalam adegan;
  pendaratan tumit bergerak ≤4 mm dalam satu tick.
- **Fallback tak terjangkau** tidak membuat aktor melangkah mendekat; ia meraih dan berhenti, dan pergelangan bisa
  menekuk sampai ~59°.
- **Perencana busur** bekerja dengan sampling. Pada variasi masih ada jarak 2–6 mm ke meja atau benda lain (tanpa
  penetrasi).
- **Belum terintegrasi ke `shot()`, `rigo render` dan `verify` (provenance).** Contoh ini memakai halaman dan alat
  sendiri, dan diverifikasi oleh alat ekspor/audit contoh.
- **Ukuran paket bertambah:** `dist` bertambah ±18 ribu baris dari kode lokomosi yang diadopsi.

## 8. Kesimpulan teknis

- **Jalur opt-in ini layak dijadikan dasar.**
  - Ia mereproduksi kualitas visual V5 hampir identik, dan semua target terukur terpenuhi:
    - galat kembali 0;
    - galat IK 0;
    - celah ≤0,28 mm;
    - tanpa penetrasi;
    - deterministik saat seek dan reload.
  - Hampir semua konstanta adegan V5 yang di-tune manual kini diturunkan dari data.
  - Jalur bawaan tidak berubah sama sekali.
- **Belum layak dipromosikan menjadi default.** Alasannya:
  1. baru satu karakter dan satu tangan yang terbukti;
  2. belum masuk pipeline `shot()`, `rigo render` dan `verify` dengan provenance;
  3. lokomosi baru mendukung jalan lurus lalu berhenti;
  4. review visual oleh Ujang belum dilakukan, dan brief meminta jalur baru tidak diaktifkan sebelum itu.

Langkah promosi yang saya sarankan, setelah review:
1. uji tangan kanan dan satu karakter dengan proporsi berbeda;
2. sambungkan `handlingPerformance` sebagai verba `handle` di `shot()`, agar provenance dan `verify` berlaku;
3. baru setelah itu pertimbangkan `hands: 'articulated'` sebagai default untuk figur manusia.
