# Serah terima BIM Studio

> **SELESAI (25 Des 2026).** P5 dikerjakan; posisi ada di `PROGRES.md`.

- Waktu: 14 Des 2026, ±05.45 UTC (jatah 5 jam 92%, Defsa pindah akun).
- Folder: `Portofolio/11 BIM Studio` (repo `defsayurinda/bim-studio`, situs defsayurinda.github.io/bim-studio).
- `main` = `ae533c2` (P0-P4 tayang: PR #1-#4 merged). Serah terima ini di cabang `fitur/serah-terima-p5`.
- PR terbuka: tidak ada. Sesi samping: P0-P4 semuanya selesai/idle.
- Menunggu Defsa: pagu Rp 168 miliar (RAB Rp 286,2 miliar) ditampilkan di tab Biaya atau tidak.

## Langkah berikutnya: P5 (Sonnet, medium)

Kerjakan paket **P5** dari `00 RANCANGAN.md`. Baca `PROGRES.md` dulu. Cabang `fitur/p5-gambar-koordinasi` dari `main`
terbaru, PR lewat REST API (token Git Credential Manager, jangan dicetak), squash merge bila uji lolos, `git pull --ff-only`.
Kode tab di berkas sendiri (`app/src/tab-gambar.ts`, `app/src/tab-koordinasi.ts`), pola seperti `tab-biaya.ts`.

1. **Gambar**: 89 lembar WebP (`data/gambar.json`, `data/gambar/`) bergaya tab Drawings video referensi: daftar per
   disiplin di kiri, lembar di kanan (zoom/geser, cari judul), tombol "lihat di model" bila ada tautan ([Asumsi]); RKS bila ada di `data/`.
2. **Koordinasi**: isu/clash `data/clash.json` (10 kelompok, 300 contoh) dengan filter, klik → kamera ke pin (`viewer.ts`);
   register dokumen; RFI hanya bila ada di data (jangan dikarang).
3. ID/EN, token `app/src/styles/tokens.css`, responsif HP.
4. Uji `npm test` + `npm run build`; tangkapan `docs/img/p5-*`; pindai privasi berkas yang diubah; cek situs tayang; perbarui PROGRES.

Aturan: jangan ubah `pipa/`/`data/`; tanpa subagen bersarang; laporan ≤ 30 baris.

## Prompt lanjut (tempel di akun lain, buka sesi di folder `11 BIM Studio`)

```
/lanjut
Kerjakan P5 BIM Studio sesuai SERAH TERIMA.md (Sonnet, medium).
```
