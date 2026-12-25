"""Koordinasi dan clash 7.2 (xlsx) -> clash.json.

Titik clash dalam koordinat IFC dunia (m; x, y datar, z elevasi), sama dengan `koordinat` di model.json.
"""
import re

import openpyxl

from sumber import CATATAN, XLSX_CLASH, sumber_rel

KUNCI = {
    "Kode": "kode", "Uraian": "uraian", "Kritis": "kritis", "Awal": "awal", "Akhir": "akhir",
    "Pen. maks (m)": "penetrasi_maks_m", "Status": "status", "Tindakan": "tindakan", "Pemilik": "pemilik",
    "Contoh": "contoh", "Cek": "cek", "Nilai": "nilai", "Batas": "batas", "Keterangan": "keterangan",
    "Butir": "butir", "Hasil": "hasil", "Set": "set", "Unsur A": "unsur_a", "Unsur B": "unsur_b",
    "Pen. (m)": "penetrasi_m", "Luas (m²)": "luas_m2", "Titik x; y; z (m)": "titik", "No": "no",
}
ANGKA = r"(-?\d+(?:[.,]\d+)?)"
TITIK = re.compile(rf"{ANGKA};\s*{ANGKA};\s*{ANGKA}")


def _f(s):
    return float(s.replace(",", "."))


def titik(teks):
    return [[_f(a), _f(b), _f(c)] for a, b, c in TITIK.findall(teks or "")]


def tabel(ws):
    kepala, baris = None, []
    for r in ws.iter_rows(values_only=True):
        v = list(r)[2:]
        if kepala is None:
            if v and v[0] in ("Kode", "No"):
                kepala = [KUNCI.get(k, k) for k in v if k is not None]
            continue
        if v[0] is None:
            continue
        baris.append({k: x for k, x in zip(kepala, v)})
    return baris


def bangun():
    wb = openpyxl.load_workbook(XLSX_CLASH, data_only=True)
    kelompok = tabel(wb["Daftar Clash"])
    for k in kelompok:
        for n, v in k.items():
            if isinstance(v, str):   # keterangan internal tidak ikut ke situs
                k[n] = v.replace("AI struktur", "Struktur").replace("AI arsitektur", "Arsitektur").replace("disetujui atas delegasi Defsa", "keputusan")
        k["kritis"] = k["kritis"] == "ya"
        k["titik_contoh"] = titik(k["contoh"])
    contoh = tabel(wb["Contoh Clash"])
    for c in contoh:
        c["titik"] = titik(c["titik"])[0]
    aturan = tabel(wb["Cek Aturan"])
    for a in aturan:
        a["kritis"] = a["kritis"] == "ya"
    return {
        "judul": "Koordinasi dan clash model federasi (Tahap 7.2)",
        "catatan": CATATAN,
        "status": "draf, keputusan koordinasi 22 Nov 2026 (studi kasus)",
        "sumber": sumber_rel(XLSX_CLASH),
        "koordinat": "IFC dunia, meter (x, y datar; z elevasi); lihat model.json 'koordinat'",
        "ringkasan": tabel(wb["Ringkasan"]),
        "kelompok": kelompok,
        "cek_aturan": aturan,
        "validasi_ifc": tabel(wb["Validasi IFC"]),
        "contoh": contoh,
    }
