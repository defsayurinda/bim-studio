# BIM Studio (Claude Code)

Jenis: situs portofolio BIM interaktif. Mode: Delegasi.
Plugin: defsa. Aturan umum cara kerja ada di skill plugin defsa; berkas ini hanya fakta proyek.

- Repo publik `defsayurinda/bim-studio`, situs https://defsayurinda.github.io/bim-studio/ (Pages lewat CI dari `main`).
- Rancangan dan paket kerja di `00 RANCANGAN.md`, posisi di `PROGRES.md`.
- Data hanya dari studi kasus (`../10 Studi Kasus Terpadu`) lewat `pipa/`; `data/` jangan diedit tangan. Yang tidak ada
  di sumber ditulis [ANGKA BELUM ADA], tautan hasil tebakan ditulis [Asumsi].
- Kode di `app/` (Vite + Three.js + TypeScript). Satu tab satu berkas `app/src/tab-*.ts`; nilai desain hanya di
  `app/src/styles/tokens.css`; teks selalu ID dan EN.
- Perintah (dari `app/`): `npm test`, `npm run build`, `npm run dev`. Cek tampilan 375 dan 1280 px sebelum PR.
- PR squash merge bila uji lolos. Repo ini publik: tanpa NIM, kontak pribadi, nama orang lain, atau kunci jawaban.
