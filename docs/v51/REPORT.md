# Rigo V5.1 — Pak Arif: generalisasi, tubuh atas, gerak alami, benchmark, authoring agen

Branch: `exp/pak-arif-v5`, worktree `.worktrees/v5`. Lanjutan langsung dari port V5 (8edf5e7); tidak dimulai ulang.

Status:
- semua commit lokal; tidak di-push dan tidak di-merge;
- jalur ini tetap **opt-in**, bukan default;
- M14, M15 dan produksi QRIS tidak disentuh;
- karakternya hanya satu, Pak Arif.

Paket referensi V5.1 dibaca dari salinan terpisah, tanpa menimpa worktree. File yang dibaca:
- `CLAUDE-RIGO-V5.1.md`
- `audit/RESULTS.md`
- `audit/probe.py`
- `audit/probe-results.json`

Semua angka di bawah ini berasal dari engine final (commit terakhir di branch ini), lewat **mesh yang dirender di
browser dari `dist/`**, kecuali sweep rentang yang memakai API publik di Node. Cara mereproduksi ada di §9.

---

## 1. Ringkasan bukti per gate (CLAUDE-RIGO-V5.1.md)

| Gate | Syarat | Status | Bukti |
|---|---|---|---|
| 1 | Reproduksi kontrol dan probe; tidak mengklaim port kode apekshik | **Terpenuhi** | Baseline V5.1 direproduksi di salinan scratch: HTML identik byte, `check.py` cocok dengan `v5-checks.json` hingga 6e-14, output `probe.py` IDENTIK dengan `probe-results.json` (termasuk short −0,255 mm dan shortArm −1,444 mm / galat grip 1,519 mm). apekshik hanya referensi teknik (lihat `docs/LICENSING.md`). |
| 2 | Port; tes lewat API publik; probe lama hanya untuk baseline | **Terpenuhi** | `test/handling.test.ts` memakai `character()` / `handlingPerformance()` / `handPoints()` / `sdfWorld()`. Audit browser (`tools/audit.ts`) membaca mesh yang dirender. Probe lama tidak dipakai untuk engine baru. |
| 3 | Matriks enam kasus, adegan/kamera/seed/timing/meja/objek sama, hanya karakter berubah; perbaiki akar masalah | **Terpenuhi** | Keenam kasus LULUS (§3). File varian hanya berisi patch karakter. Short dan shortArm (dulu gagal) sekarang lulus tanpa memindahkan objek atau target. Jangkauan diselesaikan dengan condong tubuh, lalu langkah samping yang dihitung engine. |
| 4 | Semua frame, ketiga objek: min tangan ≥ −0,01 mm; galat grip, titik terdekat saat dibawa dan posisi akhir ≤ 1 mm; per objek, frame terburuk, kontak per jari termasuk ibu jari, kecepatan transisi; ukuran ekstra terpisah; uji negatif terdeteksi | **Terpenuhi** | Min tangan ≥ 0,12 mm di semua konfigurasi; celah ≤ 0,17 mm; IK 0; posisi akhir 0; slide 0. Kontak telapak, f0–f3 dan **ibu jari = 1,0 di semua objek** (dulu ibu jari 0 pada botol). Uji negatif lepas (slide 6 mm) dan tembus (−2,8 mm) terdeteksi dan gagal sebagaimana mestinya. Ukuran lengan baju, manset dan lengan bawah vs torso dilaporkan terpisah. |
| 5 | Contoh consumer baru, parameter Pak Arif yang belum diuji, ditetapkan setelah freeze, tanpa edit engine/solver/fixture; perbandingan gambar depan/samping/3⁄4/close-up; tinjau video | **Terpenuhi** | `examples/handling/consumer-authoring/`: tarball `npm pack`, instalasi bersih, dua edit agen (A: 1,63 m, kepala kecil, bahu sempit, lengan panjang; B: 1,36 m, kepala besar, bahu lebar, lengan pendek, kurus; pakaian beda). Ketiganya lulus validasi. Sheet 6 momen × 4 view + MP4 per karakter. |
| 6 | Klaim terbatas pada rig humanoid dan rentang terbukti; batas dan fallback eksplisit; jangan paksa lima jari ke stickman; tanpa karakter kedua; default tidak berubah sebelum review Ujang | **Terpenuhi** | Rentang dari sweep 37 titik (§5). Tiga fallback terdokumentasi dan dites. Jari artikulasi hanya dengan `hands: 'articulated'`. Jalur default identik byte dengan cf58cfb (9/9 still). Tidak ada karakter kedua. |

---

## 2. Apa yang berubah di engine (V5.1, semua generik)

Semua perubahan ada di `src/core/handling.ts`, `grasp.ts`, `handmodel.ts`, `shuffle.ts`,
`src/locomotion/performance.ts` dan `src/figure/sleeve.ts`.

Tidak ada cabang berdasarkan nama karakter, nama objek atau rasio. Tidak ada urutan koordinat sendi yang
di-hardcode.

**Jangkauan dan perencanaan**
- **Condong secukupnya.** Lean dicari dengan sampling rapat pada fase kontak, bawa dan kembali (setiap 0,055 slot),
  plus margin 0,01 rad. Sebelumnya, sampling jarang melewatkan lonjakan IK sesaat; dampaknya −0,14 mm di
  perut 0,8.
- **Titik berdiri sadar jangkauan, dan langkah korektif rakus.** Untuk setiap aksi yang tak terjangkau atau terhalang,
  engine mencoba satu langkah. Langkah itu disimpan hanya bila total severity membaik. Jarak pendek memakai
  `shuffleWorld` (langkah samping); jarak jauh memakai walk.
- **Pencarian kandidat.** Kandidat yang dicoba: sisi genggam, elbow-up, busur dan pra-genggam.
  - Skor = min(tangan–objek lain −8 mm, tangan–target sebelum menyentuh, tangan–meja −5 mm, lengan baju −5 mm,
    lengan bawah–torso).
  - Retract mendapat pencarian sendiri: tinggi busur dan **tarik balik ke arah badan** (`exitBack`). Jalur tangan
    harus bersih **tanpa bantuan refleks**, karena refleks yang menarik tangan keluar dari objek membuatnya
    tersentak.
- **Fallback, tidak pernah memalsukan:**
  - `UNREACHABLE_TARGET`: tetap tak terjangkau setelah langkah.
  - `BLOCKED_APPROACH`: setiap jalur memasukkan tangan ke objek tetangga atau meja.
  - `SUPPORT_TOO_HIGH`: permukaan meja setinggi bahu.
  - Pada semua kasus ini objek tidak diangkat. Tangan hanya menjangkau sejauh ia tetap bersih dari semua benda;
    kalau tidak ada jangkauan yang bersih, tangan tidak menjangkau sama sekali.

**Tubuh atas**
- **Klavikula.** Protraksi dan elevasi dari arah target, diskalakan oleh bobot lapisan; ikut tampil di bahu lengan
  baju.
- **Siku.** Pole kontinu. Angkat siku (swivel) dipilih selalu dari sisi atas. Dulu siku bisa melompat ke sisi
  sebaliknya dalam satu frame (9 m/s di shortArm f299).
- **Soft reach untuk tangan bebas.** Di dekat ekstensi penuh, siku dua-tulang bergerak tanpa batas (jentikan).
  Jauh dari kontak, jangkauan kini dilunakkan (tangan tertinggal ≤ ~5 mm). Saat menggenggam atau membawa,
  IK tetap eksak.
- **Pergelangan.**
  - Batas alami 40° (bebas) dan 45° (membawa); objek ikut berputar bersama tangan.
  - Saat telapak tiba, frame genggam mengambil alih secara bertahap; dulu terjadi snap 40°→57° dalam satu frame.
  - Saat telapak meninggalkan objek, ramp-nya sempit sehingga pergelangan tetap ≤ 40°.
- **Jari.**
  - Tangan rileks saat diam; tangan membuka sebelum menjangkau.
  - Jari menutup bertahap per jari sampai menyentuh.
  - Saat dilepas, jari tetap terbuka sampai tangan menjauh, lalu kembali rileks.
- **Ibu jari beroposisi dinamis.** Ia berayun dari samping telapak ke atas genggaman saat tangan bersiap, lalu
  kembali; ia tidak permanen dalam pose genggam. Ibu jari kini juga menutup lebih jauh (dalam rentangnya) pada
  objek ramping sampai menyentuh. Hasilnya, botol kini disentuh ibu jari.
- **Refleks permukaan.** Gradien SDF, maksimal 4 iterasi. Margin untuk objek di tangan kini naik bertahap saat
  serah-terima; dulu tangan tertendang ±4 mm dalam satu frame.
- **Lengan baju kontinu.**
  - Radius sama di engine dan renderer, dengan taper ke manset.
  - Roll lengan bawah didistribusikan dari siku, stateless supaya tetap deterministik.
  - Perencanaan dan audit memakai radius lengan baju yang sebenarnya. Inilah yang memperbaiki lengan baju
    yang menembus jeruk di f287–352 (V5 asli sampai −50 mm).

**Gerak alami**
- Pergeseran berat: pinggul mundur saat badan condong (IK kaki, kaki tetap menapak).
- Antisipasi: tarik mundur kecil sebelum menjangkau.
- Jalur jangkau diparametrisasi panjang busur, tanpa ledakan kecepatan.
- Bahu memimpin, lalu follow-through.
- Pergelangan sedikit tertinggal, lalu settle.
- Napas, idle sway dan mikro-gerak kepala.
- Mata mendahului kepala sekitar 0,15 s, dengan batas kepala saat "show".
- Lokomotif diadopsi dari three-procedural-locomotion (MIT), dengan langkah, berhenti dan berbalik menghadap
  setelah tiba.

**Aksi baru (lapisan lengan per tangan)**
- Gesture `wave`, `point`, `palm` dan `fist`, untuk tangan mana pun.
- `use: 'drink'`: bibir cangkir ke mulut, lalu cangkir dimiringkan dengan poros di bibir cangkir.
- Isyarat tatap (`looks`).
- Tangan kanan sama penuhnya dengan tangan kiri.

---

## 3. Fase 1 — generalisasi: enam konfigurasi lewat engine baru

Tabelnya ada di §8. Ringkasnya:
- Keenam konfigurasi LULUS gate tangan.
- Short (1,28 m) dan shortArm (armRatio 0,28), yang dulu gagal, kini lulus dengan langkah samping korektif ke
  kotak. Short melangkah 21 cm; shortArm berdiri lebih dekat ke botol lalu melangkah 40 cm.
- Objek, target, kamera dan timing tidak diubah.
- Sheet visual (depan / samping / tiga perempat / close-up pada f104, f212 dan f300):
  - `docs/v51/evidence/matrix-f104.jpg`
  - `docs/v51/evidence/matrix-f212.jpg`
  - `docs/v51/evidence/matrix-f300.jpg`

---

## 4. Fase 2–3 — tubuh atas dan gerak alami: apa yang terlihat

| Permintaan | Status | Bukti |
|---|---|---|
| Artikulasi bahu / klavikula, volume bahu | Ada | `Pak-Arif-SlowMo-Shoulder.mp4` (¼ kecepatan, 4 momen, sudut depan; artefak garis putih dari sudut belakang di versi lama sudah tidak muncul) |
| Kontinuitas lengan baju | Ada | before/after f290 dan f352: lengan baju V5 menembus jeruk, V5.1 lewat di atasnya (`before-after-v51.jpg`) |
| Siku anatomis, tanpa lompatan | Ada | Lompatan siku 9 m/s (shortArm), lonjakan 5,7 m/s (tall) dan jentikan saat retract sudah dihapus. Kecepatan maks siku di semua konfigurasi ≤ 3,1 m/s. |
| Distribusi twist lengan bawah | Ada | Roll dari siku (renderer), dibatasi ±1,36 rad |
| Pergelangan natural | Ada, dengan pengecualian | ≤ 40–45° saat bebas atau membawa. Saat telapak menempel di objek diam (frame genggam V5), pergelangan mencapai 48° pada kotak di kontrol dan 57° di shortArm (§7). |
| Jari independen, oposisi ibu jari dinamis, tangan rileks, membuka sebelum menjangkau, lepas dan pulih | Ada | `Pak-Arif-SlowMo-Hands.mp4` (botol, jeruk, kotak, minum, kepal-buka, lambai); kontak per jari = 1,0 |
| Audit tabrakan: lengan atas, siku, lengan bawah, lengan baju, pergelangan, telapak, tiap jari vs torso, meja, target, objek tetangga | Ada | `audit-*.json`: gate tangan per bagian (telapak, f0–f3, ibu jari) plus kelas ekstra (lengan baju, manset, lengan bawah vs torso) |
| Overlap lengan baju/jeruk f287–352 | Diperbaiki | Akar masalah: proxy lengan perencanaan terlalu tipis, dan kotak tidak di depan bahu. Sekarang memakai radius lengan baju asli, langkah korektif dan angkat siku. |
| Pergelangan 59° pada target tak terjangkau | Diperbaiki | `unreachable-far`: pergelangan maks 14,6°, tangan berhenti jauh dan bersih, objek tidak dipindah |
| Pergeseran berat, antisipasi, lead/follow bahu, lag pergelangan, stabilisasi kepala, mata dulu, idle, kaki menapak, kontinuitas kecepatan | Ada | Benchmark MP4 dan audit gerak (kecepatan dan akselerasi maks per sendi) |

---

## 5. Fase 5 — authoring agen dan rentang yang didukung

**Consumer bersih** (`examples/handling/consumer-authoring/`, dijalankan oleh `tools/consumer-run.ts`):
1. `npm run build:lib`, lalu `npm pack`.
2. Folder baru, lalu `npm install <tarball>`. `@usemosio/rigo` di-resolve ke `consumer/node_modules`, bukan ke
   repo.
3. `validate.ts` (API publik saja) dan `render.ts` (bundel esbuild dari paket terinstal) untuk tiga file karakter.

Agen hanya mengubah `character*.json`. Engine, solver, adegan dan fixture tidak disentuh. Hasilnya (§8):
- kontrol: lulus, 1 langkah korektif;
- agen A: lulus; `APPROACH_CLEARANCE` botol (lengan baju di bawah preferensi 5 mm, tangan bersih);
- agen B: lulus, 1 langkah.

Identitas tetap konsisten: baret, kacamata bulat, rambut abu-abu, kemeja berkancing, kulit dan wajah yang sama.
Lihat `docs/v51/evidence/consumer-compare.jpg` (kontrol | A | B pada momen dan view yang sama). Video per karakter
ada di `consumer-run/consumer/out/*/take.mp4`.

**Rentang yang didukung** (sweep 37 titik, satu parameter dari kontrol, adegan yang sama; tabel lengkap di §8):

| Parameter | Didukung (ketiga objek diangkat, gate lulus) | Di luar rentang (dilaporkan, tidak dipalsukan) |
|---|---|---|
| `height` | 1,25–1,9 m | 1,2 m: botol kurang 3 mm (`UNREACHABLE_TARGET`). ≤ 1,1 m: `SUPPORT_TOO_HIGH`. 2,0 m: jeruk `BLOCKED_APPROACH` |
| `headRatio` | 0,18–0,42 | 0,45: kotak `BLOCKED_APPROACH`. 0,5: bahu turun ke permukaan meja (`SUPPORT_TOO_HIGH`) |
| `armRatio` | 0,24–0,40 | 0,22: kotak tak terjangkau setelah langkah |
| `shoulders` | 0–1 | — |
| `belly` | 0–0,8 | — |
| `build` | 0–1 | — |
| `legRatio` | 0,30–0,55 | — |

Di **semua** 37 titik, termasuk yang di luar rentang, tangan yang digambar tidak pernah masuk ke objek atau meja.

Kombinasi parameter hanya terbukti untuk enam kasus matriks dan dua edit agen. Sweep ini satu parameter, bukan
grid.

**Konfigurasi yang tidak didukung**
- Rig tanpa tangan artikulasi (tangan sarung atau stickman). Mereka tetap memakai jalur default; tidak ada kontak
  per jari, dan lima jari tidak dipaksakan.
- Lengan pendek atau tanpa lengan baju pada jalur artikulasi; jalur ini selalu menggambar lengan baju panjang.
- Rig non-humanoid.
- Genggaman dua tangan.
- Bentuk selain kotak, silinder dan bola.
- Objek lebih berat dari bawaan satu tangan.
- Meja yang miring.
- Lebih dari satu meja sebagai penopang tangan.

---

## 6. Fase 4 — benchmark satu karakter (Pak Arif saja, 36 s)

`examples/handling/pak-arif-benchmark/scene.json` menyusun aksi dengan API yang sama. Tidak ada koordinat sendi
yang di-hardcode; yang ditulis hanya objek, target, waktu dan isyarat wajah.

| # | Perilaku | Waktu |
|---|---|---|
| 1 | Idle santai | 0–1,8 s, dan di antara aksi |
| 2 | Berjalan dan berhenti | 1,8 s → titik berdiri yang dihitung |
| 3 | Berbalik natural | Berbalik menghadap meja setelah tiba |
| 4 | Melambai (tangan kanan, 3 siklus, menghindari kepala) | 6,0–8,4 s |
| 5 | Menunjuk (kiri, ke botol) | 8,6–10,4 s |
| 6 | Telapak terbuka (kanan) | 10,4–12,2 s |
| 7 | Mengepal dan membuka (kanan, 2 siklus) | 12,2–14,4 s |
| 8 | Mengambil benda berbeda: botol, jeruk, kotak (kiri, ambil–tunjukkan–kembalikan) | 14,6–28,1 s |
| 9–10 | Minum dari cangkir dan mengembalikannya (kanan) | 28,4–33,4 s |
| 11 | Interaksi tangan kanan | Lambai, telapak, kepal, cangkir |
| 12 | Akting wajah dan lip-sync | Ekspresi (senang/gembira/kaget), kedip, 5 frasa (mulai 6,76 / 16,5 / 21,17 / 25,56 / 33,99 s) |

Deliverable benchmark:
- `Pak-Arif-Benchmark.mp4`: 1200×900, 24 fps, 864 frame, dengan suara.
- `Pak-Arif-Benchmark.html`: interaktif dengan view Film / Badan / Wajah / Profil / Tangan, drag orbit, tombol 360°,
  dan kecepatan 0,5× / 0,25×.

---

## 7. Keterbatasan yang tersisa (jujur)

1. **Kecepatan retract.** Timing sub-fase berasal dari V5: tangan meninggalkan objek dalam ~0,5 s. Akibatnya puncak
   kecepatan tangan 2,2–2,9 m/s dan siku sampai ~3,1 m/s. Gerakan ini sudah kontinu, tanpa lompatan, tetapi terasa
   cepat atau tegas. Memperlambatnya berarti mengubah pembagian waktu aksi, dan itu belum dilakukan.
2. **Pergelangan saat menggenggam kotak diam mencapai 48° (kontrol) sampai 57° (shortArm).** Frame genggam V5 menentukan orientasi telapak pada
   sisi kotak. Pembatas pergelangan tidak berlaku saat telapak menempel, karena genggaman harus eksak.
3. **Kontak lengan baju dan manset** dengan kotak (sampai −4,2 mm di short) dan dengan meja (sampai −4,6 mm di
   chibi) masih terjadi sesaat saat melepas atau menurunkan. Ini dilaporkan sebagai ukuran ekstra, bukan gate tangan.
4. **Lengan bawah vs torso −1 sampai −4,3 mm** pada frame berjalan awal (f7–f19). Penyebabnya ayunan lengan dari
   library lokomotif yang dilapis tubuh berperut; terlihat sebagai lengan baju yang menyentuh pinggang.
5. **Langkah korektif** (biasanya ~21 cm, sampai 40 cm) mengubah posisi berdiri sebelum kotak di sebagian besar
   konfigurasi, termasuk kontrol. Ini perilaku engine yang disengaja, bukan perubahan koreografi objek, tetapi
   terlihat di layar.
6. **Rentang hanya terbukti untuk adegan ini** (meja 0,78 m, jarak antarobjek 0,30–0,45 m) dan satu parameter
   pada satu waktu.
7. **Audit gerak hanya mengukur sendi kiri, kepala dan pelvis.** Tangan kanan diukur untuk kontak; kecepatannya
   belum masuk tabel.
8. **Waktu perencanaan** 3–13 s per konfigurasi di Node; konfigurasi di luar rentang sampai ~60 s.
9. **Halaman consumer tidak menganimasikan wajah**; akting wajah hanya ada di halaman Pak Arif dan benchmark.
10. **Suara lip-sync** adalah suara Piper sintetis dari dataset CC BY-NC-SA (non-komersial). Ia hanya ada di demo,
    tidak di paket npm (diverifikasi: tarball tidak berisi wav maupun examples).
11. **Kualitas akting** (timing lambaian, ekspresi) adalah penilaian subjektif yang belum direview Ujang.

---

## 8. Tabel angka

### Matriks enam konfigurasi (audit mesh yang dirender, 384 frame)

| Konfigurasi | Gate | Langkah korektif | Min tangan (mm) | Celah maks saat dibawa (mm) | Galat IK maks (mm) | Posisi akhir (mm) | Slide (mm) | Min ke meja (mm) | Kontak ibu jari | Puncak pergelangan (°) | Kecepatan maks pergelangan / siku (m/s) | Peringatan |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| control | LULUS | 1 | 0.143 | 0.144 | 0 | 0 | 0 | 4.28 | 1 / 1 / 1 | 48.0 | 2.37 / 2.826 | — |
| wardrobe | LULUS | 1 | 0.143 | 0.144 | 0 | 0 | 0 | 4.28 | 1 / 1 / 1 | 48.0 | 2.37 / 2.826 | — |
| short | LULUS | 1 | 0.122 | 0.123 | 0 | 0 | 0 | 2.81 | 1 / 1 / 1 | 40.5 | 2.182 / 2.567 | APPROACH_CLEARANCE:kotak -0.7 mm |
| tall | LULUS | 0 | 0.169 | 0.170 | 0 | 0 | 0 | 5.54 | 1 / 1 / 1 | 48.8 | 2.942 / 3.071 | APPROACH_CLEARANCE:botol -1 mm |
| shortArm | LULUS | 1 | 0.142 | 0.143 | 0 | 0 | 0 | 13.10 | 1 / 1 / 1 | 57.4 | 2.369 / 2.292 | — |
| chibi | LULUS | 1 | 0.142 | 0.143 | 0 | 0 | 0 | 9.38 | 1 / 1 / 1 | 43.5 | 2.45 / 2.892 | APPROACH_CLEARANCE:botol -0.1 mm |

### Per objek, benchmark 36 s (864 frame)

| Objek | Tangan | Frame dipegang | Min tangan (mm) @frame | Celah maks (mm) | IK (mm) | Akhir (mm) | Slide (mm) | Kontak telapak / f0–f3 / ibu jari | Puncak pergelangan (°) |
|---|---|---|---|---|---|---|---|---|---|
| botol | kiri | 55 | 0.1429 @380 | 0.143 | 0 | 0 | 0 | 1 / 1, 1, 1, 1 / 1 | 40.1 |
| jeruk | kiri | 55 | 0.1429 @486 | 0.1438 | 0 | 0 | 0 | 1 / 1, 1, 1, 1 / 1 | 31.61 |
| kotak | kiri | 55 | 0.1429 @593 | 0.1431 | 0 | 0 | 0 | 1 / 1, 1, 1, 1 / 1 | 40.11 |
| cangkir | kanan | 62 | 0.1429 @713 | 0.1437 | 0 | 0 | 0 | 1 / 1, 1, 1, 1 / 1 | 30.22 |

Meja: min 4.5305 mm. Gerak: wrist.L maks 2.463 m/s (frame 669), akselerasi maks 41.02 m/s², elbow.L maks 2.641 m/s (frame 668), akselerasi maks 70.01 m/s², shoulder.L maks 1.398 m/s (frame 72), akselerasi maks 17.35 m/s², head maks 1.452 m/s (frame 72), akselerasi maks 21.46 m/s², pelvis maks 1.056 m/s (frame 62), akselerasi maks 11.38 m/s².

### Varian dan uji negatif

| Kasus | Hasil audit | Catatan |
|---|---|---|
| variation | LULUS | botol: min 0.1429 mm, dipegang 55, slide 0; jeruk: min 0.143 mm, dipegang 55, slide 0; kotak: min 0.1416 mm, dipegang 41, slide 0; CORRECTIVE_STEP:kotak:0.18 |
| unreachable | LULUS | botol: min 0.1429 mm, dipegang 55, slide 0; jeruk: min 0.1429 mm, dipegang 55, slide 0; kotak: min 0.1431 mm, dipegang 29, slide 0; CORRECTIVE_STEP:kotak:0.404 |
| unreachable-far | LULUS | botol: min 0.1429 mm, dipegang 55, slide 0; jeruk: min 0.1431 mm, dipegang 39, slide 0; kotak: min 273.1328 mm, dipegang 0, slide 0; UNREACHABLE_TARGET:kotak:325.1, CORRECTIVE_STEP:jeruk:0.214 |
| fault-release | GAGAL (seharusnya) | botol: min -2.6009 mm, dipegang 55, slide 6; jeruk: min -2.3426 mm, dipegang 55, slide 6; kotak: min 0.1359 mm, dipegang 39, slide 6; CORRECTIVE_STEP:kotak:0.214 |
| fault-penetrate | GAGAL (seharusnya) | botol: min -2.8433 mm, dipegang 55, slide 3; jeruk: min -2.1545 mm, dipegang 55, slide 3; kotak: min -2.2924 mm, dipegang 39, slide 3; CORRECTIVE_STEP:kotak:0.214 |

### Sweep rentang (satu parameter, dari kontrol, adegan sama)

| Parameter | Nilai | Hasil | Min tangan (mm) | Min meja (mm) | Min lengan baju (mm) | Langkah | Diagnostik |
|---|---|---|---|---|---|---|---|
| height | 1 | sebagian (dilaporkan) | 238.671 | 75.18 | 247.42 | 0 | SUPPORT_TOO_HIGH:botol, SUPPORT_TOO_HIGH:jeruk, SUPPORT_TOO_HIGH:kotak |
| height | 1.1 | sebagian (dilaporkan) | 121.298 | 4.42 | 186.83 | 0 | SUPPORT_TOO_HIGH:botol, SUPPORT_TOO_HIGH:jeruk, SUPPORT_TOO_HIGH:kotak |
| height | 1.2 | sebagian (dilaporkan) | 0.109 | 4 | -3.07 | 1 | UNREACHABLE_TARGET:botol, APPROACH_CLEARANCE:kotak |
| height | 1.25 | lulus | 0.106 | 4.08 | -1.46 | 1 | APPROACH_CLEARANCE:kotak |
| height | 1.28 | lulus | 0.11 | 3.67 | -0.83 | 1 | APPROACH_CLEARANCE:kotak |
| height | 1.4 | lulus | 0.133 | 11.58 | 2.35 | 1 | — |
| height | 1.6 | lulus | 0.152 | 10.21 | 3 | 0 | — |
| height | 1.77 | lulus | 0.168 | 5.54 | 3 | 0 | APPROACH_CLEARANCE:botol |
| height | 1.9 | GAGAL | 0.181 | -2.29 | 6.86 | 0 | — |
| height | 2 | sebagian (dilaporkan) | 0.19 | 1.94 | 3 | 1 | BLOCKED_APPROACH:jeruk |
| headRatio | 0.18 | lulus | 0.149 | 10.09 | 3 | 0 | APPROACH_CLEARANCE:botol |
| headRatio | 0.22 | lulus | 0.147 | 11.74 | 3 | 0 | APPROACH_CLEARANCE:botol |
| headRatio | 0.3 | lulus | 0.143 | 4.64 | 3 | 1 | — |
| headRatio | 0.38 | lulus | 0.143 | 4.18 | 3 | 1 | — |
| headRatio | 0.42 | lulus | 0.143 | 3.38 | 2.71 | 1 | — |
| headRatio | 0.45 | sebagian (dilaporkan) | 0.143 | 3 | 17.48 | 0 | APPROACH_CLEARANCE:botol, BLOCKED_APPROACH:kotak |
| headRatio | 0.5 | sebagian (dilaporkan) | 96.241 | 3.28 | 197.27 | 0 | SUPPORT_TOO_HIGH:botol, SUPPORT_TOO_HIGH:jeruk, SUPPORT_TOO_HIGH:kotak |
| armRatio | 0.22 | sebagian (dilaporkan) | 0.143 | 13.1 | 3.04 | 0 | UNREACHABLE_TARGET:kotak |
| armRatio | 0.24 | lulus | 0.143 | 13.1 | -1.34 | 1 | APPROACH_CLEARANCE:kotak |
| armRatio | 0.26 | lulus | 0.143 | 13.1 | -2.09 | 1 | APPROACH_CLEARANCE:kotak |
| armRatio | 0.28 | lulus | 0.143 | 13.1 | -0.2 | 1 | — |
| armRatio | 0.32 | lulus | 0.143 | 13.06 | 3 | 0 | — |
| armRatio | 0.36 | lulus | 0.146 | 12.1 | 3 | 0 | — |
| armRatio | 0.4 | lulus | 0.153 | 10.19 | 3 | 0 | — |
| shoulders | 0 | lulus | 0.143 | 11.43 | 3 | 1 | APPROACH_CLEARANCE:kotak |
| shoulders | 0.5 | lulus | 0.143 | 4.65 | 3 | 1 | — |
| shoulders | 1 | lulus | 0.143 | 12.97 | 3 | 1 | — |
| belly | 0 | lulus | 0.143 | 10.81 | 3 | 0 | — |
| belly | 0.42 | lulus | 0.143 | 4.64 | 3 | 1 | — |
| belly | 0.8 | lulus | 0.143 | 12.96 | 3 | 0 | — |
| build | 0 | lulus | 0.143 | 3.54 | 3 | 0 | — |
| build | 0.44 | lulus | 0.143 | 4.64 | 3 | 1 | — |
| build | 1 | lulus | 0.143 | 12.96 | 0.71 | 0 | — |
| legRatio | 0.3 | lulus | 0.143 | 12.8 | 0.49 | 0 | APPROACH_CLEARANCE:botol |
| legRatio | 0.38 | lulus | 0.143 | 12.97 | 1.26 | 0 | — |
| legRatio | 0.45 | lulus | 0.143 | 4.64 | 3 | 1 | — |
| legRatio | 0.55 | lulus | 0.143 | 12.97 | -0.51 | 0 | — |

### Consumer bersih (tarball `npm pack`, instalasi baru)

| Karakter | Gate | Rencana (s) | Per objek: min tangan / celah / IK / akhir (mm), frame dipegang | Diagnostik (selain margin) |
|---|---|---|---|---|
| kontrol | LULUS | 7.874 | botol 0.143 / 0.143 / 0 / 0, 55; jeruk 0.143 / 0.144 / 0 / 0, 55; kotak 0.143 / 0.143 / 0 / 0, 39 | CORRECTIVE_STEP kotak 0.214 |
| agen A | LULUS | 5.287 | botol 0.155 / 0.155 / 0 / 0, 55; jeruk 0.155 / 0.156 / 0 / 0, 55; kotak 0.155 / 0.155 / 0 / 0, 55 | APPROACH_CLEARANCE botol -1.6 |
| agen B | LULUS | 10.314 | botol 0.129 / 0.129 / 0 / 0, 55; jeruk 0.129 / 0.13 / 0 / 0, 55; kotak 0.123 / 0.123 / 0 / 0, 40 | CORRECTIVE_STEP kotak 0.214 |

---

## 9. Tes dan reproduksi

- `npx tsc --noEmit -p .`: bersih.
- `npm test`: **139/139 lulus**, termasuk:
  - matriks control/short/shortArm;
  - langkah korektif;
  - unreachable-far;
  - blocked (headRatio 0,45);
  - support terlalu tinggi (1,1 m);
  - uji negatif lepas/tembus;
  - gesture dan minum;
  - akses acak;
  - default tak berubah.
- `node tools/integration.ts`: **31 PASS, 0 FAIL**, termasuk consumer opt-in dari paket yang di-build dan `rigo verify full`.
- Jalur default: still `cup-scene`, `b-inflation` dan `nenek` pada f0/40/90 **identik byte dengan cf58cfb (9/9)**.
- Determinisme film: 864 frame dirender; 45 frame dirender ulang mundur, acak dan setelah reload: **0 mismatch**
  (`export-seek-determinism.json`).

Perintah:

```bash
tools/dev/v51-all.sh out/v51
```

```bash
node --conditions=source tools/dev/ranges.ts out/v51/ranges.json
```

```bash
python3 -I tools/dev/v51-summary.py out/v51 > out/v51/summary.json
```

```bash
python3 -I tools/dev/v51-tables.py out/v51
```

`v51-all.sh` menjalankan audit, export dan determinisme, slow-mo, sheet, lalu consumer run. Sheet memerlukan Pillow
(`PY=`).

---

## 10. Kesimpulan teknis

V5.1 mengubah port V5 dari demo satu set proporsi menjadi kemampuan engine yang bisa digeneralisasi **dalam
rentang yang terukur**:
- keenam konfigurasi dan kedua edit agen lulus gate tangan pada mesh yang dirender;
- kontak per jari, termasuk ibu jari, penuh;
- di luar rentang, sistem melapor dan tidak mengangkat, alih-alih menembus atau memindahkan objek;
- lompatan siku, snap pergelangan dan sentakan refleks yang terlihat di slow-motion sudah dihilangkan pada
  akarnya.

Hasil ini **belum layak menjadi default**:
- retract masih cepat;
- pergelangan pada genggam kotak masih tinggi;
- lengan baju masih menyentuh sesaat;
- rentang baru terbukti untuk satu adegan;
- kualitas akting belum direview.

Rekomendasi: pertahankan sebagai jalur opt-in eksperimental. Minta review visual Ujang pada `Pak-Arif-Benchmark.mp4`,
kedua video slow-mo dan sheet matriks. Prioritas berikutnya adalah timing retract yang bergantung jarak dan frame
genggam kotak yang lebih netral.
