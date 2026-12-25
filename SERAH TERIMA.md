# Serah terima P8 (kualitas studio), 25 Des 2026

Folder: `11 BIM Studio`, cabang `fitur/p8-studio` (belum di-push, belum PR). Uji cepat: `cd app; npx vite --port 5199`, lalu halaman
`uji-studio.html` (mesin 3D saja) atau `#/proyek/jadwal` (4D).

Selesai: `pipa/bentuk.py` (bentuk detail), `pipa/aset_studio.py` + `tekstur_studio.py` (pohon, langit, tekstur CC0),
`app/src/studio.ts` (mesin cahaya), `viewer.ts` (perspektif, siang/senja), `alat.ts` (alat berat dan lapangan), kamera otomatis 4D.

Belum (butir 2 dan 4 SELESAI di cabang `fitur/satu-keluarga` repo Pusat, situs, GeoSR; menu: `../12 Pusat/keluarga/sebar.py`):
1. Ukuran unduhan dan uji HP; tab dan `npm test` sudah lolos (58 fps di Iris Xe).
2. Satu desain dan satu menu untuk semua web: palet navy `#0c1a33` + krem `#fff9ee` + kuning `#f6a821`, judul Archivo, isi Source Sans 3;
   berkas menu bersama disalin ke tiap repo. Panduan: skill ui-ux-pro-max (MIT, sudah dibaca, aman: hanya pustaka bawaan Python).
3. `../12 Pusat`: pakai `studio.ts` + aset yang sama (perbarui `skrip/ambil.py`), lengkapi bagian skill, cara memakai AI, cara kerja MCP.
4. Terapkan menu dan desain ke `situs/` (geosr-lab/portofolio) dan GeoSR (geosr-lab.github.io).
5. Video konstruksi dari penampil yang sama dan halaman Video. 6. Audit, PR, terbit, rilis v1.0, perbarui PROGRES dan LOG.
