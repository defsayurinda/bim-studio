"""DED (7.4-7.6) dan RKS (7.7) PDF -> data/gambar/*.webp + gambar.json.

Judul, skala, dan nomor lembar dibaca dari teks kop (baris sebelum nomor G?-nn). Halaman RKS diberi judul dari
baris teks pertama yang bermakna.
"""
import re

import fitz  # PyMuPDF
from PIL import Image

from sumber import CATATAN, DATA, PDF, sumber_rel

NO = re.compile(r"^G[A-Z]{1,2}-\d{2}[A-Z]?$")
ZOOM = {"ARS": 2.0, "STR": 2.0, "MEP": 2.0, "RKS": 1.6}   # A3 -> ±2380 px, A4 -> ±950 px lebar
LEBAR_KECIL = 480
MUTU = 72


def _kop(baris):
    j = next((n for n, x in enumerate(baris) if NO.match(x)), None)
    if j is None or j < 2:
        return None
    return {"no": baris[j], "judul": baris[j - 2].title() if baris[j - 2].isupper() else baris[j - 2],
            "skala": baris[j - 1]}


def _judul_rks(baris, hal, lalu):
    """Judul bab/bagian dari baris huruf besar pertama; halaman sambungan memakai judul sebelumnya."""
    isi = [x for x in baris if len(x) > 2 and not re.fullmatch(r"[ivxlc]+|\d+", x, re.I)]
    for n, x in enumerate(isi[:3]):
        if re.fullmatch(r"BAB [IVXL]+", x) and n + 1 < len(isi):
            return f"{x} {isi[n + 1].capitalize()}"
        if x.isupper():
            return x[:80].capitalize() if not x.startswith("RENCANA") else x[:80]
    return f"{lalu} (lanjutan)" if lalu else f"RKS halaman {hal}"


def bangun():
    keluar = DATA / "gambar"
    (keluar / "kecil").mkdir(parents=True, exist_ok=True)
    lembar = []
    for kode, (pdf, disiplin) in PDF.items():
        dok = fitz.open(pdf)
        lalu = None
        for i, pg in enumerate(dok):
            baris = [x.strip() for x in pg.get_text().split("\n") if x.strip()]
            if kode == "RKS":
                lalu = _judul_rks(baris, i + 1, lalu.replace(" (lanjutan)", "") if lalu else None)
                info = {"no": f"RKS-{i + 1:02d}", "judul": lalu, "skala": None}
            else:
                info = _kop(baris)
                if info is None:
                    raise ValueError(f"kop tidak terbaca: {pdf.name} hal. {i + 1}")
            nama = info["no"].lower()
            pix = pg.get_pixmap(matrix=fitz.Matrix(ZOOM[kode], ZOOM[kode]), alpha=False)
            im = Image.frombytes("RGB", (pix.width, pix.height), pix.samples)
            im.save(keluar / f"{nama}.webp", "WEBP", quality=MUTU, method=6)
            k = im.resize((LEBAR_KECIL, round(im.height * LEBAR_KECIL / im.width)), Image.LANCZOS)
            k.save(keluar / "kecil" / f"{nama}.webp", "WEBP", quality=70, method=6)
            lembar.append({**info, "dokumen": kode, "disiplin": disiplin, "sumber": sumber_rel(pdf),
                           "halaman": i + 1, "berkas": f"gambar/{nama}.webp", "kecil": f"gambar/kecil/{nama}.webp",
                           "lebar": im.width, "tinggi": im.height})
    dokumen = {k: {"sumber": sumber_rel(p), "disiplin": d, "halaman": fitz.open(p).page_count}
               for k, (p, d) in PDF.items()}
    return {"judul": "Gambar DED dan RKS (Tahap 7.4-7.7)", "catatan": CATATAN + " Tidak untuk konstruksi.",
            "dokumen": dokumen, "lembar": lembar}
