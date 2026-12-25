"""Aset tampilan ringan untuk web dari Poly Haven (CC0): pohon berkartu daun, langit, dan cahaya lingkungan.

Jalankan di Blender:  blender -b --python pipa/aset_studio.py -- <folder aset-render> <folder keluaran> [langit|<nama pohon>]
Pohon: batang asli disederhanakan; ratusan ribu daun diganti kartu bergambar rumpun daun yang dirender dari pohon itu.
"""
import json
import math
import sys
from pathlib import Path

import bpy
import numpy as np

SRC, OUT, APA = Path(sys.argv[sys.argv.index("--") + 1]), Path(sys.argv[sys.argv.index("--") + 2]), sys.argv[-1]
rng = np.random.default_rng(7)
POHON = {"island_tree_02": ("a", 760, 1.5), "tree_small_02": ("b", 760, 1.35)}


def kosong():
    # bukan read_factory_settings: itu membuat Blender menghapus pustaka Python milik ekstensi Bonsai
    bpy.ops.wm.read_homefile(use_empty=True)
    bpy.context.scene.world = bpy.data.worlds.new("w")


def titik(ob):
    me = ob.data
    v = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get("co", v)
    m = np.array(ob.matrix_world)
    return v.reshape(-1, 3) @ m[:3, :3].T + m[:3, 3]


def polos(ob):
    """Bahan menjadi emisi warna daun (tanpa cahaya) supaya kartu berisi albedo saja."""
    for s in ob.material_slots:
        nt = s.material.node_tree
        img = next(n for n in nt.nodes if n.type == "TEX_IMAGE" and "diff" in n.image.name)
        em = nt.nodes.new("ShaderNodeEmission")
        nt.links.new(img.outputs[0], em.inputs[0])
        nt.links.new(em.outputs[0], next(n for n in nt.nodes if n.type == "OUTPUT_MATERIAL").inputs[0])


def pohon(nama, kode, n_kartu, besar):
    kosong()
    bpy.ops.import_scene.gltf(filepath=str(next((SRC / "model").rglob(f"{nama}_1k.gltf"))))
    bagian = {}
    for ob in [o for o in bpy.data.objects if o.type == "MESH"]:
        bpy.ops.object.select_all(action="DESELECT")
        bpy.context.view_layer.objects.active = ob
        ob.select_set(True)
        if len(ob.material_slots) > 1:
            bpy.ops.object.mode_set(mode="EDIT")
            bpy.ops.mesh.separate(type="MATERIAL")
            bpy.ops.object.mode_set(mode="OBJECT")
    for ob in [o for o in bpy.data.objects if o.type == "MESH"]:
        n = ob.material_slots[0].material.name
        bagian.setdefault("daun" if "leaves" in n else "ranting" if "branch" in n else "batang", []).append(ob)
    daun = bagian["daun"][0]
    p = titik(daun)
    kaki = np.concatenate([titik(o) for o in bagian["batang"]])
    dasar, tinggi = kaki[:, 2].min(), p[:, 2].max() - kaki[:, 2].min()
    k0 = kaki[kaki[:, 2] < dasar + .1 * tinggi][:, :2].mean(0)
    skala = 6.0 / tinggi   # semua pohon dinormalkan ke tinggi 6 m
    print(nama, "tinggi", tinggi, "daun", len(p))

    # --- atlas 2x2 rumpun daun
    polos(daun)
    for o in bagian.get("ranting", []):
        polos(o)
    sc = bpy.context.scene
    sc.render.engine = next(e for e in ("BLENDER_EEVEE", "BLENDER_EEVEE_NEXT") if e in bpy.types.RenderSettings.bl_rna.properties["engine"].enum_items or True)
    sc.render.film_transparent = True
    sc.view_settings.view_transform = "Standard"
    sc.render.resolution_x = sc.render.resolution_y = 512
    sc.render.image_settings.file_format, sc.render.image_settings.color_mode = "PNG", "RGBA"
    cam = bpy.data.objects.new("k", bpy.data.cameras.new("k"))
    sc.collection.objects.link(cam)
    sc.camera = cam
    cam.data.type = "ORTHO"
    r = besar / skala / 2
    cam.data.ortho_scale = 2 * r
    cam.data.clip_start, cam.data.clip_end = .001, r * 1.7
    for o in bagian["batang"]:
        o.hide_render = True
    tengah = p.mean(0)
    sudut = []
    for a in np.linspace(0, 2 * math.pi, 24, endpoint=False):   # empat arah tajuk terlebat
        arah = np.array([math.cos(a), math.sin(a), .35]) / math.hypot(1, .35)
        d = p - tengah
        q = d @ arah
        dlm = np.linalg.norm(d - np.outer(q, arah), axis=1) < r * .8
        sudut.append((-(q[dlm] > np.percentile(q[dlm], 99) - 1.7 * r).sum(), a))
    sudut = [a for _, a in sorted(sudut)[:4]]
    for i in range(4):
        # rumpun di kulit tajuk, dilihat dari luar; irisan setebal r supaya bentuknya berlubang, bukan kotak penuh
        a = sudut[i]
        arah = np.array([math.cos(a), math.sin(a), .35])
        arah /= np.linalg.norm(arah)
        d = p - tengah
        q = d @ arah
        sisi = np.linalg.norm(d - np.outer(q, arah), axis=1)
        ujung = np.percentile(q[sisi < r], 99)
        pos = tengah + arah * (ujung + .02)
        cam.location = pos
        from mathutils import Vector
        cam.rotation_euler = Vector(-arah).to_track_quat("-Z", "Y").to_euler()
        sc.render.filepath = str(OUT / f"_daun_{kode}{i}.png")
        bpy.ops.render.render(write_still=True)

    # --- kartu daun: titik tersebar merata (voxel) di tajuk
    def kartu(n, s):
        vox = s * .27 / skala
        kunci = np.unique(np.floor(p / vox).astype(int), axis=0, return_index=True, return_counts=True)
        bobot = kunci[2].astype(float) ** .5
        pilih = rng.choice(len(kunci[1]), min(n, len(kunci[1])), replace=False, p=bobot / bobot.sum())
        c = p[kunci[1][pilih]]
        v, nor, uv, f = [], [], [], []
        jari = np.abs(p - tengah).max(0)
        for j, x in enumerate(c):
            luar = (x - tengah) / jari
            luar = luar / max(np.linalg.norm(luar), 1e-6)
            m = luar * .8 + rng.normal(0, .55, 3)
            m /= np.linalg.norm(m)
            u = np.cross(m, [0, 0, 1.0])
            u /= max(np.linalg.norm(u), 1e-6)
            w = np.cross(u, m) * -1
            t = rng.uniform(0, 2 * math.pi)
            u, w = u * math.cos(t) + w * math.sin(t), w * math.cos(t) - u * math.sin(t)
            h = s * rng.uniform(.75, 1.2) / 2 / skala
            q = rng.integers(4)
            u0, v0 = (q % 2) / 2, (q // 2) / 2
            for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                v.append(x + u * a * h + w * b * h)
                n2 = luar + (u * a + w * b) * .35 + np.array([0, 0, .25])
                nor.append(n2 / np.linalg.norm(n2))
                uv.append((u0 + (a + 1) / 4, v0 + (b + 1) / 4))
            f.append((4 * j, 4 * j + 1, 4 * j + 2, 4 * j + 3))
        return np.array(v), np.array(nor), np.array(uv), f

    def objek(nm, v, nor, uv, f):
        me = bpy.data.meshes.new(nm)
        me.from_pydata([tuple(x) for x in (v - [k0[0], k0[1], dasar]) * skala], [], f)
        l = me.uv_layers.new(name="UVMap")
        for i, lo in enumerate(me.loops):
            l.data[i].uv = uv[lo.vertex_index]
        me.normals_split_custom_set_from_vertices([tuple(x) for x in nor])
        o = bpy.data.objects.new(nm, me)
        sc.collection.objects.link(o)
        return o

    hasil = [objek(f"daun_{kode}", *kartu(n_kartu, besar)), objek(f"daunjauh_{kode}", *kartu(110, besar * 2.1))]
    # --- batang + ranting terbesar
    def kayu(nm, sumber, target):
        bpy.ops.object.select_all(action="DESELECT")
        salin = []
        for o in sumber:
            c = o.copy()
            c.data = o.data.copy()
            sc.collection.objects.link(c)
            c.data.transform(o.matrix_world)
            c.parent = None
            c.matrix_world.identity()
            c.hide_render = False
            c.select_set(True)
            salin.append(c)
        bpy.context.view_layer.objects.active = salin[0]
        if len(salin) > 1:
            bpy.ops.object.join()
        c = bpy.context.view_layer.objects.active
        c.name = nm
        jml = sum(len(q.vertices) - 2 for q in c.data.polygons)
        m = c.modifiers.new("d", "DECIMATE")
        m.ratio = min(1, target / jml)
        bpy.ops.object.modifier_apply(modifier="d")
        x = np.empty(len(c.data.vertices) * 3, np.float32)
        c.data.vertices.foreach_get("co", x)
        c.data.vertices.foreach_set("co", ((x.reshape(-1, 3) - [k0[0], k0[1], dasar]) * skala).astype(np.float32).ravel())
        c.data.update()
        return c
    hasil += [kayu(f"batang_{kode}", bagian["batang"], 1500), kayu(f"batangjauh_{kode}", bagian["batang"], 220)]
    bpy.ops.object.select_all(action="DESELECT")
    for o in hasil:
        o.data.materials.clear()
        o.select_set(True)
        print("  ", o.name, sum(len(q.vertices) - 2 for q in o.data.polygons))
    bpy.ops.export_scene.gltf(filepath=str(OUT / f"pohon-{kode}.glb"), use_selection=True, export_materials="NONE", export_yup=True)


def langit():
    info = {}
    for nama, kode in (("kloofendal_48d_partly_cloudy_puresky_4k", "siang"), ("qwantani_dusk_2_puresky_4k", "senja")):
        kosong()
        im = bpy.data.images.load(str(SRC / "hdri" / f"{nama}.exr"))
        w, h = im.size
        px = np.empty(w * h * 4, np.float32)
        im.pixels.foreach_get(px)
        px = px.reshape(h, w, 4)[:, :, :3]     # baris 0 = bawah
        lum = px @ np.array([.2126, .7152, .0722], np.float32)
        y, x = np.unravel_index(lum.argmax(), lum.shape)
        info[kode] = {"matahari_uv": [round((x + .5) / w, 4), round((y + .5) / h, 4)], "puncak": float(lum.max()), "rata": float(lum.mean())}
        kecil = lambda a, k: a[: h // k * k, : w // k * k].reshape(h // k, k, w // k, k, 3).mean((1, 3))  # noqa: E731
        np.save(OUT / f"_latar_{kode}.npy", kecil(px, 2)[::-1])
        env = np.minimum(kecil(px, 8), 30.0)   # matahari dibatasi: sinar langsung diberi lampu terarah
        rgb = env[::-1]
        m = rgb.max(2)
        fr, ex = np.frexp(np.maximum(m, 1e-9))
        s = fr * 256 / np.maximum(m, 1e-9)
        rgbe = np.dstack([np.clip(rgb * s[..., None], 0, 255), ex + 128]).astype(np.uint8)
        hh, ww = rgbe.shape[:2]
        with open(OUT / f"cahaya-{kode}.hdr", "wb") as fh:
            fh.write(b"#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n" + f"-Y {hh} +X {ww}\n".encode())
            fh.write(rgbe.tobytes())
    (OUT / "_langit.json").write_text(json.dumps(info))
    print(info)


if APA in ("langit",):
    langit()
if APA in POHON:
    pohon(APA, *POHON[APA])
