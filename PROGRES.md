# Progres BIM Studio

Terakhir dikerjakan: 2026-12-26
Mode: Delegasi.

## Sekarang

- P0-P9 selesai. P9 (26 Des 2026): model MEP penuh, alat penampil BIM, clash MEP + BCF, penjelasan pagu. Status: atas delegasi
  Defsa ("lengkapi semuanya"), belum ditinjau Defsa di layar.
- Rilis terakhir: https://github.com/defsayurinda/bim-studio/releases/tag/v1.0.0

## Langkah berikutnya (persis)

1. Tidak ada paket terbuka. Bila data studi kasus berubah: `../10 Studi Kasus Terpadu/.venv/Scripts/python.exe pipa/bangun.py`,
   lalu `python skrip/ambil.py` di `../12 Pusat`.

## Menunggu Defsa

- Foto profil dan sertifikat (CV menaut ke situs portofolio).

## Tenggat

## Catatan per paket

**P9 (26 Des 2026):** `pipa/mep.py` (IFC MEP 7.9 -> `mep.glb` 4,5 MB, `mep.json`, `ruang.json`), dimuat hanya bila diminta. Alat di tab
Model (`bim-ui.ts`, `bim-data.ts`, `viewer.ts`): pohon, cari, ruang, ukur, kotak potong, jalan, urai lantai, tembus pandang, warna menurut
data, sudut pandang tersimpan dan tautan, CSV, IFC. Koordinasi: 62 clash MEP-MEP + 3 MEP-STR, BCF 2.1. Biaya: pagu Rp 168 M, selisih
Rp 118,2 M = Rp 102,6 M karena luas + Rp 15,6 M karena harga (dihitung dari data, diuji). Jadwal 4D memuat MEP di layar non-sentuh.
Berkas BCF belum dicoba di Revit/Solibri. Uji: pipa 8, `npm test` 19, build, Playwright 1280 dan 375 px.

**P8 (25 Des 2026):** rincian di `01 RENCANA P8 STUDIO.md`. `pipa/bentuk.py` (kaca, kusen, pintu, mobil, pagar), `app/padat.mjs`
(model 10,6 -> 3,9 MB, urutan segitiga dicek sama), `app/src/studio.ts` + `alat.ts` (disalin ke `../12 Pusat` lewat `ambil.py` di sana),
`skrip/rekam_video.py` -> `app/public/video/konstruksi.mp4`. Data elemen tidak berubah selain kolom `mesh` dan teks `sumber_desain`.
Uji: pipa 7, `npm test` 13, build, Playwright 1280 dan 375 px; animasi 58 fps di Iris Xe.

**P6-P7 (25 Des 2026):** `tab-dimensi.ts` + `dimensi-data.ts` (1D-10D, angka dihitung dari data; karbon, energi, jadwal
perawatan, dan produktivitas tidak ada di sumber, ditulis [ANGKA BELUM ADA]); halaman Cara kerja 6 langkah; beranda
dengan angka kunci (`fakta.ts`, dicocokkan ke data oleh uji), tautan CV, GeoSR, Adaptasi; `tur.ts` 8 langkah × 15 detik
(jeda, maju, mundur; tidak maju sendiri bila gerak dikurangi). Uji: 13 lolos, Playwright 1280 dan 375 px ID/EN bersih.

**P5 (25 Des 2026):** `tab-gambar.ts` (89 lembar, saring disiplin, cari, zoom/geser/cubit, tautan `#/proyek/gambar/<no>`,
"Lihat di model" menyorot elemen terkait [Asumsi]); `tab-koordinasi.ts` (KPI, 10 isu dengan kamera ke titik, 300 contoh
clash, cek aturan, validasi IFC, register dokumen; RFI tidak ada di sumber). `viewer.focus()` baru. Uji: `npm test` 10
lolos (KPI = ringkasan sumber), build, Playwright 1280 dan 375 px ID/EN tanpa luapan dan tanpa galat konsol (`docs/img/p5-*`).

**P0-P3 (14 Des 2026):** P0-P4 selesai. P3: tab Jadwal 4D (`app/src/tab-jadwal.ts`, `alat.ts`, `styles/jadwal.css`,
`i18n/jadwal.*.json`): Gantt 21 kegiatan + jaringan CPM (jalur kritis dari xml), penggeser waktu + putar (1×/2×/4×) yang
membangun model per kegiatan (elemen oranye = berjalan, belum = tersembunyi), alat prosedural per fase (rig tiang bor,
ekskavator + volume tanah galian, pompa dewatering, truk mixer, tower crane 2 unit, perancah/bekisting, scissor lift),
site layout + zona K3 (tombol), kurva S rencana dengan garis waktu. Uji: `npm run build`; tangkapan `docs/img/jadwal-*`
(galian M18, struktur LT3 M32, finishing M80; desktop + HP; layout; CPM); ±60 fps saat putar (Playwright Chromium).
Status: draf atas delegasi, belum ditinjau Defsa.

**Catatan P3:** [Asumsi] tautan 4D paling spesifik menang (Pintu lift → LIF, Lereng → LHN); kolom/dinding inti B1 dan
pelat LT1 ikut GAL; konteks (mobil, pohon, papan nama) muncul di minggu 98; urutan pasang dalam kegiatan: lantai, tinggi,
lalu sumbu x. Letak alat, jalur truk, dan zona K3 hanya visualisasi. MEP1, UJI, TC, MP, SMKK tanpa elemen model.

**P4 (tab Biaya 5D):** KPI, komposisi 7 divisi, kurva S rencana + cashflow bulanan/mingguan, RAB bertingkat
(cari, urut, lipat, CSV), BOQ tertaut model dua arah (`viewer.highlight`). Uji: `npm test` (total Rp 286.222.282.143,
rekap, cashflow, CSV, tautan BOQ), `npm run build`, desktop + HP (`docs/img/p4-*`). Draf atas delegasi.
Bulan cashflow dari tanggal mulai minggu [Asumsi]. 

**Catatan P2:** tautan jadwal dan lembar gambar berlabel [Asumsi] (gambar dipilih dari judul lembar,
`lembarElemen`). Isu K-04b tidak punya titik di sumber, jadi 9 pin di model dan 10 di daftar; beberapa pin
berdekatan saling menutup (pakai daftar).

**Catatan data:** Σ biaya kegiatan jadwal xlsx (Rp 257.857.917.002) beda Rp 5.161 dari RAB 8b I-VII
(SMKK 2.757.100.816 vs 2.757.100.811) di sumber; tidak diubah. Lantai elemen dihitung dari elevasi
(pelat/balok ikut muka atas); pondasi masuk "Basement".

**Belum ada:** foto profil, isi CV, sertifikat (dari Defsa); realisasi kurva S belum diputuskan (JSON `null`).
