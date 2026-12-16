# V5.2 — Rigo Alpha: integrasi Mosio-first

Branch `exp/pak-arif-v5`. Semua commit lokal: tidak di-push, tidak di-merge, dan tidak dipublikasikan. Jalur default
tidak berubah.

## 1. Ringkasan

Kemampuan V5.1 sekarang bisa dipakai lewat API publik kecil yang berbasis niat. Pengguna API mendeskripsikan:
- apa yang dilakukan karakter: jalan, gesture, ambil/tunjukkan/minum, tatap, ekspresi, ucapan;
- kapan, dalam detik;
- kamera.

Rigo menghitungnya sebagai fungsi murni dari waktu, lalu menggambarnya ke canvas milik host. Seek dari luar
deterministik, latar bisa transparan, dan `dispose` bersih. Host-nya bisa Mosio lewat `window.__mosio.onSeek`, atau
timeline lain mana pun.

Uji Definition of Done dilakukan oleh agen baru yang hanya diberi tarball dan SKILL.md, tanpa membaca source. Ia
berhasil membuat, memodifikasi, merender dan memverifikasi video original ("Dewi", 11 s).

## 2. Apa yang dibuat

| Bagian | Lokasi | Status |
|---|---|---|
| Authoring scene (kontrak v1) | `@usemosio/rigo/scene` — `scene()`, `evaluateScene()` | Diimplementasikan dan diverifikasi |
| Player canvas | `@usemosio/rigo/player` — `createPlayer()`, `seek()`, `renderFrame()`, `setView()`, `resize()`, `dispose()` | Diimplementasikan dan diverifikasi |
| Binding Mosio | `connectMosio(player, { offset })` → `window.__mosio.onSeek` | Diimplementasikan, diverifikasi dengan host stand-in lokal (lihat §4) |
| CLI | `rigo verify core / still / preview / render / verify full` menerima file scene | Diimplementasikan dan diverifikasi, termasuk provenance dan re-render segar |
| Kontrak API | `docs/API.md` (tier Stable / Experimental / Internal) | Selesai |
| Skill agen v0.1 | `skills/rigo/SKILL.md`, `scenes.md`, `mosio.md` (ikut di paket npm) | Diverifikasi oleh agen baru, lalu direvisi dari temuannya |
| Consumer independen (fixture permanen) | `examples/consumers/pak-arif-short/` + `tools/consumer-short.ts` | LULUS dari folder bersih |

Perubahan engine yang dibutuhkan, semuanya kecil:
- **Opsi `face` dan `startHeading`** pada `handlingPerformance`. Sifatnya aditif, dan perilaku lama identik.
- **`standPoint` memilih sisi panjang meja.** Sebelumnya tujuan `'table'` bisa membawa aktor ke ujung pendek meja,
  sehingga cangkir tidak terjangkau. Audit V5.1 kontrol dan benchmark tetap identik byte-per-byte.
- **Lantai bulat opsional** (`stage.floorRadius`), untuk komposisi transparan.
- **`dispose()` melepas konteks WebGL.**
- **`verify core` untuk scene** menampilkan diagnostik dan gagal bila sebuah aksi tidak akan terjadi:
  `UNREACHABLE_TARGET`, `BLOCKED_APPROACH`, `SUPPORT_TOO_HIGH`.

## 3. Validasi (dijalankan, bukan diasumsikan)

| Cek | Hasil |
|---|---|
| `npm test` | **144/144** (139 lama + 5 test scene) |
| `node tools/integration.ts` | **31 PASS, 0 FAIL** |
| Jalur default vs cf58cfb | still identik byte (9/9) |
| Kualitas V5.1 | audit browser kontrol + benchmark: gate dan gerak **identik** dengan V5.1 |
| Instalasi publik, tanpa import privat | `tools/consumer-short.ts`: pack → folder bersih di luar repo → `npm install <tgz>`; `@usemosio/rigo` resolve ke `node_modules`; hanya import `@usemosio/rigo/scene`, `/player` dan tipe |
| Seek | langsung, berurutan, mundur, acak, setelah reload, untuk 6 waktu: **0 mismatch**, baik pada piksel canvas maupun seluruh halaman |
| Transparansi | piksel canvas kosong α = 0; halaman di bawahnya menunjukkan warna dinding HTML (250,226,188 vs #fbe3bd); tubuh opak, tepi antialias |
| Banyak instance dan cleanup | dua player bersamaan independen; 20× create/dispose tanpa peringatan konteks WebGL; jumlah geometri stabil; pemakaian setelah `dispose` melempar error |
| Preview = export | frame halaman vs MP4: PSNR 49,8–55,8 dB |
| CLI pada consumer | `rigo render` (540×960) dan `rigo verify full` (media, provenance, frame dirender ulang dari source): LULUS |
| Portrait dan landscape | scene contoh dirender 720×1280 dan 1280×720; komposisi diperiksa visual |
| Agen baru (Definition of Done) | LULUS: install → scene original → stills → modifikasi → render → `verify full`. Temuan dokumentasinya ada di `evidence/fresh-agent-report.md`; yang penting sudah diperbaiki (§6) |

Inspeksi visual dilakukan pada contact sheet MP4 consumer, stills, landscape, dan video agen baru. Tidak ada angka
yang dijadikan pengganti pemeriksaan visual.

## 4. Mosio: yang terverifikasi dan yang belum

Kontraknya dibaca dari Mosio sendiri (`get_composition_guide`, bagian Format):
- scene adalah halaman HTML seukuran video;
- timeline GSAP di-pause dan didaftarkan dengan `window.__mosio.timeline(tl)`;
- library lain menggambar dari `window.__mosio.onSeek((t) => …)`;
- tidak boleh ada rAF, timer, `Date` atau `Math.random`;
- 30 fps.

`connectMosio()` mengikuti kontrak itu persis. Consumer `composition.html` ditulis sebagai file scene Mosio.

- **Terverifikasi:** kontrak tersebut, secara lokal, dengan `host/mosio-contract-host.js`. Host ini stand-in yang
  hanya mengimplementasikan dua panggilan itu, dan tidak melakukan apa pun bila host asli ada. Preview interaktif dan
  render MP4 berjalan lewat host ini.
- **Belum terverifikasi:**
  - render di server Mosio. Bundle sekitar 2 MB belum dipublikasikan ke CDN, dan mengunggahnya ke workspace Anda
    adalah aksi keluar yang perlu persetujuan;
  - perilaku renderer CPU Mosio terhadap canvas WebGL;
  - cara Mosio menunggu inisialisasi asinkron. `createPlayer` hanya menunggu satu microtask, jadi praktis sinkron.

## 5. Kapabilitas per status

- **Diimplementasikan dan diverifikasi:**
  - satu karakter humanoid dengan tangan artikulasi;
  - jalan, berhenti, berbalik, dan langkah korektif otomatis;
  - wave, point, palm, fist;
  - ambil–tunjukkan–kembalikan dan minum, dengan tangan kiri atau kanan, satu meja, objek kotak/silinder/bola;
  - tatap (mata memimpin kepala) dan ekspresi;
  - kedip otomatis;
  - lip-sync dari `phones` (tepat) atau dari `text` (perkiraan);
  - kamera ortografis dengan key;
  - latar transparan atau opak, lantai bulat;
  - render CLI dan verifikasi.
- **Eksperimental:** `SceneFrame.metrics`, `steps`, pesan diagnostik, akurasi lip-sync dari teks, `setView`, entri
  `locomotion`/`figure`/`model`.
- **Tidak didukung (belum):**
  - lebih dari satu karakter per scene;
  - karakter non-humanoid, atau humanoid tanpa tangan artikulasi di jalur scene (tetap tersedia lewat shot API);
  - kamera perspektif;
  - audio di dalam Rigo;
  - aset karakter impor (rig);
  - lebih dari satu meja;
  - genggaman dua tangan;
  - `rigo inspect` untuk file scene.

## 6. Temuan agen baru yang diperbaiki

- **`verify core` diam soal peringatan.** Sekarang ia menampilkan diagnostik dan gagal untuk aksi yang tidak akan
  terjadi.
- **Dua alur kerja di skill bertentangan.** Sekarang jelas bahwa `inspect` hanya untuk file shot.
- **Arti `size` kamera tidak jelas** dan resep close-up menyesatkan. Rumus sekarang dijelaskan: tinggi terlihat =
  size × 16/9 di portrait. Kamera default kini membingkai seluruh badan di aspek apa pun.
- **Perilaku `aim: 'hand'` dan cara menahan framing** belum didokumentasikan; sekarang sudah.
- **Daftar nilai karakter** (rambut, atasan, bawahan, pola, penutup kepala) dan cara membuat karakter terbaca sebagai
  perempuan; sekarang ada.
- **Pin `playwright@1.63.0`** dan catatan bahwa `RIGO_OUT` harus berada di dalam proyek.

Belum diperbaiki dan dicatat untuk milestone berikutnya:
- script `package.json` di tarball yang menunjuk ke `src/` dan `tools/`;
- tangan kembali ke dekat cangkir setelah minum bila meja setinggi pergelangan;
- ekspresi pendek yang kurang terbaca saat kamera bergerak.

## 7. Fleksibilitas karakter di masa depan

Jalur scene memisahkan tiga lapisan:
- deskripsi niat, di `scene`;
- evaluasi gerak, di `evaluateScene`, tanpa DOM atau renderer;
- penggambaran, di `player` dengan figure articulated.

Tidak ada asumsi Pak Arif di engine. Pak Arif hanyalah data JSON di contoh. Shot API yang ada (stickman, grandpa,
bean card, anatomi kustom) tetap berjalan dan tidak berubah. Arketipe baru dan rig impor tidak diimplementasikan di
milestone ini. Titik sambungnya adalah figure renderer di player dan `character()`.

## 8. Reproduksi

```bash
node tools/consumer-short.ts out/consumer-short
```

```bash
npm test
```

```bash
node tools/integration.ts
```

Perintah manual langkah demi langkah ada di `examples/consumers/pak-arif-short/README.md`.

## 9. Kesimpulan

Rigo Alpha memenuhi Definition of Done di host yang didukung:
- agen baru dengan paket terinstal dan SKILL.md bisa membuat, mem-preview, memodifikasi, merender dan memverifikasi
  video karakter original tanpa membaca source;
- animasinya dikendalikan timeline eksternal dan bisa digabung dengan layer HTML/CSS/SVG;
- kompatibilitas ke depan dijaga oleh kontrak v1 dan fixture consumer yang source-nya tidak boleh diubah.

Batas utamanya: integrasi dengan server Mosio yang sesungguhnya belum dibuktikan, karena butuh publikasi bundle atau
unggah ke workspace dengan persetujuan Anda.
