"""Rakit tekstur ringan (webp) untuk `app/src/studio.ts` dari hasil aset_studio.py dan tekstur Poly Haven (CC0)."""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

SRC, OUT = Path(sys.argv[1]), Path(sys.argv[2])
DAUN = {"a": (1.0, 1.06, .72), "b": (.95, 1.0, .75)}   # digeser ke hijau tropis


def atlas(k):
    a = Image.new("RGBA", (1024, 1024))
    for i in range(4):
        # baris bawah atlas = v kecil (glTF v dibalik eksportir, jadi v0=0 ada di bawah gambar)
        a.paste(Image.open(OUT / f"_daun_{k}{i}.png").convert("RGBA"), ((i % 2) * 512, 512 - (i // 2) * 512))
    x = np.asarray(a).astype(float)
    rgb, al = x[..., :3], x[..., 3:]
    # tepi tiap rumpun dibuat membulat tak beraturan supaya kartu tidak terbaca sebagai persegi
    yy, xx = np.mgrid[0:1024, 0:1024]
    u, w = (xx % 512) / 256 - 1, (yy % 512) / 256 - 1
    a0 = np.arctan2(w, u)
    batas = .86 + .08 * np.sin(a0 * 5 + 1) + .06 * np.sin(a0 * 11)
    al = al * (np.hypot(u, w) < batas)[..., None]
    # warna daun dilebarkan ke piksel kosong supaya tepi kartu tidak hitam di mipmap
    isi = Image.fromarray(np.dstack([rgb, al]).astype(np.uint8), "RGBA")
    dasar = np.zeros_like(rgb)
    bobot = np.zeros_like(al)
    for r in (2, 6, 18, 60):
        p = np.asarray(Image.fromarray((rgb * (al > 128)).astype(np.uint8)).filter(ImageFilter.BoxBlur(r))).astype(float)
        q = np.asarray(Image.fromarray(((al[..., 0] > 128) * 255).astype(np.uint8)).filter(ImageFilter.BoxBlur(r))).astype(float)[..., None] / 255
        kosong = (bobot == 0) & (q > .02)
        dasar = np.where(kosong, p / np.maximum(q, .02), dasar)
        bobot = np.where(kosong, 1, bobot)
    rgb = np.where(al > 128, rgb, dasar) * np.array(DAUN[k])
    Image.fromarray(np.dstack([np.clip(rgb, 0, 255), al]).astype(np.uint8), "RGBA").save(OUT / f"daun-{k}.webp", quality=82, method=6, exact=True)


def warna(sumber, nama, sisi=1024, q=78, kali=(1, 1, 1), jenuh=1.0):
    im = Image.open(next((SRC / "tekstur").rglob(sumber))).convert("RGB").resize((sisi, sisi), Image.LANCZOS)
    x = np.asarray(im).astype(float)
    g = x.mean(2, keepdims=True)
    Image.fromarray(np.clip((g + (x - g) * jenuh) * np.array(kali), 0, 255).astype(np.uint8)).save(OUT / f"{nama}.webp", quality=q, method=6)


def latar(k, gelap):
    x = np.load(OUT / f"_latar_{k}.npy") * gelap
    if k == 'senja':
        g = x.mean(2, keepdims=True)
        x = (g + (x - g) * 1.7) * np.array([1.12, .96, .92])
    x = x / (1 + x * .35)                       # rol-off lembut supaya awan tidak hangus
    x = np.where(x <= .0031308, x * 12.92, 1.055 * np.maximum(x, 1e-6) ** (1 / 2.4) - .055)
    Image.fromarray((np.clip(x, 0, 1) * 255).astype(np.uint8)).save(OUT / f"langit-{k}.webp", quality=84, method=5)


for k in DAUN:
    atlas(k)
warna("leafy_grass_diff*", "rumput", kali=(.62, .74, .52), jenuh=.72)
warna("asphalt_02_diff*", "aspal")
warna("concrete_wall_008_diff*", "beton")
warna("pavement_02_diff*", "paving")
warna("ganges_river_pebbles_diff*", "batu", 512)
warna("brown_mud_leaves_01_diff*", "tanah")
for k, g in (("siang", 1.15), ("senja", .42)):
    latar(k, g)
print({p.name: p.stat().st_size // 1024 for p in sorted(OUT.glob("*.webp"))})
