# V5.4: integrasi Three.js native, multi-karakter, dan produksi video

Pekerjaan ini ada di branch `dev/v5.3`, yang dimulai dari `main` (c1764a1). V5.2.1 dan V5.3 sudah selesai di
`docs/v53/REPORT.md`; laporan ini meneruskannya.

Semua commit masih lokal: belum di-push, belum di-merge, dan belum dipublikasikan ke npm. Kontrak API v1 tetap
berlaku dan semua perubahan bersifat aditif. Jalur lama identik byte dengan `main`.

## 1. Ringkasan

- **Three.js native.** `@usemosio/rigo/three` (`createActor`, `createCast`) memasukkan karakter Rigo sebagai
  `THREE.Group` biasa ke scene milik host. Renderer, kamera, cahaya, bayangan, timeline dan post-processing tetap
  milik host. Rigo tidak membuat canvas, renderer, scene, loop maupun jam.
- **Satu implementasi animasi.** Player standalone dan `mountMosio` sekarang dibangun di atas `createCast`, dan
  hasil render default identik byte dengan `main`.
- **Multi-karakter dalam satu dunia.** `scene({ actors })` dievaluasi dengan `evaluateWorld`, dan setiap aktor
  tetap dihitung oleh `evaluateScene` (tidak ada sistem animasi ketiga). Yang didukung:
  - menatap aktor lain, dan tatapan mengikuti aktor yang bergerak;
  - menunjuk atau melambai ke aktor lain;
  - berjalan menuju aktor lain;
  - objek bersama dengan satu pemilik pada satu waktu.
- **Aturan konflik eksplisit.** Satu aksi per tangan pada satu waktu; tumpang-tindih ditolak dengan pesan yang
  memuat perbaikannya. Jalan, bicara, tatapan dan ekspresi berjalan bersamaan.
- **Video produksi.** "Kopi Siapa?": 20 detik, empat karakter, satu dunia Three.js di Mosio (mosio-three), tujuh
  shot, bayangan asli, subtitle HTML. Dirender oleh CLI Mosio asli, lalu direvisi dengan tiga edit satu baris.
- **Uji agen baru (Definition of Done).** Agen yang hanya diberi tarball dan skill berhasil membuat video orisinal
  "The First Tomato": tiga karakter, enam shot, interaksi, objek, dan subtitle. Agen itu juga merender satu
  revisi. Temuan dokumentasinya sudah diperbaiki (§6).

## 2. Status per kemampuan

| Kemampuan | Status | Bukti |
|---|---|---|
| `@usemosio/rigo/three`: actor/cast sebagai `THREE.Group`, host memegang renderer dan kamera | Diimplementasikan, diverifikasi | `npm run test:three` (browser): deterministik pada seek berurutan, acak dan mundur; tidak ada canvas tambahan |
| Transform induk (posisi, rotasi, skala), socket di world space | Diverifikasi | Galat socket < 1e-9 |
| Depth dan oklusi bersama dengan objek host | Diverifikasi | Dinding host menutupi aktor |
| Cahaya dan bayangan host (`castShadow`, `blobShadows: false`) | Diverifikasi secara visual | Render "Kopi Siapa?" |
| `bindProp`: objek host mengikuti objek scene | Diverifikasi | Test browser |
| Dispose hanya membebaskan resource Rigo, idempoten | Diverifikasi | Geometri host dan mesh terikat tetap utuh |
| Satu runtime three.js (peer `>=0.170 <0.188`, wajib) | Diverifikasi | Bundle warung tidak memuat three; Mosio r187 lewat import map |
| Player dan `mountMosio` di atas implementasi yang sama | Diverifikasi | Still identik byte 17/17 dengan `main`; Joni dan consumer lama lolos |
| Multi-aktor: target antar-aktor, objek bersama, kepemilikan | Diimplementasikan, diverifikasi | `test/world.test.ts`; video |
| Konflik aksi (satu aksi per tangan) | Diimplementasikan, diverifikasi | Test |
| CLI `verify/still/render` untuk scene multi-aktor | Diimplementasikan | Integration memeriksa setiap `.scene.ts` yang dikirim |
| Produksi di Mosio (native, mosio-three) | Diverifikasi dengan CLI Mosio asli | `tools/mosio-clean.ts warung-kopi`: check, frames (hash direct = replay), stills, render |
| Kontinuitas antar-cut dan revisi terarah | Diverifikasi | `evidence/revision-continuity.json` |
| Generator v2: karakter bertangan artikulasi tetap di rentang handling yang terbukti | Diimplementasikan, diukur | 19/20 (stylized) dan 18/20 (cartoon) dengan meja 0,758 m; sebelumnya sekitar 2/10 |
| Stickman dan blocky (jalur basic) dalam dunia bersama | Experimental | Jalan, gesture dan tatapan ke aktor lain berjalan; tanpa objek |
| Handover, penghindaran tabrakan antar-aktor, beberapa meja | Tidak didukung, didokumentasikan | API.md dan production.md |
| Bridge Kit Mosio (`window.__mosioRigo`, RIGO-BRIDGE.md) | Belum diimplementasikan | §8 |

## 3. Semantik integrasi native

- Host boleh menggerakkan, memutar dan menskalakan `actor.object` atau `cast.object`. Rigo hanya menulis transform
  anak-anaknya.
- Koordinat scene adalah koordinat lokal objek itu: meter, y ke atas, lantai di y = 0. Root motion (berjalan)
  menggerakkan tubuh di dalamnya.
- `evaluate(t)` murni: waktu berapa pun, urutan apa pun, tanpa kamera, tanpa riwayat. Karena itu worker render yang
  terpisah menghasilkan frame identik; render Mosio memakai 3 worker.
- Persiapan yang mahal (perencanaan, locomotion, target antar-aktor) berjalan sekali di `createCast`. Di Mosio ini
  terjadi di `setup()`, di bawah barrier `delayFrame`.

## 4. Video: "Kopi Siapa?" (`examples/mosio/warung-kopi`)

- **Cerita:** Pak Arif masuk, menyapa Joni si kasir, lalu meminum kopi di meja. Ternyata kopi itu milik Ujang, yang
  memprotes sambil menunjuk. Arif berbalik dan minta maaf, lalu semua tertawa. Di belakang, Blok si kurir lewat.
- **Empat foundation:** stylized, cartoon, stickman dan blocky. Setiap karakter punya timing sendiri dan saling
  menatap, menunjuk, dan berjalan menuju satu sama lain.
- **Shot (dari `shots.js`, membidik socket Rigo):** wide, two-shot, insert tangan, close-up Arif minum,
  over-the-shoulder Ujang, medium, dan wide penutup.
- **Lapisan:** identitas ada di `characters/*.json`, performa di `src/story.ts`, dunia di scene HTML, kamera di
  `shared/shots.js`, tipografi di GSAP.
- **Revisi** (`evidence/revision.diff`): tiga edit satu baris.
  - Warna baju Joni berubah, dan pose semua karakter tetap identik.
  - Kalimat Ujang berubah, sehingga mulut dan gesture bicaranya ikut berubah. Tatapan Joni yang mengikuti Ujang
    berubah sedikit setelah detik 12,8; ini kopling antar-aktor yang memang seharusnya terjadi.
- **Hasil:**
  - `out/v53/kopi-siapa.mp4` (versi revisi) dan `out/v53/kopi-siapa-v1.mp4`;
  - sheet: `evidence/kopi-siapa-sheet.jpg` dan `evidence/revision-before-after.jpg`.
- **Audio:** tidak ada. Tidak tersedia suara dengan hak pakai yang jelas. Lip-sync berasal dari teks, dan cara
  menambahkan track audio Mosio sudah didokumentasikan.

## 5. Validasi (dijalankan)

| Cek | Hasil |
|---|---|
| `npm test` | **157/157** |
| `node tools/integration.ts` | **PASS**, 43 langkah, 0 FAIL (termasuk lifecycle player dan Three.js native di browser) |
| Jalur default vs `main` | still **identik byte 17/17**, termasuk Pak Arif dan robot |
| `tools/consumer-short.ts` (fixture kontrak v1, tidak diubah) | PASS |
| `tools/joni-clean.ts` + Mosio | PASS 9/9, hash seek sama |
| `tools/consumer-characters.ts` + Mosio | PASS 14/14, hash seek sama |
| `tools/mosio-clean.ts warung-kopi` + Mosio (tarball, folder bersih) | PASS 9/9, hash seek sama |
| `npm run test:three`, `npm run test:player` | PASS |
| Uji agen baru | Berhasil; laporan di `evidence/fresh-agent-report.md` |

## 6. Temuan agen baru yang diperbaiki

- **`mosio check` gagal di proyek pengguna.** Penyebabnya: paket membawa `mosio.json` contoh di dalam
  `node_modules`. Paket kini dikirim tanpa file itu, dan isinya dituliskan di production.md. Masalah yang sama
  terlihat di regresi.
- **Contoh yang hanya ada di repo** (joni-taman, pak-arif-short) sekarang disebut sebagai contoh repo.
- **Pilihan embed:** ada panduan kapan memakai cara native dan kapan memakai layer.
- **Konvensi arah hadap (yaw)** sudah didokumentasikan.
- **`mosio.json` dan audio Mosio** sudah didokumentasikan.
- **Preview scene multi-aktor dengan CLI Rigo** sudah didokumentasikan.
- **objects.md** sekarang menandai dirinya sebagai API `shot()`.
- **Belum dibahas di docs Rigo:** daftar font dan versi library Mosio. Itu wilayah dokumentasi Mosio.

## 7. Performa

Ringkasan ada di bawah; detailnya di `PERFORMANCE.md`. Angka diambil dengan GPU software.

| Aktor | Persiapan (Node) | Sampel per frame (Node) | `evaluate` per frame (browser) | Render per frame (browser) |
|---|---|---|---|---|
| 1 | 0,32 s | 0,96 ms | 3,4 ms | 11,7 ms |
| 2 | 1,14 s | 0,91 ms | 6,3 ms | 18,7 ms |
| 4 | 1,22 s | 0,99 ms | 7,8 ms | 25,1 ms |

- Render Mosio 1280×720 untuk 600 frame memakan sekitar 2,5 menit dengan 3 worker.
- Perubahan kamera, cahaya, dunia atau tipografi tidak memicu evaluasi ulang.
- Perubahan warna memicu evaluasi ulang sekitar 1 s, dengan pose identik. Ini kurang dari 1% waktu revisi, jadi
  sengaja tidak di-cache.

## 8. Mosio: terverifikasi dan belum

- **Terverifikasi:** dengan CLI Mosio asli dari source, integrasi native mosio-three berjalan:
  - barrier `setup()`;
  - `update(t)` yang murni;
  - seek direct;
  - render multi-worker;
  - import map three r187.
- **Belum:**
  - render di renderer Mosio cloud;
  - WebGL pada GPU software di cloud;
  - **bridge Kit** di `docs/RIGO-BRIDGE.md` milik Mosio.

  Status butir-butir bridge Kit itu:

  | Butir | Status |
  |---|---|
  | Peer three ≥0.187 | Selesai |
  | Manifest kapabilitas | Ada lewat `capabilities()` |
  | API embed dengan jam eksternal | Ada lewat `createCast`/`mountMosio`, tetapi belum dalam bentuk `__mosioRigo.mount(el, recipeUrl)` |
  | Lisensi open source | Repo publik ini belum punya file LICENSE; ini keputusan Anda |
  | `rigo export` / `push` | Belum |
  | Pemetaan visem Mosio → fonem Rigo | Belum |

  Semantik `play(track)` di kontrak itu belum terdefinisi, jadi bridge sengaja tidak saya tebak.

## 9. Keterbatasan

- Handover dan penghindaran tabrakan antar-aktor belum didukung.
- Hanya satu meja per scene.
- Reaksi otomatis antar-aktor belum ada; reaksi diarahkan dengan waktu.
- Handling butuh tangan artikulasi.
  - Rentang yang terbukti: tinggi sekitar 1,42–1,6 m, perut ≤ 0,3, meja sekitar 0,74 m atau sekitar 0,49 × tinggi.
  - Di luar itu, aksi ditolak lewat diagnostik `UNREACHABLE_TARGET` / `BLOCKED_APPROACH`.
  - Meraih ke bawah dengan menekuk pinggul atau lutut termasuk V6.
- Stickman dan blocky masih eksperimental; dari samping, wajah stickman terlihat seperti garis.
- Tidak ada audio di dalam Rigo, dan lip-sync dari teks hanya perkiraan.

## 10. Roadmap V6 (dipertahankan, belum dimulai)

- Rig lengan dan tangan prosedural lanjutan.
- Geometri tangan mulus, deformasi sendi dan pelestarian volume. Ini juga akan memindahkan rebuild mesh per frame
  ke GPU (bottleneck #2).
- Dinamika jari dan grasp adaptif.
- Mekanika tubuh: menekuk untuk meraih ke bawah, yang memperluas rentang handling.
- Blending gerak.
- Akting wajah dan lip-sync yang lebih baik.
- Interaksi yang lebih kaya: handover dan penghindaran antar-aktor.

Arsitekturnya tetap kompatibel: `ActorAdapter`, socket, `evaluateScene` per aktor, dan kontrak `evaluate(t)` murni.

## 11. Reproduksi

```bash
npm ci && npm test
```

```bash
node tools/integration.ts
```

```bash
npm run test:three
```

```bash
MOSIO_BIN=/path/to/mosio node tools/mosio-clean.ts warung-kopi out/mosio-clean
```

```bash
node tools/consumer-short.ts out/consumer-short
```

```bash
node tools/perf-world.ts
```

```bash
node tools/handling-coverage.ts 20
```
