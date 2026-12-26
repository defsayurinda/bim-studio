"""Satu perintah untuk membangun ulang semua data situs dari hasil studi kasus.

    <python dengan ifcopenshell, openpyxl, pymupdf, pillow, numpy> pipa/bangun.py [--tanpa-gambar]

Cek kewajaran dijalankan SEBELUM JSON ditulis: total RAB dan durasi jadwal dibandingkan dengan ringkasan tahap
8 dan 9 (berkas md studi kasus); bila tidak cocok, berhenti tanpa menulis.
"""
import collections
import re
import sys
import time

import clash
import gambar
import jadwal
import mep
import model
import rab
from sumber import DATA, SUMBER, tulis


def cek_kewajaran(r, j):
    md8 = (SUMBER / "08 RAB" / "Ringkasan Tahap 8.md").read_text(encoding="utf-8")
    md9 = (SUMBER / "09 Jadwal" / "Ringkasan Tahap 9.md").read_text(encoding="utf-8")
    total_md = float(re.search(r"\*\*Total dibulatkan\*\*\s*\|\s*\*\*([\d,]+)\*\*", md8).group(1).replace(",", "."))
    jumlah_md = float(re.search(r"\|\s*Jumlah\s*\|\s*([\d,]+)\s*\|", md8).group(1).replace(",", "."))
    durasi_md = int(re.search(r"durasi (\d+) minggu", md9).group(1))
    hasil = [
        ("total RAB (Rp miliar)", round(r["rekap"]["total"] / 1e9, 2), total_md),
        ("jumlah I-VII (Rp miliar)", round(r["rekap"]["jumlah"] / 1e9, 2), jumlah_md),
        ("durasi (minggu)", j["durasi_minggu"], durasi_md),
    ]
    for nama, a, b in hasil:
        print(f"  cek {nama}: JSON {a} | ringkasan {b} -> {'cocok' if a == b else 'BEDA'}")
    if any(a != b for _, a, b in hasil):
        sys.exit("Cek kewajaran gagal: JSON tidak ditulis.")


def dasar_pagu(r):
    """Dasar pagu dan total setelah VE dari catatan Tahap 8 (tidak ada di lembar Ringkasan xlsx)."""
    md = (SUMBER / "08 RAB" / "Ringkasan Tahap 8.md").read_text(encoding="utf-8")
    luas, harga = re.search(r"Pagu owner Rp 168 miliar = ([\d.]+) m² × Rp (\d+) juta", md).groups()
    md_ve = (SUMBER / "08 RAB" / "8b RAB SMKK VE.md").read_text(encoding="utf-8")
    ve = re.search(r"setelah VE Rp ([\d,]+) miliar", md_ve).group(1)
    r["rekap"].update(pagu_luas_m2=float(luas.replace(".", "")), pagu_per_m2=float(harga) * 1e6, setelah_ve=float(ve.replace(",", ".")) * 1e9)
    assert r["rekap"]["pagu_luas_m2"] * r["rekap"]["pagu_per_m2"] == r["rekap"]["pagu"]


def main(argv):
    t0 = time.time()
    print("Sumber:", SUMBER)
    el, meta, daftar = model.bangun()
    print(f"model.glb: {len(el)} elemen, {(DATA / 'model.glb').stat().st_size / 1e6:.2f} MB")
    tautan = collections.Counter(k for e in el for k in e["rab"])
    r, boq = rab.bangun(tautan)
    j, ks = jadwal.bangun()
    c = clash.bangun()
    cek_kewajaran(r, j)
    dasar_pagu(r)
    model.tulis_json(el, meta, daftar)
    mep.bangun(meta)
    tulis("rab.json", r)
    tulis("boq.json", boq)
    tulis("jadwal.json", j)
    tulis("kurva_s.json", ks)
    tulis("clash.json", c)
    if "--tanpa-gambar" not in argv:
        g = gambar.bangun()
        tulis("gambar.json", g)
        print(f"gambar: {len(g['lembar'])} lembar")
    print(f"Selesai {time.time() - t0:.0f} s -> {DATA}")


if __name__ == "__main__":
    main(sys.argv[1:])
