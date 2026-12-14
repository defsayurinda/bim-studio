"""IFC federasi 7 -> model.glb (mesh gabungan per lantai x kategori) + elemen.json.

- Geometri: ifcopenshell.geom (koordinat dunia, meter). glTF: Y ke atas, x_gltf = x - ox, y_gltf = z - oz,
  z_gltf = -(y - oy); offset (ox, oy, oz) di model.json 'koordinat'.
- Satu mesh per (lantai, kategori); extras.elemen = [[GlobalId, segitiga_awal, jumlah_segitiga], ...] supaya
  klik (P2) dapat memetakan faceIndex ke elemen.
- Kelompok dan kode RAB meniru aturan Tahap 8a (`skrip/tahap8_volume.py`: kelompok_str, ARS_PETA) tanpa
  menghitung ulang volume; volume/dimensi elemen dari Qto IFC.
"""
import json
import multiprocessing
import re
import struct

import ifcopenshell
import ifcopenshell.geom
import ifcopenshell.util.element as ue
import numpy as np

from sumber import CATATAN, DATA, IFC_FED, sumber_rel

LANTAI = ["B1", "LT1", "LT2", "LT3", "LT4", "LT5", "LT6", "ATAP"]
LEVEL = {n: (i if i else -1) for i, n in enumerate(LANTAI)}  # B1 -> -1, LT1 -> 1, ..., ATAP -> 7

KATEGORI = {  # urutan = urutan tampil; warna sRGB (#rrggbb) sekadar bawaan, UI boleh menimpa
    "pondasi": "#8f8a7a", "struktur": "#d9d6cc", "arsitektur": "#f1efe8", "fasad": "#7fa7b5",
    "tapak": "#9fb58a", "mep": "#d98b3a", "konteks": "#b8b8b8",
}

# --- kelompok struktur, sama dengan tahap8_volume.kelompok_str --------------------------------------------
def kelompok_str(kelas, tipe):
    if kelas == "IfcPile":
        return "Tiang bor Ø800"
    if kelas == "IfcFooting":
        return "Pile cap"
    if kelas == "IfcBeam":
        return "Sloof dan balok pondasi" if tipe[:2] in ("SL", "BP") else "Balok"
    if kelas == "IfcColumn":
        return "Kolom baja HEB 200" if tipe.startswith("HEB") else "Kolom"
    if kelas == "IfcSlab":
        if tipe.startswith("PL-250"):
            return "Pelat lantai 1"
        return {"PIT": "Pit lift", "TG-": "Tangga"}.get(tipe[:3], "Pelat lantai")
    if kelas == "IfcWall":
        return "Dinding geser inti" if tipe.startswith("DG") else "Pit lift"
    return None


# --- kode arsitektur, sama dengan tahap8_volume.ARS_PETA (kode, kelompok tampilan) -------------------------
ARS_PETA = {
    "DP-Bata150": ("A7a", "Dinding bata ringan"), "DP-Bata100": ("A7b", "Dinding bata ringan"),
    "FS-Kaca": ("A9", "Fasad kaca"), "FS-Panel": ("A10", "Fasad panel komposit"),
    "DL-LapisInti50": ("R-DL", "Lapis dinding inti"), "PL-Gypsum": ("R-PF", "Plafon gipsum"),
    "LT-PARKIR": ("R-LE", "Lantai epoksi"), "LT-SERVIS": ("R-LE", "Lantai epoksi"), "LT-UTIL": ("R-LE", "Lantai epoksi"),
    "LT-RAWAT": ("R-LV", "Lantai vinil"), "LT-INTENSIF": ("R-LV", "Lantai vinil"), "LT-OK": ("R-LV", "Lantai vinil"),
    "LT-KLINIK": ("R-LV", "Lantai vinil"), "LT-": ("R-LG", "Lantai granit/HT"),
    "Single Door": ("R-P1", "Pintu"), "Double Door": ("R-P2", "Pintu"), "PL-1400": ("R-P3", "Pintu lift"),
    "Railing": ("R-RL", "Railing"), "TP-Aspal": ("R-AS", "Perkerasan"), "TP-Paving": ("R-PV", "Perkerasan"),
    "TP-Beton": ("R-PB", "Perkerasan"), "TP-Rumput": ("R-RT", "Lansekap"), "TP-TamanAtap": ("R-TA", "Taman atap"),
    "TP-Kanopi": ("R-KN", "Kanopi"), "TP-DekHelipad": ("R-HP", "Dek helipad"), "TP-Overstek": ("R-OV", "Overstek"),
    "PG-Pagar150": ("R-PG", "Pagar"), "PG-Tiang400": ("R-PG", "Pagar"), "PG-Papan": ("R-NM", "Papan nama"),
    "BT-Bak200": ("R-BK", "Bak tanaman"), "TK-Panel100": ("R-TK", "Dinding panel tangki"),
}
PONDASI = {"Tiang bor Ø800", "Pile cap", "Sloof dan balok pondasi", "Pit lift"}
DIV_II = PONDASI | {"Pelat lantai 1"}   # 8b: beton/besi/bekisting kelompok ini di divisi II
BEK_V = {"Kolom", "Dinding geser inti", "Pile cap", "Sloof dan balok pondasi", "Pit lift"}
BEK_H = {"Balok", "Pelat lantai", "Tangga", "Pit lift"}


def _peta(tipe):
    for k in sorted(ARS_PETA, key=len, reverse=True):
        if tipe.startswith(k):
            return ARS_PETA[k]
    return None


def klasifikasi(kelas, tipe):
    """-> (kategori, kelompok, [kunci RAB 'divisi/kode'])"""
    # unsur STR bernama pola V-07 STR (7.2): KL-750..., PL-200..., DG-350..., HEB 200; unsur ARS (DP-Bata, LT-ADM) tidak
    ks = kelompok_str(kelas, tipe) if re.match(r"^([A-Z]{2,4}-\d|HEB \d)", tipe) else None
    if kelas == "IfcDoor":
        ks = None
    if ks:
        div = "II" if ks in DIV_II else "III"
        if ks == "Tiang bor Ø800":
            return "pondasi", ks, ["II/A1", "II/A4"]
        if ks == "Kolom baja HEB 200":
            return "struktur", ks, ["III/R-BJ"]
        m = re.search(r"fc(\d+)", tipe)
        kunci = [f"{div}/{'A2' if m and m.group(1) == '35' else 'A3'}", f"{div}/A4"]
        if ks in BEK_V:
            kunci.append(f"{div}/A5")
        if ks in BEK_H:
            kunci.append(f"{div}/A6")
        if ks == "Pile cap":
            kunci += ["II/R-GL", "II/A11", "II/R-LK", "II/R-UR"]
        return ("pondasi" if ks in PONDASI else "struktur"), ks, kunci
    if tipe.startswith("RSTB "):
        return "konteks", re.sub(r" [A-Z]$", "", tipe.split(":")[0]), []   # RSTB Mobil, RSTB Huruf A -> RSTB Huruf
    if tipe.startswith(("TP-Air", "TP-Lereng")):
        return "tapak", "Lereng dan muka air", []
    if tipe.startswith(("TP-Marka", "TP-AtapTangki")):
        return "tapak", "Marka dan atap tangki", []
    if kelas in ("IfcChiller", "IfcCompressor", "IfcPump", "IfcMedicalDevice") or tipe.startswith("ALAT MEP"):
        return "mep", "Alat MEP", []
    p = _peta(tipe)
    if p:
        kode, kel = p
        div = "V" if tipe.startswith(("TP-Aspal", "TP-Paving", "TP-Beton", "TP-Rumput", "PG-", "BT-")) else "IV"
        kunci = [f"{div}/{kode}"]
        if kode in ("A7a", "A7b"):
            kunci += ["IV/A8", "IV/R-CT"]
        if kode == "R-DL":
            kunci += ["IV/R-CT"]
        kat = "fasad" if kode in ("A9", "A10") else ("tapak" if tipe.startswith(("TP-", "PG-", "BT-")) else "arsitektur")
        return kat, kel, kunci
    return "arsitektur", tipe or kelas, []


def _qto(e):
    q = {}
    for k, v in ue.get_psets(e, qtos_only=True).items():
        q.update({a: b for a, b in v.items() if a != "id"})
    return q


def info_elemen(e):
    tipe = e.ObjectType or e.Name or ""
    kat, kel, rab = klasifikasi(e.is_a(), tipe)
    q = _qto(e)
    ps = ue.get_psets(e).get("Pset_RSTB_Umum", {})
    c = ue.get_container(e)
    dim = {}
    for k in ("Length", "Width", "Height", "Depth", "Perimeter"):
        if k in q:
            dim[k.lower() + "_m"] = round(q[k] / 1000, 3)   # Qto panjang dalam mm (satuan IFC)
    for k in ("CrossSectionArea", "NetArea", "GrossArea", "NetSideArea", "NetFootprintArea"):
        if k in q:
            dim[k[0].lower() + k[1:] + "_m2"] = round(q[k], 3)
    vol = q.get("NetVolume", q.get("GrossVolume"))
    return {
        "id": e.GlobalId, "kelas": e.is_a(), "tipe": tipe, "kategori": kat, "kelompok": kel,
        "lantai_ifc": c.Name if c else None, "dimensi": dim,
        "volume_m3": round(vol, 4) if vol is not None else None,
        "mutu": ps.get("RSTB_Mutu"), "tahap_desain": ps.get("RSTB_Tahap"), "sumber_desain": ps.get("RSTB_Sumber"),
        "rab": rab,
    }


def lantai_dari_z(zmin, zmax, kelas, kelompok, elev):
    """Pelat dan balok ikut muka atasnya (lantai yang dipikul), unsur lain ikut dasarnya."""
    z = zmax if kelas in ("IfcSlab",) and kelompok not in ("Pit lift",) or kelompok == "Balok" else zmin
    nama = LANTAI[0]
    for n in LANTAI:
        if z + 0.10 >= elev[n]:
            nama = n
    return nama


def geometri(ifc):
    s = ifcopenshell.geom.settings()
    s.set("use-world-coords", True)
    s.set("weld-vertices", True)
    it = ifcopenshell.geom.iterator(s, ifc, multiprocessing.cpu_count() // 2 or 1,
                                    exclude=["IfcOpeningElement", "IfcVirtualElement", "IfcSpace",
                                             "IfcReinforcingBar"])
    hasil = {}
    if it.initialize():
        while True:
            sh = it.get()
            v = np.asarray(sh.geometry.verts, dtype=np.float64).reshape(-1, 3)
            f = np.asarray(sh.geometry.faces, dtype=np.int64).reshape(-1, 3)
            if len(f):
                hasil[sh.guid] = (v, f)
            if not it.next():
                break
    return hasil


def _pad(b, isi=b"\x00"):
    return b + isi * ((4 - len(b) % 4) % 4)


def tulis_glb(path, grup, meta):
    """grup: list dict {nama, lantai, kategori, pos(float32 Nx3), idx(uint32 Mx3), elemen}."""
    buf, views, acc, meshes, nodes = bytearray(), [], [], [], []
    mats = [{"name": k, "pbrMetallicRoughness": {"baseColorFactor": [*_lin(c), 1.0], "metallicFactor": 0.0,
                                                  "roughnessFactor": 0.9}} for k, c in KATEGORI.items()]
    mat_i = {k: i for i, k in enumerate(KATEGORI)}
    for g in grup:
        pos, idx = g["pos"], g["idx"]
        it = np.uint16 if len(pos) < 65536 else np.uint32
        ib = idx.astype(it).tobytes()
        views.append({"buffer": 0, "byteOffset": len(buf), "byteLength": len(ib), "target": 34963})
        buf += _pad(ib)
        acc.append({"bufferView": len(views) - 1, "componentType": 5123 if it is np.uint16 else 5125,
                    "count": int(idx.size), "type": "SCALAR"})
        ia = len(acc) - 1
        pb = pos.astype(np.float32).tobytes()
        views.append({"buffer": 0, "byteOffset": len(buf), "byteLength": len(pb), "target": 34962})
        buf += _pad(pb)
        acc.append({"bufferView": len(views) - 1, "componentType": 5126, "count": int(len(pos)), "type": "VEC3",
                    "min": pos.min(0).tolist(), "max": pos.max(0).tolist()})
        meshes.append({"name": g["nama"], "primitives": [{"attributes": {"POSITION": len(acc) - 1}, "indices": ia,
                                                          "material": mat_i[g["kategori"]]}]})
        nodes.append({"name": g["nama"], "mesh": len(meshes) - 1,
                      "extras": {"lantai": g["lantai"], "level": LEVEL[g["lantai"]], "kategori": g["kategori"],
                                 "elemen": g["elemen"]}})
    gltf = {"asset": {"version": "2.0", "generator": "BIM Studio pipa/model.py (ifcopenshell)"},
            "scene": 0, "scenes": [{"nodes": list(range(len(nodes))), "extras": meta}],
            "nodes": nodes, "meshes": meshes, "materials": mats, "accessors": acc, "bufferViews": views,
            "buffers": [{"byteLength": len(buf)}]}
    js = _pad(json.dumps(gltf, ensure_ascii=False, separators=(",", ":")).encode("utf-8"), b" ")
    total = 12 + 8 + len(js) + 8 + len(buf)
    with open(path, "wb") as fh:
        fh.write(struct.pack("<III", 0x46546C67, 2, total))
        fh.write(struct.pack("<II", len(js), 0x4E4F534A) + js)
        fh.write(struct.pack("<II", len(buf), 0x004E4942) + bytes(buf))
    return path


def _lin(h):  # sRGB hex -> linear (glTF baseColorFactor)
    c = np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)])
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4).round(4).tolist()


def bangun():
    ifc = ifcopenshell.open(str(IFC_FED))
    elev = {s.Name: s.Elevation / 1000 for s in ifc.by_type("IfcBuildingStorey")}
    geo = geometri(ifc)
    semua = [x for x in geo.values()]
    v_all = np.concatenate([v for v, _ in semua])
    lo, hi = v_all.min(0), v_all.max(0)
    ox, oy = float(round((lo[0] + hi[0]) / 2, 3)), float(round((lo[1] + hi[1]) / 2, 3))
    oz = elev["LT1"]   # muka lantai LT1 = y 0 di glTF

    elemen, grup = [], {}
    for e in ifc.by_type("IfcElement"):
        if e.is_a() in ("IfcOpeningElement", "IfcVirtualElement") or e.GlobalId not in geo:
            continue
        d = info_elemen(e)
        v, f = geo[e.GlobalId]
        d["lantai"] = lantai_dari_z(v[:, 2].min(), v[:, 2].max(), d["kelas"], d["kelompok"], elev)
        d["level"] = LEVEL[d["lantai"]]
        lo_e, hi_e = v.min(0), v.max(0)
        d["kotak_m"] = [round(float(x), 3) for x in (*lo_e, *hi_e)]   # IFC dunia: xmin,ymin,zmin,xmax,ymax,zmax
        kunci = (d["lantai"], d["kategori"])
        g = grup.setdefault(kunci, {"pos": [], "idx": [], "elemen": [], "nv": 0, "nf": 0})
        p = np.column_stack([v[:, 0] - ox, v[:, 2] - oz, -(v[:, 1] - oy)])
        g["pos"].append(p)
        g["idx"].append(f + g["nv"])
        g["elemen"].append([d["id"], g["nf"], len(f)])
        g["nv"] += len(v)
        g["nf"] += len(f)
        d["mesh"] = f"{d['lantai']}_{d['kategori']}"
        elemen.append(d)

    daftar = []
    for (lt, kat), g in sorted(grup.items(), key=lambda x: (LANTAI.index(x[0][0]), list(KATEGORI).index(x[0][1]))):
        daftar.append({"nama": f"{lt}_{kat}", "lantai": lt, "kategori": kat, "pos": np.concatenate(g["pos"]),
                       "idx": np.concatenate(g["idx"]), "elemen": g["elemen"]})
    meta = {
        "judul": "RS Tepian Batanghari, model federasi 7 (ARS 7.1 + STR 7.3 + MEP 7.2)",
        "catatan": CATATAN, "sumber": sumber_rel(IFC_FED),
        "koordinat": {"offset_ifc_m": [ox, oy, oz],
                      "rumus": "gltf = (x - ox, z - oz, -(y - oy)); x, y, z = IFC dunia (m)"},
        "lantai": {n: {"level": LEVEL[n], "elevasi_m": elev[n], "y_gltf": round(elev[n] - oz, 3)} for n in LANTAI},
        "kategori": KATEGORI,
    }
    tulis_glb(DATA / "model.glb", daftar, meta)
    return elemen, meta, daftar


def tulis_json(elemen, meta, daftar):
    from sumber import tulis
    ringkas = {"mesh": [{"nama": d["nama"], "lantai": d["lantai"], "kategori": d["kategori"],
                         "elemen": len(d["elemen"]), "segitiga": int(len(d["idx"]))} for d in daftar]}
    tulis("model.json", {**meta, **ringkas})
    tulis("elemen.json", {"judul": "Elemen model federasi", "catatan": CATATAN, "sumber": meta["sumber"],
                          "jumlah": len(elemen), "elemen": elemen})
