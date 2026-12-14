"""RAB 8b dan volume 8a (xlsx) -> rab.json dan boq.json.

Nilai dibaca dari nilai tersimpan Excel (data_only), bukan dihitung ulang. Kolom lembar RAB 8b:
C kode, D uraian, E satuan, F volume, G harga satuan, H jumlah, I sumber.
"""
import re

import openpyxl

from sumber import CATATAN, XLSX_AHSP, XLSX_RAB, sumber_rel

ROMAWI = re.compile(r"^(I|II|III|IV|V|VI|VII)\.\s+(.+)$")


def _wb(p):
    return openpyxl.load_workbook(p, data_only=True)


def baca_rab():
    wb = _wb(XLSX_RAB)
    divisi, d = [], None
    for r in wb["RAB"].iter_rows(values_only=True):
        c, ur, sat, vol, hs, jml, sbr = (list(r) + [None] * 9)[2:9]
        if isinstance(c, str) and ROMAWI.match(c.strip()):
            no, judul = ROMAWI.match(c.strip()).groups()
            d = {"kode": no, "uraian": judul.strip().capitalize(), "item": [], "subtotal_xlsx": None}
            divisi.append(d)
        elif d and isinstance(ur, str) and ur.startswith("Subtotal"):
            d["subtotal_xlsx"] = jml
        elif d and c and c != "Kode" and isinstance(jml, (int, float)):
            d["item"].append({"kode": c, "uraian": ur, "satuan": sat, "volume": vol, "harga_satuan": hs,
                              "jumlah": jml, "sumber": sbr})

    # divisi VII SMKK dari lembar SMKK (kolom sama: C komponen, D rincian, ... H jumlah)
    s = {"kode": "VII", "uraian": "Biaya penerapan SMKK", "item": [], "subtotal_xlsx": None}
    urut = {}
    for r in wb["SMKK"].iter_rows(values_only=True):
        c, ur, sat, vol, hs, jml = (list(r) + [None] * 8)[2:8]
        if isinstance(c, int) and isinstance(jml, (int, float)):
            urut[c] = urut.get(c, 0) + 1
            s["item"].append({"kode": f"SMKK-{c}.{urut[c]}", "uraian": ur, "satuan": sat, "volume": vol,
                              "harga_satuan": hs, "jumlah": jml, "sumber": "8b SMKK"})
        elif isinstance(ur, str) and ur.startswith("Jumlah biaya"):
            s["subtotal_xlsx"] = jml
    divisi.append(s)

    rekap = {}
    kunci = {"Jumlah I-VII": "jumlah", "PPN 11 %": "ppn", "Total termasuk PPN": "total",
             "Total dibulatkan": "total_dibulatkan", "Biaya per m²": "per_m2", "Pagu owner": "pagu",
             "Selisih terhadap pagu": "selisih_pagu"}
    rek_div = {}
    for r in wb["Ringkasan"].iter_rows(values_only=True):
        c, ur, jml = (list(r) + [None] * 6)[2:5]
        if isinstance(c, str) and c in ("I", "II", "III", "IV", "V", "VI", "VII"):
            rek_div[c] = jml
        for awal, k in kunci.items():
            if isinstance(ur, str) and ur.startswith(awal):
                rekap[k] = jml
        if isinstance(ur, str) and ur.startswith("Biaya per m²"):
            rekap["luas_kotor_m2"] = float(re.search(r"([\d.]+) m²", ur).group(1).replace(".", ""))
    for d in divisi:
        d["jumlah"] = rek_div[d["kode"]]
    return divisi, rekap


def baca_boq():
    """Take-off model dari 8a: kelompok struktur (IFC STR 7.3) dan item arsitektur (IFC ARS 7.1)."""
    wb = _wb(XLSX_AHSP)
    struktur = []
    kol = ["kelompok", "jumlah_unsur", "beton_qto_m3", "beton_bersih_m3", "fc35_m3", "fc30_m3",
           "bekisting_vertikal_m2", "bekisting_horizontal_m2", "besi_kg"]
    for r in wb["Volume Struktur"].iter_rows(min_row=4, values_only=True):
        v = list(r)[2:11]
        if isinstance(v[0], str) and isinstance(v[1], (int, float)) and v[0] != "Jumlah":
            struktur.append(dict(zip(kol, v)))
    arsitektur = []
    for r in wb["Volume Arsitektur"].iter_rows(min_row=3, values_only=True):
        c, ur, sat, n, vol = list(r)[2:7]
        if c and c != "Kode" and isinstance(vol, (int, float)):
            arsitektur.append({"kode": c, "uraian": ur, "satuan": sat, "jumlah_unsur": n, "volume": vol})
    return struktur, arsitektur


def bangun(tautan=None):
    """tautan: {kunci_rab: jumlah_elemen} dari model (kunci 'II/A2')."""
    divisi, rekap = baca_rab()
    tautan = tautan or {}
    for d in divisi:
        for it in d["item"]:
            it["unsur_model"] = tautan.get(f"{d['kode']}/{it['kode']}", 0)
    struktur, arsitektur = baca_boq()
    rab = {
        "judul": "RAB RS Tepian Batanghari (Tahap 8b)",
        "catatan": CATATAN,
        "status": "disetujui Defsa 23 Nov 2026 (studi kasus)",
        "sumber": sumber_rel(XLSX_RAB),
        "satuan_uang": "Rp",
        "divisi": divisi,
        "rekap": rekap,
    }
    boq = {
        "judul": "Take-off volume dari model IFC (Tahap 8a)",
        "catatan": CATATAN,
        "sumber": sumber_rel(XLSX_AHSP),
        "struktur": struktur,
        "arsitektur": arsitektur,
    }
    return rab, boq
