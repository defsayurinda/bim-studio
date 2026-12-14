# Rancangan BIM Studio (portofolio interaktif)

Status: **disetujui Defsa 14 Des 2026** (hasil wawancara 14 Des 2026).
Acuan gaya: video "GPT-6.3 Astra for Construction" (aplikasi proyek "Garage & workshop": tab Model / Drawings /
Design review / Register, model isometrik ber-pin isu, jadwal 4D 28 tahap dengan penggeser waktu dan alat berat).

## Keputusan wawancara

| Butir | Keputusan |
|---|---|
| Isi utama | RS Tepian Batanghari 6 lt + basement (studi kasus); struktur siap ditambah proyek lain |
| Teknologi | Web interaktif (Three.js, glTF) + video Blender sinematik 1-2 menit |
| Repo | Publik baru `defsayurinda/bim-studio`, situs `defsayurinda.github.io/bim-studio` |
| Data | Hasil hitungan asli studi kasus; yang belum ada ditandai [ANGKA BELUM ADA] |
| Penonton | Rekruter kontraktor/konsultan, dosen/beasiswa S2, klien freelance |
| BIM | 3D-7D berfungsi dengan data asli; 1D-2D dan 8D-10D halaman penjelasan + demo ringkas |
| Bahasa | Dua bahasa ID/EN (tombol ganti) |
| Gaya | Setara studio profesional: terang, bersih, kartu, tipografi rapi, aksen hangat |
| Animasi | Lengkap dengan alat: galian basement, dewatering, pondasi, struktur per lantai, crane, bekisting, MEP, fasad, finishing |
| Privasi | Tampil penuh + disclaimer "studi kasus akademik, bukan proyek nyata"; kunci jawaban tetap privat; pindai privasi sebelum push |
| Model | IFC federasi `model/RSTB-FED-T7.ifc` → glTF (web) dan impor Blender (video) |
| Waktu | Bertahap: v1 ±1 minggu, modul lain tiap minggu |

## Peta situs

1. **Beranda (dashboard portofolio)**: profil + CV unduh, kartu proyek (RS dulu), alat buatan sendiri (GeoFEM3D, plugin,
   skrip), sertifikat & pengalaman, tombol **Mulai tur 2 menit**.
2. **Proyek RS** (aplikasi seperti video), tab:
   - **Model (3D)**: putar/potong/isolasi lantai; klik elemen → dimensi, mutu, tulangan, volume, harga, tanggal cor, gambar terkait.
   - **Jadwal (4D)**: Gantt, jalur kritis (CPM), penggeser waktu yang membangun model per tahap, site layout per fase.
   - **Biaya (5D)**: RAB per pekerjaan, BOQ/take-off dari model, kurva S rencana vs realisasi, cashflow.
   - **Gambar (DED)**: penampil lembar A3 arsitektur/struktur/MEP + RKS, tertaut ke elemen 3D.
   - **Koordinasi**: pin isu dan clash di model, RFI, register dokumen.
   - **Dimensi BIM**: 1D-10D; 6D energi/keberlanjutan, 7D pemeliharaan (aset + jadwal perawatan), 8D K3 (zona bahaya,
     crane), 9D lean, 10D industrialisasi.
3. **Cara saya kerja**: alur openBIM penyelidikan tanah → desain → IFC → RAB → jadwal, dengan alat (Python, Blender, OpenSees, BIMCraft, CADCraft).
4. **Video**: animasi konstruksi Blender.

## Sumber data (studi kasus, tidak dihitung ulang)

| Modul | Berkas |
|---|---|
| Model | `model/RSTB-FED-T7.ifc`, `RSTB-ARS-T7-LOD300.ifc`, `RSTB-STR-T3-LOD200.ifc` |
| Clash/isu | `07 DED dan RKS/7.2 Koordinasi dan Clash.xlsx` |
| DED, RKS | `07 .../7.4-7.6 ... DED.pdf`, `7.7 RKS.pdf` |
| Volume, RAB | `08 RAB/8a Volume dan AHSP.xlsx`, `8b RAB SMKK VE.xlsx` |
| Jadwal, kurva S | `09 Jadwal/9 Jadwal.xml`, `9 Jadwal dan Kurva S.xlsx` |
| Render, video | `07 .../Render`, `07 .../Video` |

## Tahapan kerja (satu sesi per paket)

| Paket | Isi | Model/effort |
|---|---|---|
| P0 | Repo, kerangka situs (Vite + Three.js), sistem desain, i18n, CI Pages, README standar studio | Sonnet, medium |
| P1 | Pipa data: IFC → glTF + JSON elemen; RAB/jadwal/clash xlsx/xml → JSON; uji kecocokan total RAB | Opus, medium |
| P2 | Tab Model + klik elemen | Sonnet, medium |
| P3 | Tab Jadwal 4D + Gantt/CPM + site layout | Opus, medium |
| P4 | Tab Biaya (RAB, BOQ, kurva S, cashflow) | Sonnet, medium |
| P5 | Tab Gambar + Koordinasi | Sonnet, medium |
| P6 | Dimensi BIM 1D-10D + Cara saya kerja | Sonnet, medium |
| P7 | Beranda, profil, tur otomatis, EN | Sonnet, medium |
| P8 | Video Blender animasi konstruksi | Sonnet, medium |
| P9 | Audit (angka vs sumber, privasi, kinerja, tampilan HP) + rilis | Opus, high |

v1 = P0-P4 + beranda ringkas.

## Belum diputuskan

- Foto profil, isi CV, daftar sertifikat (dari Defsa).
- Realisasi kurva S: studi kasus hanya punya rencana; realisasi berupa skenario berlabel [Asumsi] atau dihilangkan.
- Domain khusus (opsional).
