"""IFC MEP 7.9 -> mep.glb (mesh per lantai x sistem) + mep.json (unsur ringkas, sistem, clash) dan ruang.json (IfcSpace federasi).

Bentuk dibaca langsung dari profil IFC (kotak atau lingkaran yang diekstrusi); pipa digambar bersisi 8.
mep.glb dimuat terpisah oleh situs hanya saat diperlukan. Koordinat sama dengan model.glb (offset model.json).
"""
import collections
import json
import subprocess

import ifcopenshell
import ifcopenshell.util.element as ue
import ifcopenshell.util.placement as up
import numpy as np

import model
from sumber import CATATAN, DATA, IFC_FED, IFC_MEP, JSON_MEP, sumber_rel, tulis

WARNA = {"SA": "#3f8fd9", "EA": "#8c99a8", "CHWS": "#1b4fc4", "CHWR": "#5fb0ea", "REF": "#c0803f", "AB": "#17a398", "AK": "#7a5533",
         "SPR": "#d3261f", "LIS": "#f29a1c", "PNR": "#f7ecc0", "GM": "#2aa052", "DA": "#e9e4f5", "HE": "#a9b4bd"}
EN = {"SA": "Supply air", "EA": "Exhaust air", "CHWS": "Chilled water supply", "CHWR": "Chilled water return", "REF": "VRF refrigerant", "AB": "Domestic water",
      "AK": "Waste water", "SPR": "Sprinkler and hydrant", "LIS": "Power", "PNR": "Lighting", "GM": "Medical oxygen", "DA": "Fire detection", "HE": "MRI quench pipe"}
_S = np.array([[(-1 if i in (0, 3) else 1), (-1 if i < 2 else 1)] for i in range(4)], float) / 2


def _kotak(w, h, t):
    """24 titik (normal datar), 12 segitiga."""
    P, N, F = [], [], []
    c = np.array([[-w / 2, -h / 2, 0], [w / 2, h / 2, t]])
    for s in range(3):
        a, b = (s + 1) % 3, (s + 2) % 3
        for k in (0, 1):
            q = np.zeros((4, 3))
            q[:, s] = c[k, s]
            q[:, a] = c[[0, 1, 1, 0], a]
            q[:, b] = c[[0, 0, 1, 1], b]
            n = np.zeros(3)
            n[s] = 2 * k - 1
            i = len(P) * 4
            F += [[i, i + 1, i + 2], [i, i + 2, i + 3]] if k else [[i, i + 2, i + 1], [i, i + 3, i + 2]]
            P.append(q)
            N.append(np.tile(n, (4, 1)))
    return np.concatenate(P), np.concatenate(N), np.array(F)


def _tabung(r, t, sisi=8, tutup=True):
    u = np.arange(sisi) * 2 * np.pi / sisi
    c = np.column_stack([np.cos(u), np.sin(u)])
    P = [np.column_stack([c * r, np.zeros(sisi)]), np.column_stack([c * r, np.full(sisi, t)])]
    N = [np.column_stack([c, np.zeros(sisi)])] * 2
    F = [f for i in range(sisi) for j in [(i + 1) % sisi] for f in ([i, j, sisi + j], [i, sisi + j, sisi + i])]
    if tutup:
        for k, z in ((0, 0.), (1, t)):
            a = sum(len(p) for p in P)
            P.append(np.column_stack([c * r, np.full(sisi, z)]))
            N.append(np.tile([0, 0, 2. * k - 1], (sisi, 1)))
            F += [[a, a + i, a + i + 1] if k else [a, a + i + 1, a + i] for i in range(1, sisi - 1)]
    return np.concatenate(P), np.concatenate(N), np.array(F)


def _padat(s, tutup):
    pr, t = s.SweptArea, s.Depth / 1000
    p, n, f = _kotak(pr.XDim / 1000, pr.YDim / 1000, t) if pr.is_a("IfcRectangleProfileDef") else _tabung(pr.Radius / 1000, t, 8 if pr.Radius < 80 else 12, tutup)
    m = up.get_axis2placement(s.Position)
    return p @ m[:3, :3].T + m[:3, 3] / 1000, n @ m[:3, :3].T, f


def ruang(f):
    hasil = []
    geo = model.geometri_ruang(f)
    for e in f.by_type("IfcSpace"):
        if e.GlobalId not in geo:
            continue
        v, _ = geo[e.GlobalId]
        q = {k: x for s in ue.get_psets(e, qtos_only=True).values() for k, x in s.items()}
        c = ue.get_container(e) or ue.get_aggregate(e)
        luas = q.get("NetFloorArea", q.get("GrossFloorArea"))
        hasil.append({"id": e.GlobalId, "no": e.Name, "nama": e.LongName or e.Description or "", "tipe": e.ObjectType or "", "level": model.LEVEL.get(c.Name if c else "", 0),
                      "luas_m2": round(luas, 2) if luas else None, "kotak_m": [round(float(x), 2) for x in (*v.min(0), *v.max(0))]})
    return hasil


def bangun(meta):
    ox, oy, oz = meta["koordinat"]["offset_ifc_m"]
    f = ifcopenshell.open(str(IFC_MEP))
    sumber = json.loads(JSON_MEP.read_text(encoding="utf-8"))
    kode = list(sumber["sistem"])
    sis_of = {e.id(): r.RelatingGroup.LongName for r in f.by_type("IfcRelAssignsToGroup") for e in r.RelatedObjects}
    grup, tipe, kelas, unsur = {}, {}, {}, []
    for e in f.by_type("IfcDistributionElement"):
        s, lt = sis_of[e.id()], ue.get_container(e).Name
        o = up.get_local_placement(e.ObjectPlacement)[:3, 3] / 1000
        g = grup.setdefault((lt, s), {"pos": [], "nor": [], "idx": [], "elemen": [], "nv": 0, "nf": 0})
        awal, lo, hi = g["nf"], np.full(3, np.inf), np.full(3, -np.inf)
        for b in e.Representation.Representations[0].Items:
            p, n, idx = _padat(b, not e.is_a("IfcFlowSegment"))
            p = p + o
            lo, hi = np.minimum(lo, p.min(0)), np.maximum(hi, p.max(0))
            g["pos"].append(np.column_stack([p[:, 0] - ox, p[:, 2] - oz, -(p[:, 1] - oy)]))
            g["nor"].append(np.column_stack([n[:, 0], n[:, 2], -n[:, 1]]))
            g["idx"].append(idx + g["nv"])
            g["nv"] += len(p)
            g["nf"] += len(idx)
        g["elemen"].append([e.GlobalId, awal, g["nf"] - awal])
        ps = ue.get_psets(e)
        d = {k: (round(v, 3) if isinstance(v, float) else v) for k, v in ps.get("Pset_RSTB_MEP", {}).items() if k != "id"}
        pjg = next((q["Length"] for k, q in ps.items() if k.startswith("Qto_") and "Length" in q), None)
        if pjg:
            d["Panjang_m"] = round(pjg / 1000, 2)
        unsur.append([e.GlobalId, e.Name, tipe.setdefault(e.ObjectType, len(tipe)), kelas.setdefault(e.is_a(), len(kelas)), kode.index(s), model.LEVEL[lt], d])
    daftar = [{"nama": f"{lt}_mep_{s}", "lantai": lt, "kategori": "mep", "bahan": s, "pos": np.concatenate(g["pos"]), "nor": np.concatenate(g["nor"]), "idx": np.concatenate(g["idx"]), "elemen": g["elemen"]}
              for (lt, s), g in sorted(grup.items(), key=lambda x: (model.LANTAI.index(x[0][0]), kode.index(x[0][1])))]
    model.tulis_glb(DATA / "mep.glb", daftar, {"judul": "Model MEP 7.9"}, bahan={k: (c, .5, .15) for k, c in WARNA.items()})
    subprocess.run(["node", str(DATA.parent / "app/padat.mjs"), str(DATA / "mep.glb")], check=True)
    hit = collections.Counter(u[4] for u in unsur)
    isi = {"judul": "Model MEP 7.9 (IFC4, 13 sistem)", "catatan": CATATAN, "status": sumber["status"], "sumber": [sumber_rel(IFC_MEP), sumber_rel(JSON_MEP)], "jumlah": len(unsur),
           "sistem": [{"kode": k, "nama": sumber["sistem"][k]["nama"], "en": EN[k], "warna": WARNA[k], "rab": sumber["sistem"][k]["rab"], "unsur": hit[i], "panjang_m": sumber["sistem"][k]["panjang_m"]} for i, k in enumerate(kode)],
           "ringkas": {k: sumber[k] for k in ("beban_dingin_kW", "kapasitas_chiller_kW", "kecepatan_maks_m_s", "sisa_plafon_mm", "tembus_dinding", "tembus_pelat_luar_shaft", "tembus_pondasi", "clash_mep_mep")},
           "clash": [{"kode": k["kode"], "sistem": k["sistem"], "uraian": k["uraian"], "pasangan": [[c["a"], c["b"], c["nama_a"], c["nama_b"], round(c["tumpang_m"] * 1000), c["titik"], c["lantai"]] for c in k["contoh"]]} for k in sumber["kelompok"]],
           "clash_str": [[c["a"], c["b_id"], c["nama_a"], c["b_tipe"], round(c["tumpang_m"] * 1000), c["titik"], c["lantai"]] for c in sumber["clash_mep_str"]],
           "tipe": list(tipe), "kelas": list(kelas), "kolom": ["id", "nama", "tipe", "kelas", "sistem", "level", "data"], "unsur": unsur}
    assert len(unsur) == sumber["jumlah_unsur"] == sum(hit.values())
    tulis("mep.json", isi)
    r = ruang(ifcopenshell.open(str(IFC_FED)))
    tulis("ruang.json", {"judul": "Daftar ruang (IfcSpace)", "catatan": CATATAN, "sumber": sumber_rel(IFC_FED), "ruang": r})
    print(f"mep.glb: {len(unsur)} unsur, {sum(g['nf'] for g in grup.values())} segitiga; ruang.json: {len(r)} ruang")


if __name__ == "__main__":
    bangun(json.loads((DATA / "model.json").read_text(encoding="utf-8")))
