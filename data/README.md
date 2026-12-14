# data

Hasil pipa data (paket P1, `pipa/bangun.py`); jangan diedit tangan.

| Berkas | Isi |
|---|---|
| `model.glb` | Model federasi IFC 7, satu mesh per lantai × kategori; `extras.elemen` = `[GlobalId, segitiga awal, jumlah segitiga]` untuk klik elemen |
| `model.json` | Offset koordinat IFC → glTF, elevasi lantai, daftar mesh |
| `elemen.json` | 4.283 elemen: GlobalId, kelas, tipe, kategori, kelompok, lantai, dimensi (Qto), volume, mutu, tautan RAB (`divisi/kode`) |
| `rab.json`, `boq.json` | RAB 8b per divisi (I-VII + rekap PPN) dan take-off volume 8a |
| `jadwal.json`, `kurva_s.json` | 21 kegiatan, relasi, jalur kritis, tautan 4D; kurva S rencana (realisasi `null`, tidak ada di sumber) |
| `clash.json` | Kelompok clash, cek aturan, validasi IFC, 300 contoh pasangan (titik IFC dunia, m) |
| `gambar.json`, `gambar/` | 64 lembar DED + 25 halaman RKS (WebP penuh dan kecil) |

Data studi kasus berlisensi [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/deed.id).
Studi kasus akademik, bukan proyek nyata.
