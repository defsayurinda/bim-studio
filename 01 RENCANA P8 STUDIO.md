# Rencana P8: kualitas studio (25 Des 2026)

Permintaan Defsa: 3D tidak kotak-kotak ("tidak seperti Roblox"), ada bentuk, cahaya, suasana, animasi konstruksi lengkap; berlaku untuk
BIM Studio DAN landing page `../12 Pusat`. Landing page juga memuat semua skill, cara memakai AI, dan cara kerja MCP.

## Audit

| Temuan | Perbaikan |
|---|---|
| Fasad, pintu, pagar, mobil, pohon di IFC hanya kotak | `pipa/bentuk.py` membuat geometri detail per elemen; GlobalId tetap menempel |
| Bahan Lambert datar, tanpa bayangan dan pantulan | PBR + tekstur Poly Haven (CC0) + HDRI + bayangan + oklusi ambien |
| Kamera ortografis | Perspektif; tampak atas/depan tetap tersedia |
| Tidak ada sungai, tanah, langit, pohon asli | `app/src/studio.ts`: lingkungan bersama |
| 4D: elemen muncul tiba-tiba | Tulangan, bekisting, cor, jadi (shader per elemen, minggu dari jadwal) |
| Alat berat dari kotak | Bentuk ulang: rig, ekskavator, tower crane, truk mixer, pompa |
| Halaman Video kosong | Video direkam dari mesin yang sama, bingkai demi bingkai |

## Aturan

- Detail yang tidak ada di IFC (mullion 1,5 m, nat panel 1,2 m, daun pintu, pohon) adalah [Asumsi visual], ditulis di situs.
- Jumlah elemen, volume, biaya, dan jadwal tidak boleh berubah. `data/elemen.json` tetap.
- Mesh dipecah per (lantai, kategori, bahan); `extras.elemen` = [GlobalId, segitiga awal, jumlah]. Satu GlobalId boleh ada di beberapa mesh.
- Aset sumber: `../10 Studi Kasus Terpadu/alat/aset-render/` (tidak di-commit); hasil kecilnya masuk `data/`.
- Laptop mudah panas: tidak ada render Cycles panjang; video direkam dari browser.

## Urutan

1. `pipa/bentuk.py` + `data/model.glb` baru. 2. `studio.ts` (bahan, cahaya, langit, sungai, pohon). 3. `viewer.ts` + 4D + `alat.ts`.
4. Landing page memakai berkas yang sama lewat `../12 Pusat/skrip/ambil.py`. 5. Video. 6. Audit, PR, rilis.
