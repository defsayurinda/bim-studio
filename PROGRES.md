# Progres BIM Studio

Diperbarui: 25 Des 2026. Mode: Delegasi.

## Sekarang

- P0-P5 selesai (P5: tab Gambar dan Koordinasi). Status: draf atas delegasi, belum ditinjau Defsa.

## Langkah berikutnya (persis)

1. P6 Dimensi BIM 1D-10D + Cara saya kerja (`00 RANCANGAN.md`); zona K3 dari `app/src/alat.ts` bisa dipakai 8D.
2. P7 beranda, tur 2 menit, EN; P8 video Blender; P9 audit + rilis.

## Menunggu Defsa

- Pagu Rp 168 miliar (RAB Rp 286,2 miliar) ditampilkan di tab Biaya atau tidak.
- Foto profil, isi CV, sertifikat.

## Catatan per paket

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
Bulan cashflow dari tanggal mulai minggu [Asumsi]. `rab.json` juga memuat pagu Rp 168 miliar (RAB lebih
Rp 118,2 miliar); belum ditampilkan, menunggu keputusan Defsa.

**Catatan P2:** tautan jadwal dan lembar gambar berlabel [Asumsi] (gambar dipilih dari judul lembar,
`lembarElemen`). Isu K-04b tidak punya titik di sumber, jadi 9 pin di model dan 10 di daftar; beberapa pin
berdekatan saling menutup (pakai daftar).

**Catatan data:** Σ biaya kegiatan jadwal xlsx (Rp 257.857.917.002) beda Rp 5.161 dari RAB 8b I-VII
(SMKK 2.757.100.816 vs 2.757.100.811) di sumber; tidak diubah. Lantai elemen dihitung dari elevasi
(pelat/balok ikut muka atas); pondasi masuk "Basement".

**Belum ada:** foto profil, isi CV, sertifikat (dari Defsa); realisasi kurva S belum diputuskan (JSON `null`).
