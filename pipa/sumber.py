"""Lokasi berkas sumber studi kasus dan penulis JSON bersama.

Sumber hanya dibaca (tidak dihitung ulang). Folder studi kasus dapat diganti lewat variabel lingkungan
RSTB_SUMBER; bawaan: folder saudara `../10 Studi Kasus Terpadu`.
"""
import json
import os
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
SUMBER = Path(os.environ.get("RSTB_SUMBER", REPO.parent / "10 Studi Kasus Terpadu"))
DATA = REPO / "data"

IFC_FED = SUMBER / "model" / "RSTB-FED-T7.ifc"
IFC_MEP = SUMBER / "model" / "RSTB-MEP-T7.ifc"
JSON_MEP = SUMBER / "07 DED dan RKS" / "7.9 Model MEP.json"
XLSX_AHSP = SUMBER / "08 RAB" / "8a Volume dan AHSP.xlsx"
XLSX_RAB = SUMBER / "08 RAB" / "8b RAB SMKK VE.xlsx"
XML_JADWAL = SUMBER / "09 Jadwal" / "9 Jadwal.xml"
XLSX_JADWAL = SUMBER / "09 Jadwal" / "9 Jadwal dan Kurva S.xlsx"
XLSX_CLASH = SUMBER / "07 DED dan RKS" / "7.2 Koordinasi dan Clash.xlsx"
PDF = {  # kode dokumen: (berkas, disiplin)
    "ARS": (SUMBER / "07 DED dan RKS" / "7.4 Gambar Arsitektur DED.pdf", "arsitektur"),
    "STR": (SUMBER / "07 DED dan RKS" / "7.5 Gambar Struktur DED.pdf", "struktur"),
    "MEP": (SUMBER / "07 DED dan RKS" / "7.6 Gambar MEP Dasar DED.pdf", "mep"),
    "RKS": (SUMBER / "07 DED dan RKS" / "7.7 RKS.pdf", "rks"),
}

CATATAN = "Studi kasus akademik, bukan proyek nyata. Data simulasi; harga [Asumsi: Jambi 2026]."


def tulis(nama, isi):
    DATA.mkdir(exist_ok=True)
    p = DATA / nama
    p.write_text(json.dumps(isi, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    return p


def sumber_rel(p):
    """Jalur sumber relatif terhadap folder studi kasus (untuk dicatat di JSON)."""
    return Path(p).relative_to(SUMBER).as_posix()
