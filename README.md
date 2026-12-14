# BIM Studio

Portofolio BIM interaktif: studi kasus akademik rumah sakit 6 lantai dengan basement, dengan model 3D,
jadwal 4D, biaya 5D, gambar DED, dan koordinasi dalam satu aplikasi web. Dua bahasa (ID/EN).

**Situs:** https://defsayurinda.github.io/bim-studio/

> Studi kasus akademik, bukan proyek nyata.

![Beranda](docs/img/beranda-desktop.png)

| Model 3D | Tampilan HP |
|---|---|
| ![Tab Model](docs/img/model-desktop.png) | <img src="docs/img/model-hp.png" alt="Tab Model di HP" width="240"> |

## Status

Tahap P0: kerangka situs. Penampil 3D masih menampilkan bentuk contoh; data studi kasus asli masuk di P1,
modul di P2–P7, video di P8. Lihat [`00 RANCANGAN.md`](00%20RANCANGAN.md) dan [`PROGRES.md`](PROGRES.md).

## Menjalankan

Perlu Node.js 22 atau lebih baru.

```sh
cd app
npm ci
npm run dev      # http://localhost:5173/bim-studio/
npm run build    # hasil di app/dist
```

## Struktur

| Folder | Isi |
|---|---|
| `app/` | Situs (Vite, TypeScript, Three.js). Token desain di `src/styles/tokens.css`, teks di `src/i18n/` |
| `data/` | JSON hasil pipa data |
| `pipa/` | Skrip Python pipa data |
| `docs/` | Dokumentasi dan tangkapan layar |

Push ke `main` membangun dan menerbitkan situs lewat GitHub Actions.

## Lisensi

Kode: [MIT](LICENSE). Data studi kasus: [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/deed.id).
Fon Archivo dan Source Sans 3: SIL Open Font License.
