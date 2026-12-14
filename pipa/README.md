# pipa

Skrip Python (paket P1) yang mengubah hasil studi kasus RS Tepian Batanghari (IFC, xlsx, xml, PDF) menjadi
glTF, JSON, dan WebP di `data/`. Sumber hanya dibaca, tidak dihitung ulang.

```
<python> pipa/bangun.py              # semua (±1 menit); --tanpa-gambar melewati PDF -> WebP
<python> -m pytest -q pipa/tests     # uji kecocokan dengan sumber
```

`<python>`: Python 3.12 dengan pustaka di `requirements.txt` (di laptop Defsa: `..\10 Studi Kasus Terpadu\.venv\Scripts\python.exe`).
Folder studi kasus bawaan `..\10 Studi Kasus Terpadu`; ganti lewat variabel `RSTB_SUMBER`.

| Skrip | Sumber | Keluaran |
|---|---|---|
| `model.py` | `model/RSTB-FED-T7.ifc` | `model.glb` (mesh per lantai × kategori), `elemen.json`, `model.json` |
| `rab.py` | `08 RAB/8b RAB SMKK VE.xlsx`, `8a Volume dan AHSP.xlsx` | `rab.json`, `boq.json` |
| `jadwal.py` | `09 Jadwal/9 Jadwal.xml`, `9 Jadwal dan Kurva S.xlsx` | `jadwal.json`, `kurva_s.json` |
| `clash.py` | `07 DED dan RKS/7.2 Koordinasi dan Clash.xlsx` | `clash.json` |
| `gambar.py` | `07 DED dan RKS/7.4-7.7 *.pdf` | `gambar/*.webp`, `gambar/kecil/*.webp`, `gambar.json` |

`bangun.py` membandingkan total RAB dan durasi dengan `Ringkasan Tahap 8.md` / `Ringkasan Tahap 9.md` sebelum menulis
JSON (berhenti bila beda). Kelompok elemen dan kode RAB meniru aturan Tahap 8a (`skrip/tahap8_volume.py`).
