# BIM Studio

Portofolio BIM interaktif: studi kasus akademik rumah sakit 6 lantai dengan basement, dengan model 3D,
jadwal 4D, biaya 5D, gambar DED, dan koordinasi dalam satu aplikasi web. Dua bahasa (ID/EN).

**Situs:** https://defsayurinda.github.io/bim-studio/

> Studi kasus akademik, bukan proyek nyata.

![Beranda](docs/img/beranda-desktop.png)

| Model 3D | Tampilan HP |
|---|---|
| ![Tab Model](docs/img/model-desktop.png) | <img src="docs/img/model-hp.png" alt="Tab Model di HP" width="240"> |

## Isi

| Tab | Yang bisa dilihat |
|---|---|
| Model 3D | 4.283 elemen IFC (arsitektur, struktur, alat) dan 13.890 unsur MEP dalam 13 sistem. Alatnya: pohon model, cari, ruang, ukur, kotak potong, jalan di dalam gedung, urai lantai, tembus pandang, warna menurut data, simpan sudut pandang, unduh CSV dan IFC |
| Jadwal 4D | 98 minggu pembangunan: galian, tiang bor, tulangan, cor, fasad, alat berat, sampai serah terima |
| Biaya 5D | RAB tertaut ke model, kurva S, dan penjelasan selisih terhadap pagu |
| Gambar | 89 lembar DED, tiap lembar bisa dibuka di model |
| Koordinasi | Isu dan bentrokan model gabungan serta MEP, kamera langsung ke titiknya, unduh BCF 2.1 |
| Dimensi BIM | Ringkasan 3D sampai 7D dari data yang ada |
| [Video](https://defsayurinda.github.io/bim-studio/#/video) | Animasi konstruksi 50 detik |

Model MEP adalah usulan desain dari studi kasus dan belum diperiksa konsultan MEP. Lingkungan di luar tapak, alat berat, dan detail kendaraan adalah [Asumsi visual]. Langit dan tekstur dari Poly Haven (CC0).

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
| `skrip/` | Perekam video konstruksi |
| `docs/` | Dokumentasi dan tangkapan layar |

Push ke `main` membangun dan menerbitkan situs lewat GitHub Actions.

## Lisensi

Kode: [MIT](LICENSE). Data studi kasus: [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/deed.id).
Fon Archivo dan Source Sans 3: SIL Open Font License.
