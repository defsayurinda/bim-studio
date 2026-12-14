# Progres BIM Studio

**Posisi (14 Des 2026):** P0, P1, P2, P4 selesai. P2: tab Model interaktif (klik elemen → kartu data, RAB, jadwal,
gambar; filter lantai dan kategori; potongan; tampilan isometrik/atas/depan; reset; sembunyikan objek situs; pin
isu clash). Uji: `npm run build`, klik kolom/balok/pin di desktop dan HP (`docs/img/`), ±60 fps (Iris Xe).
Status: draf atas delegasi, belum ditinjau Defsa.

**Langkah berikutnya:** P3 Jadwal 4D (`jadwal.json` `tautan_4d`; pencocokan elemen sudah ada di `app/src/data.ts`),
lalu P5 Gambar + Koordinasi.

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
