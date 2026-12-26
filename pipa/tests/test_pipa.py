"""Uji data hasil pipa terhadap berkas sumber studi kasus.

Jalankan setelah `pipa/bangun.py`: <python> -m pytest -q pipa/tests
"""
import json
import re
import struct
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from sumber import DATA, PDF, SUMBER, XLSX_RAB, XML_JADWAL  # noqa: E402

pytestmark = pytest.mark.skipif(not SUMBER.exists(), reason="folder studi kasus tidak ada")


def baca(nama):
    return json.loads((DATA / nama).read_text(encoding="utf-8"))


def test_rab_sama_dengan_xlsx():
    import openpyxl
    r = baca("rab.json")
    ws = openpyxl.load_workbook(XLSX_RAB, data_only=True)["Ringkasan"]
    total_xlsx = next(row[4] for row in ws.iter_rows(values_only=True)
                      if isinstance(row[3], str) and row[3].startswith("Total termasuk PPN"))
    assert round(r["rekap"]["total"]) - round(total_xlsx) == 0
    for d in r["divisi"]:
        assert round(sum(i["jumlah"] for i in d["item"])) - round(d["subtotal_xlsx"]) == 0, d["kode"]
        assert round(d["jumlah"]) == round(d["subtotal_xlsx"]), d["kode"]
    assert round(sum(d["jumlah"] for d in r["divisi"])) == round(r["rekap"]["jumlah"])
    assert round(r["rekap"]["jumlah"] + r["rekap"]["ppn"]) == round(r["rekap"]["total"])


def test_jumlah_tugas_sama_dengan_xml():
    n_xml = len(re.findall(r"<Task>", XML_JADWAL.read_text(encoding="utf-8")))
    j = baca("jadwal.json")
    assert len(j["tugas"]) == n_xml == 21
    uid = {t["uid"] for t in j["tugas"]}
    assert all(p["uid"] in uid for t in j["tugas"] for p in t["pendahulu"])


def test_kurva_s_rencana_saja():
    k = baca("kurva_s.json")["minggu"]
    assert len(k) == baca("jadwal.json")["durasi_minggu"]
    assert abs(k[-1]["kumulatif"] - 1) < 1e-9
    assert all(m["realisasi"] is None for m in k)   # realisasi tidak ada di sumber


def test_lembar_sama_dengan_halaman_pdf():
    import fitz
    g = baca("gambar.json")
    for kode, (pdf, _) in PDF.items():
        lembar = [x for x in g["lembar"] if x["dokumen"] == kode]
        assert len(lembar) == fitz.open(pdf).page_count, kode
    for x in g["lembar"]:
        assert (DATA / x["berkas"]).is_file() and (DATA / x["kecil"]).is_file()
    assert len({x["no"] for x in g["lembar"]}) == len(g["lembar"])


def test_glb_terbuka_dan_cocok_dengan_elemen():
    p = DATA / "model.glb"
    assert p.stat().st_size < 5e6
    b = p.read_bytes()
    magic, ver, total = struct.unpack_from("<III", b, 0)
    assert (magic, ver, total) == (0x46546C67, 2, len(b))
    n_js, t_js = struct.unpack_from("<II", b, 12)
    assert t_js == 0x4E4F534A
    g = json.loads(b[20:20 + n_js])
    n_bin, t_bin = struct.unpack_from("<II", b, 20 + n_js)
    assert t_bin == 0x004E4942 and n_bin == g["buffers"][0]["byteLength"]
    for v in g["bufferViews"]:
        v = v.get("extensions", {}).get("EXT_meshopt_compression", v)   # letak data yang dipadatkan
        assert v["byteOffset"] + v["byteLength"] <= n_bin
    el = baca("elemen.json")["elemen"]
    di_glb = set()   # satu elemen boleh terbagi ke beberapa mesh bahan (kaca + kusen), tetapi hanya sekali per mesh
    for n in g["nodes"]:
        ids = [e[0] for e in n["extras"]["elemen"]]
        assert len(ids) == len(set(ids)), n["name"]
        di_glb |= set(ids)
    pohon = {e["id"] for e in el if e["mesh"] == "pohon"}   # digambar dari letaknya di model.json
    assert len(pohon) == len(baca("model.json")["pohon"]) and not pohon & di_glb
    assert di_glb | pohon == {e["id"] for e in el}
    for n in g["nodes"]:   # rentang segitiga tiap elemen pas dengan indeks mesh
        acc = g["accessors"][g["meshes"][n["mesh"]]["primitives"][0]["indices"]]
        _, a, j = n["extras"]["elemen"][-1]
        assert (a + j) * 3 == acc["count"]


def test_elemen_struktur_sama_dengan_takeoff_8a():
    boq = {x["kelompok"]: x["jumlah_unsur"] for x in baca("boq.json")["struktur"]}
    el = baca("elemen.json")["elemen"]
    for kel, n in boq.items():
        assert sum(e["kelompok"] == kel for e in el) == n, kel
    r = baca("rab.json")
    kode = {f"{d['kode']}/{i['kode']}" for d in r["divisi"] for i in d["item"]}
    assert all(k in kode for e in el for k in e["rab"])   # setiap tautan elemen menunjuk item RAB yang ada


def test_clash():
    c = baca("clash.json")
    assert len(c["kelompok"]) == 10 and len(c["contoh"]) == 300
    assert not any(k["kritis"] and k["akhir"] for k in c["kelompok"])   # 0 clash kritis terbuka (T-111)


def test_mep_cocok_dengan_ifc():
    import ifcopenshell
    from sumber import IFC_MEP
    m = json.loads((DATA / "mep.json").read_text(encoding="utf-8"))
    f = ifcopenshell.open(str(IFC_MEP))
    assert {u[0] for u in m["unsur"]} == {e.GlobalId for e in f.by_type("IfcDistributionElement")}
    assert sum(s["unsur"] for s in m["sistem"]) == m["jumlah"]
    b = (DATA / "mep.glb").read_bytes()
    n = int.from_bytes(b[12:16], "little")
    g = json.loads(b[20:20 + n])
    assert sum(len(x["extras"]["elemen"]) for x in g["nodes"]) == m["jumlah"]
