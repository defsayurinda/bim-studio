"""Jadwal Tahap 9 (MSPDI xml + xlsx) -> jadwal.json dan kurva_s.json.

Tanggal, relasi, dan tanda kritis dari xml (ProjectLibre); biaya, bobot, dan minggu dari lembar Kegiatan xlsx.
Realisasi tidak ada di sumber: ditulis null (tidak dikarang).
"""
import re
import xml.etree.ElementTree as ET

import openpyxl

from sumber import CATATAN, XLSX_JADWAL, XML_JADWAL, sumber_rel

NS = {"p": "http://schemas.microsoft.com/project"}
TIPE = {"0": "FF", "1": "FS", "2": "SF", "3": "SS"}   # MSPDI PredecessorLink/Type

# Tautan 4D tugas -> elemen model (kelompok dari pipa/model.py, lantai sesuai penamaan IFC).
# [Asumsi: pemetaan BIM Studio dari nama kegiatan Tahap 9; "STRn: kolom/dinding inti LTn + pelat LTn+1"]
_ST = ["Kolom", "Kolom baja HEB 200", "Dinding geser inti", "Tangga"]
_PL = ["Balok", "Pelat lantai"]
_LT = ["LT1", "LT2", "LT3", "LT4", "LT5", "LT6", "ATAP"]


def _str(n):
    bawah, atas = _LT[n - 1], (_LT[n] if n < len(_LT) else None)
    t = [{"kelompok": _ST, "lantai": [bawah]}]
    if atas:
        t.append({"kelompok": _PL, "lantai": [atas]})
    return t


TAUTAN_4D = {
    "PER": [],
    "LHN": [{"kategori": ["tapak"], "kelompok": ["Lereng dan muka air"]}],
    "TB": [{"kelompok": ["Tiang bor Ø800"]}],
    "GAL": [{"kelompok": ["Pile cap", "Sloof dan balok pondasi", "Pit lift", "Pelat lantai 1"]}],
    **{f"STR{n}": _str(n) for n in range(1, 8)},
    "ARS": [{"kategori": ["arsitektur"]}],
    "FAS": [{"kategori": ["fasad"]}],
    "MEP1": [{"kategori": ["mep"], "kelompok": ["Jalur MEP"]}],   # pipa, duct, rak (mep.json); alat dan terminal ikut MEP2
    "MEP2": [{"kategori": ["mep"]}],
    "LIF": [{"kelompok": ["Pintu lift"]}],
    "TPK": [{"kategori": ["tapak"]}],
    "UJI": [], "TC": [], "MP": [], "SMKK": [],
}


def _jam(durasi):  # PT240H0M0S -> 240
    return float(re.match(r"PT(\d+(?:\.\d+)?)H", durasi).group(1))


def baca_xml():
    root = ET.parse(XML_JADWAL).getroot()
    tugas = []
    for t in root.find("p:Tasks", NS).findall("p:Task", NS):
        g = lambda k: (t.find(f"p:{k}", NS).text if t.find(f"p:{k}", NS) is not None else None)  # noqa: E731
        nama = g("Name")
        kode, _, judul = nama.partition(" ")
        pend = []
        for l in t.findall("p:PredecessorLink", NS):
            lag = l.find("p:LinkLag", NS)
            # LinkLag dalam sepersepuluh menit; 4800 = 1 hari kerja 8 jam
            pend.append({"uid": int(l.find("p:PredecessorUID", NS).text), "tipe": TIPE[l.find("p:Type", NS).text],
                         "jeda_hari": (int(lag.text) / 4800) if lag is not None else 0})
        tugas.append({"uid": int(g("UID")), "kode": kode, "nama": judul, "mulai": g("Start")[:10],
                      "selesai": g("Finish")[:10], "durasi_jam_xml": _jam(g("Duration")),
                      "kritis": g("Critical") == "1", "catatan": g("Notes"), "pendahulu": pend})
    return root.find("p:Name", NS).text, root.find("p:StartDate", NS).text[:10], tugas


def baca_xlsx():
    wb = openpyxl.load_workbook(XLSX_JADWAL, data_only=True)
    keg = {}
    for r in wb["Kegiatan"].iter_rows(values_only=True):
        no, kode, nama, pend, biaya, bobot, m0, dur, m1, kritis, sbr = (list(r) + [None] * 13)[2:13]
        if isinstance(no, int):
            keg[kode] = {"pendahulu_teks": pend, "biaya": biaya, "bobot": bobot, "mulai_minggu": m0,
                         "durasi_minggu": dur, "selesai_minggu": m1, "kritis_xlsx": kritis == "ya",
                         "sumber_durasi": sbr}
    kurva = []
    for r in wb["Kurva S"].iter_rows(values_only=True):
        mg, tgl, bobot, kum, cat = (list(r) + [None] * 7)[2:7]
        if isinstance(mg, int):
            tgl = tgl.date().isoformat() if hasattr(tgl, "date") else "-".join(reversed(tgl.split("-")))
            kurva.append({"minggu": mg, "mulai": tgl, "bobot": bobot, "kumulatif": kum,
                          "realisasi": None, "catatan": cat})
    ring = {}
    for r in wb["Ringkasan"].iter_rows(values_only=True):
        no, besaran, nilai = (list(r) + [None] * 5)[2:5]
        if isinstance(no, int):
            ring[besaran] = nilai
    return keg, kurva, ring


def bangun():
    nama, mulai, tugas = baca_xml()
    keg, kurva, ring = baca_xlsx()
    for t in tugas:
        t.update(keg[t["kode"]])
        t["tautan_4d"] = TAUTAN_4D[t["kode"]]
    durasi = max(t["selesai_minggu"] for t in tugas)
    jadwal = {
        "judul": nama, "catatan": CATATAN, "status": "disetujui Defsa 23 Nov 2026 (studi kasus)",
        "sumber": [sumber_rel(XML_JADWAL), sumber_rel(XLSX_JADWAL)],
        "satuan_waktu": "minggu (6 hari kerja, K9-1); tanggal dari xml ProjectLibre",
        "mulai": mulai, "selesai": max(t["selesai"] for t in tugas), "durasi_minggu": durasi,
        "jalur_kritis": [t["kode"] for t in tugas if t["kritis"]],
        "tautan_4d_catatan": "[Asumsi: pemetaan BIM Studio dari nama kegiatan Tahap 9]",
        "ringkasan_xlsx": ring,
        "tugas": tugas,
    }
    kurva_s = {
        "judul": "Kurva S rencana (bobot biaya RAB 8b sebelum PPN)", "catatan": CATATAN,
        "sumber": sumber_rel(XLSX_JADWAL),
        "realisasi_catatan": "Realisasi tidak ada di sumber studi kasus: null [ANGKA BELUM ADA]",
        "minggu": kurva,
    }
    return jadwal, kurva_s
