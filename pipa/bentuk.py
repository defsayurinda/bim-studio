"""Geometri tampilan per elemen: kotak IFC -> bentuk detail, dipisah per bahan.

Ukuran luar dan letak mengikuti IFC. Detail di dalamnya (jarak kusen 1,5 m, tebal profil, daun pintu, bodi mobil,
bentuk huruf) adalah [Asumsi visual BIM Studio]; volume dan biaya tetap dari Qto IFC, bukan dari bentuk ini.
Koordinat IFC dunia (m, z ke atas). Tiap bagian: (bahan, titik Nx3, normal Nx3, segitiga Mx3).
"""
import math
from pathlib import Path

import numpy as np
import shapely
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.ttLib import TTFont
from shapely.geometry import Polygon

from sumber import REPO

HURUF = REPO / "app" / "node_modules" / "@fontsource-variable" / "archivo" / "files" / "archivo-latin-wght-normal.woff2"

BAHAN = {  # warna sRGB, kasar, logam; dipakai juga oleh app/src/bahan.ts lewat model.json
    "beton": ("#b9b6ae", .9, 0), "beton_pondasi": ("#a8a294", .95, 0), "baja": ("#6d7680", .45, .8),
    "dinding": ("#efece4", .9, 0), "plafon": ("#f7f6f2", .95, 0), "granit": ("#cfc8bb", .3, 0),
    "vinil": ("#b7c4c1", .5, 0), "epoksi": ("#8d979c", .35, 0), "inti": ("#d8d2c6", .8, 0),
    "kaca_pita": ("#31434f", .06, 0), "kaca_tirai": ("#24506f", .05, 0), "kaca_pintu": ("#9fc0c9", .08, 0),
    "aluminium": ("#2b3036", .38, .85), "krom": ("#c9ccd0", .22, 1), "pintu": ("#9a7350", .55, 0),
    "panel_putih": ("#dedcd5", .36, .05), "panel_abu": ("#8d9296", .42, .1), "panel_tua": ("#33373c", .42, .15),
    "rumput": ("#6b8a4a", 1, 0), "lereng": ("#71875a", 1, 0), "aspal": ("#4a4d50", .95, 0), "paving": ("#b0a698", .9, 0),
    "air": ("#3b5a5e", .08, 0), "marka_putih": ("#f2f1ec", .7, 0), "marka_kuning": ("#e5b32e", .7, 0),
    "dek": ("#5f6b76", .85, 0), "atap": ("#a9aba9", .9, 0), "pagar": ("#23282b", .45, .7),
    "mep": ("#d9dcdd", .5, .2), "louver": ("#5c646b", .5, .6), "tangki": ("#cfd9de", .4, .1),
    "cat_putih": ("#eceeee", .25, .2), "cat_abu": ("#8f979d", .28, .5), "cat_hitam": ("#16181b", .22, .3),
    "cat_merah": ("#a3231c", .25, .2), "cat_hijau": ("#23503f", .25, .3), "kaca_mobil": ("#0d1216", .05, 0),
    "ban": ("#17181a", .9, 0), "lampu": ("#fff1d6", .3, 0), "lampu_merah": ("#8f1410", .3, 0),
    "biru": ("#1c57a5", .35, 0), "putih": ("#ffffff", .4, 0),
}


# ---------------------------------------------------------------- bangun dasar
def rata(v, f):
    """Segitiga bermuka datar: titik digandakan supaya tepinya tegas."""
    p = np.asarray(v, float)[np.asarray(f, int)]
    n = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
    m = len(p)
    return p.reshape(-1, 3), np.repeat(n, 3, 0), np.arange(m * 3).reshape(-1, 3)


def halus(v, f, sudut=40):
    """Normal dirata-rata antar muka yang sudutnya di bawah `sudut` derajat (silinder, bodi mobil)."""
    v, f = np.asarray(v, float), np.asarray(f, int)
    p = v[f]
    n = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])
    besar = np.linalg.norm(n, axis=1, keepdims=True)
    satu = n / np.maximum(besar, 1e-12)
    kunci = np.unique(np.round(v, 4), axis=0, return_inverse=True)[1].reshape(-1)[f]
    tetangga = [[] for _ in range(kunci.max() + 1)]
    for i, t in enumerate(kunci):
        for k in t:
            tetangga[k].append(i)
    batas = math.cos(math.radians(sudut))
    nor = np.empty((len(f) * 3, 3))
    for i, t in enumerate(kunci):
        for j, k in enumerate(t):
            q = np.array(tetangga[k])
            q = q[satu[q] @ satu[i] >= batas]
            s = n[q].sum(0)
            nor[i * 3 + j] = s / max(np.linalg.norm(s), 1e-12)
    return p.reshape(-1, 3), nor, np.arange(len(f) * 3).reshape(-1, 3)


MUKA = np.array([[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6],
                 [3, 0, 4], [3, 4, 7]])


def kotak(lo, hi):
    (a, b, c), (d, e, f) = lo, hi
    return rata([[a, b, c], [d, b, c], [d, e, c], [a, e, c], [a, b, f], [d, b, f], [d, e, f], [a, e, f]], MUKA)


def prisma(titik, z0, z1):
    """Poligon cembung (CCW) diangkat dari z0 ke z1."""
    n = len(titik)
    v = [[x, y, z] for z in (z0, z1) for x, y in titik]
    f = [[0, i + 1, i] for i in range(1, n - 1)] + [[n, n + i, n + i + 1] for i in range(1, n - 1)]
    for i in range(n):
        j = (i + 1) % n
        f += [[i, j, n + j], [i, n + j, n + i]]
    return v, f


def tegak(lo, hi, c=.03):
    """Kotak tegak dengan empat sudut dipinggul (kolom, tiang)."""
    a, b, d, e = lo[0], lo[1], hi[0], hi[1]
    return rata(*prisma([(a + c, b), (d - c, b), (d, b + c), (d, e - c), (d - c, e), (a + c, e), (a, e - c), (a, b + c)], lo[2], hi[2]))


def silinder(pusat, r, h, sumbu=2, n=16, r2=None):
    t = np.linspace(0, 2 * math.pi, n, endpoint=False)
    r2 = r if r2 is None else r2
    b = np.column_stack([np.cos(t) * r, np.sin(t) * r, np.zeros(n)])
    a = np.column_stack([np.cos(t) * r2, np.sin(t) * r2, np.full(n, h)])
    v = np.vstack([b, a, [[0, 0, 0], [0, 0, h]]])
    f = []
    for i in range(n):
        j = (i + 1) % n
        f += [[i, j, n + j], [i, n + j, n + i], [2 * n, j, i], [2 * n + 1, n + i, n + j]]
    v = v if sumbu == 2 else v[:, [2, 0, 1]] if sumbu == 0 else v[:, [1, 2, 0]]
    return halus(v + np.asarray(pusat, float), f)


def gabung(*bagian):
    v, n, f, k = [], [], [], 0
    for a, b, c in bagian:
        v.append(a), n.append(b), f.append(c + k)
        k += len(a)
    return np.vstack(v), np.vstack(n), np.vstack(f)


def ubah(b, rot=None, geser=(0, 0, 0)):
    v, n, f = b
    if rot is not None:
        v, n = v @ rot.T, n @ rot.T
    return v + np.asarray(geser, float), n, f


def bidang(lo, hi):
    """-> (sumbu panjang, sumbu tebal) dari kotak tegak tipis."""
    return (0, 1) if hi[0] - lo[0] >= hi[1] - lo[1] else (1, 0)


def balok_di(lo, hi, p, t, u0, u1, z0, z1, d0, d1):
    """Kotak pada bidang tegak: u sepanjang sumbu panjang, d = jarak dari garis tengah tebal."""
    c = (lo[t] + hi[t]) / 2
    a, b = [0, 0, z0], [0, 0, z1]
    a[p], b[p], a[t], b[t] = u0, u1, c + d0, c + d1
    return kotak(a, b)


# ---------------------------------------------------------------- elemen
def kaca(lo, hi, tirai):
    p, t = bidang(lo, hi)
    u0, u1, z0, z1 = lo[p], hi[p], lo[2], hi[2]
    B = lambda *a: balok_di(lo, hi, p, t, *a)  # noqa: E731
    al = [B(u0, u1, z0, z0 + .06, -.07, .07), B(u0, u1, z1 - .06, z1, -.07, .07)]
    n = max(1, round((u1 - u0) / 1.5))
    for i in range(n + 1):
        u = min(max(u0 + (u1 - u0) * i / n, u0 + .03), u1 - .03)
        al.append(B(u - .03, u + .03, z0 + .06, z1 - .06, -.09, .09))
    tinggi = z1 - z0
    ambang = [z0 + 1.1 * k for k in range(1, int(tinggi / 1.1))] if tirai else ([z1 - .55] if tinggi > 1.4 else [])
    for z in ambang:
        if z < z1 - .3:
            al.append(B(u0, u1, z - .025, z + .025, -.065, .065))
    if not tirai:
        al.append(B(u0, u1, z0 - .035, z0, -.16, .16))  # ambang bawah (tetesan air)
    return [("kaca_tirai" if tirai else "kaca_pita", B(u0, u1, z0 + .06, z1 - .06, -.012, .012)), ("aluminium", gabung(*al))]


def pintu(lo, hi, ganda):
    p, t = bidang(lo, hi)
    u0, u1, z0, z1 = lo[p], hi[p], lo[2], hi[2]
    B = lambda *a: balok_di(lo, hi, p, t, *a)  # noqa: E731
    k = .055
    rangka = [B(u0, u0 + k, z0, z1, -.09, .09), B(u1 - k, u1, z0, z1, -.09, .09), B(u0 + k, u1 - k, z1 - k, z1, -.09, .09)]
    tengah = (u0 + u1) / 2
    daun = [(u0 + k + .004, tengah - .003, 1), (tengah + .003, u1 - k - .004, -1)] if ganda else [(u0 + k + .004, u1 - k - .004, 1)]
    kayu, bening, krom = [], [], []
    for a, b, s in daun:
        c0, c1 = (b - .27, b - .13) if s > 0 else (a + .13, a + .27)
        zk0, zk1 = z0 + 1.15, z1 - .35
        # daun dengan bukaan kaca intip
        kayu += [B(a, b, z0 + .01, zk0, -.022, .022), B(a, b, zk1, z1 - k - .004, -.022, .022),
                 B(a, c0, zk0, zk1, -.022, .022), B(c1, b, zk0, zk1, -.022, .022)]
        bening.append(B(c0, c1, zk0, zk1, -.006, .006))
        h = b - .07 if s > 0 else a + .07
        krom += [B(h - .012, h + .012, z0 + .85, z0 + 1.1, .045, .065), B(h - .012, h + .012, z0 + .85, z0 + 1.1, -.065, -.045)]
        krom.append(B(a + .03, b - .03, z0 + .03, z0 + .2, -.026, .026))
    return [("aluminium", gabung(*rangka)), ("pintu", gabung(*kayu)), ("kaca_pintu", gabung(*bening)), ("krom", gabung(*krom))]


def pagar(lo, hi):
    p, t = bidang(lo, hi)
    u0, u1, z0, z1 = lo[p], hi[p], lo[2], hi[2]
    B = lambda *a: balok_di(lo, hi, p, t, *a)  # noqa: E731
    bagian = [B(u0, u1, z0 + .45, z0 + .5, -.02, .02), B(u0, u1, z1 - .15, z1 - .1, -.02, .02)]
    n = max(2, int((u1 - u0) / .16))
    c = (lo[t] + hi[t]) / 2
    v, f = [], []
    for i in range(n + 1):  # jeruji segitiga: 6 segitiga per batang
        u, r = u0 + (u1 - u0) * i / n, .014
        for z in (z0 + .3, z1):
            for a in (0, 2.094, 4.189):
                q = [0, 0, z]
                q[p], q[t] = u + r * math.cos(a), c + r * math.sin(a)
                v.append(q)
        k = i * 6
        for j in range(3):
            m = (j + 1) % 3
            f += [[k + j, k + m, k + 3 + m], [k + j, k + 3 + m, k + 3 + j]]
    bagian.append(rata(v, f))
    for i in range(int((u1 - u0) / 2.9) + 1):
        u = min(u0 + i * 2.9, u1 - .04)
        bagian.append(B(u, u + .08, z0, z1 + .05, -.04, .04))
    return [("pagar", gabung(*bagian)), ("beton", B(u0, u1, z0, z0 + .3, -.075, .075))]


def _loft(st, n, pangkat=(.38, .5)):
    """st: (x, z bawah, z atas, setengah lebar bawah, setengah lebar atas). -> titik, muka."""
    v, f = [], []
    for x, zb, zt, wb, wt in st:
        for k in range(n):
            a = 2 * math.pi * (k + .5) / n
            c, s = math.cos(a), math.sin(a)
            sy, sz = math.copysign(abs(c) ** pangkat[0], c), math.copysign(abs(s) ** pangkat[1], s)
            q = (sz + 1) / 2
            v.append([x, sy * (wb + (wt - wb) * q), zb + (zt - zb) * q])
    m = len(st)
    for i in range(m - 1):
        for k in range(n):
            a, b = i * n + k, i * n + (k + 1) % n
            f += [[a, b + n, b], [a, a + n, b + n]]
    f += [[0, k, k + 1] for k in range(1, n - 1)] + [[(m - 1) * n, (m - 1) * n + k + 1, (m - 1) * n + k] for k in range(1, n - 1)]
    return np.array(v), np.array(f)


def _roda(x, y, r, l, n=18):
    s = 1 if y > 0 else -1
    return (silinder((x, y - l / 2, r), r, l, 1, n), silinder((x, y + s * (l / 2) - (.015 if s < 0 else 0), r), r * .66, .015, 1, 12))


def _mobil():
    """Hatchback/MPV 4,5 x 1,8 m, muka ke +x, dasar z = 0."""
    badan = [(-2.25, .42, .74, .70, .66), (-2.20, .30, .86, .80, .77), (-2.02, .24, .96, .87, .85), (-1.5, .22, 1.0, .895, .87),
             (-.6, .21, .99, .90, .875), (.4, .21, .97, .90, .87), (1.1, .22, .94, .895, .86), (1.7, .24, .86, .87, .82),
             (2.08, .28, .76, .80, .74), (2.21, .34, .66, .70, .64), (2.25, .42, .58, .60, .56)]
    kabin = [(-2.0, .92, 1.0, .78, .72), (-1.78, .92, 1.30, .80, .64), (-1.45, .92, 1.44, .815, .62), (-.7, .92, 1.50, .82, .62),
             (.1, .92, 1.46, .82, .61), (.55, .92, 1.28, .81, .63), (1.15, .90, .97, .78, .72)]
    v, f = _loft(badan, 20)
    a = halus(v, f, 50)
    v, f = _loft(kabin, 20, (.45, .4))
    k = halus(v, f, 38)
    pusat, nor = k[0][k[2]].mean(1), k[1][k[2]].mean(1)
    # atap tetap cat; sisi, depan, dan belakang kabin jadi kaca, dengan pilar B dan C
    atap = (nor[:, 2] > .86) & (pusat[:, 0] > -1.5) & (pusat[:, 0] < .15)
    pilar = (np.abs(nor[:, 1]) > .6) & ((np.abs(pusat[:, 0] + .72) < .0) | (pusat[:, 0] < -1.62))
    cat = atap | pilar
    potong = lambda b, m: (b[0], b[1], b[2][m])  # noqa: E731
    ban, velg, lampu, merah, hitam = [], [], [], [], []
    for x in (-1.38, 1.36):
        for y in (-.80, .80):
            r = _roda(x, y, .325, .21)
            ban.append(r[0]), velg.append(r[1])
            hitam.append(silinder((x, y - .1 if y > 0 else y - .105, .335), .39, .205, 1, 18))
    for s in (-1, 1):
        lampu.append(ubah(kotak((-.09, -.17, -.05), (.09, .17, .05)), None, (2.06, s * .56, .68)))
        merah.append(ubah(kotak((-.05, -.13, -.09), (.05, .13, .09)), None, (-2.17, s * .62, .82)))
        hitam.append(kotak((.62, s * .98 - .07, .95), (.78, s * .98 + .07, 1.07)))
    hitam += [kotak((2.17, -.42, .40), (2.262, .42, .56)), kotak((-2.262, -.5, .36), (-2.15, .5, .5))]
    return [("cat", gabung(a, potong(k, cat))), ("kaca_mobil", potong(k, ~cat)), ("ban", gabung(*ban, *hitam)), ("krom", gabung(*velg)),
            ("lampu", gabung(*lampu)), ("lampu_merah", gabung(*merah))]


def _motor():
    """Skuter 1,9 x 0,7 m, muka ke +x."""
    v, f = _loft([(-.85, .62, .78, .06, .05), (-.7, .48, .80, .13, .11), (-.35, .34, .78, .16, .12), (-.12, .28, .52, .15, .12),
                  (.2, .26, .42, .15, .13), (.38, .28, .70, .15, .12), (.5, .40, .95, .13, .09), (.58, .62, .98, .08, .05)], 10)
    jok = _loft([(-.85, .76, .82, .08, .07), (-.5, .77, .86, .13, .11), (-.15, .74, .82, .12, .09)], 8)
    roda = [silinder((x, -.05, .26), .26, .1, 1, 14) for x in (-.62, .68)]
    return [("cat", halus(v, f, 50)), ("ban", gabung(halus(*jok, 50), *roda)),
            ("krom", gabung(silinder((.5, -.33, 1.02), .016, .66, 1, 6), kotak((.62, -.03, .26), (.7, .03, .75)))),
            ("lampu", kotak((.56, -.07, .84), (.62, .07, .93)))]


CETAKAN = {}


def pasang(nama, lo, hi, cat, asal):
    """Cetakan (muka +x) diputar mengikuti sisi panjang kotak dan diskalakan ke panjangnya."""
    if nama not in CETAKAN:
        CETAKAN[nama] = _mobil() if nama == "mobil" else _motor()
    p, _ = bidang(lo, hi)
    s = (hi[p] - lo[p]) / asal
    arah = 1 if int(lo[0] * 7 + lo[1] * 13) % 3 else -1
    R = np.array([[arah, 0, 0], [0, arah, 0], [0, 0, 1.0]]) if p == 0 else np.array([[0, -arah, 0], [arah, 0, 0], [0, 0, 1.0]])
    c = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, lo[2]]
    hasil = []
    for b, (v, n, f) in CETAKAN[nama]:
        hasil.append((cat if b == "cat" else b, ubah((v * s, n, f), R, c)))
    return hasil


def lampu_jalan(lo, hi):
    p, _ = bidang(lo, hi)
    z0, z1 = lo[2], hi[2]
    c = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2]
    ujung = [lo[p] + .1, hi[p] - .15]
    t = c.copy()
    t[p] = ujung[0]
    tiang = [silinder((*t, z0), .16, .35, 2, 10), silinder((*t, z0 + .35), .07, z1 - z0 - .55, 2, 10, .045)]
    for i in range(5):  # lengan melengkung
        a, b = i / 5, (i + 1) / 5
        x = lambda q: ujung[0] + (ujung[1] - ujung[0]) * q  # noqa: E731
        z = lambda q: z1 - .2 + .2 * math.sin(q * math.pi / 2)  # noqa: E731
        lo2, hi2 = [c[0] - .025, c[1] - .025, z(a) - .05], [c[0] + .025, c[1] + .025, z(b)]
        lo2[p], hi2[p] = x(a), x(b)
        tiang.append(kotak(lo2, hi2))
    lo2, hi2 = [c[0] - .13, c[1] - .13, z1 - .1], [c[0] + .13, c[1] + .13, z1 - .02]
    lo2[p], hi2[p] = ujung[1] - .5, ujung[1] + .12
    lo3, hi3 = lo2.copy(), hi2.copy()
    lo3[2], hi3[2] = z1 - .115, z1 - .1
    return [("aluminium", gabung(*tiang, kotak(lo2, hi2))), ("lampu", kotak(lo3, hi3))]


_font = None


def _poligon_huruf(h):
    """Garis luar huruf (tinggi kapital = 1) sebagai poligon shapely."""
    global _font
    if _font is None:
        from fontTools.varLib.instancer import instantiateVariableFont
        f = TTFont(HURUF)
        _font = instantiateVariableFont(f, {"wght": 700})
    gs = _font.getGlyphSet()
    pena = DecomposingRecordingPen(gs)
    gs[_font.getBestCmap()[ord(h)]].draw(pena)
    lingkar, kini = [], []
    for op, a in pena.value:
        if op == "moveTo":
            kini = [a[0]]
        elif op == "lineTo":
            kini.append(a[0])
        elif op == "qCurveTo":
            ttk = list(a)
            p0 = kini[-1]
            for i in range(len(ttk) - 1):
                c = ttk[i]
                p1 = ttk[i + 1] if i == len(ttk) - 2 else ((c[0] + ttk[i + 1][0]) / 2, (c[1] + ttk[i + 1][1]) / 2)
                for s in range(1, 7):
                    q = s / 6
                    kini.append(tuple((1 - q) ** 2 * p0[j] + 2 * q * (1 - q) * c[j] + q * q * p1[j] for j in (0, 1)))
                p0 = p1
        elif op == "curveTo":
            p0, (c1, c2, p1) = kini[-1], a
            for s in range(1, 9):
                q = s / 8
                kini.append(tuple((1 - q) ** 3 * p0[j] + 3 * q * (1 - q) ** 2 * c1[j] + 3 * q * q * (1 - q) * c2[j] + q ** 3 * p1[j] for j in (0, 1)))
        elif op in ("closePath", "endPath"):
            lingkar.append(Polygon(kini))
    lingkar.sort(key=lambda x: -x.area)
    hasil = lingkar[0]
    for q in lingkar[1:]:
        hasil = hasil.difference(q) if hasil.contains(q.representative_point()) else hasil.union(q)
    return shapely.affinity.scale(hasil, 1 / _font["OS/2"].sCapHeight, 1 / _font["OS/2"].sCapHeight, origin=(0, 0))


def timbul(pol, depan, belakang):
    """Poligon (u, w) menjadi benda setebal depan..belakang; hasil (u, d, w), muka di d = depan."""
    v, f = [], []
    for t in shapely.constrained_delaunay_triangles(pol).geoms:
        q = list(shapely.geometry.polygon.orient(t).exterior.coords)[:3]
        k = len(v)
        v += [[x, depan, y] for x, y in q] + [[x, belakang, y] for x, y in q]
        f += [[k, k + 1, k + 2], [k + 3, k + 5, k + 4]]
    for g in getattr(pol, "geoms", [pol]):
        g = shapely.geometry.polygon.orient(g)
        for r in (g.exterior, *g.interiors):
            q = list(r.coords)
            for (x0, y0), (x1, y1) in zip(q, q[1:]):
                k = len(v)
                v += [[x0, depan, y0], [x1, depan, y1], [x1, belakang, y1], [x0, belakang, y0]]
                f += [[k, k + 2, k + 1], [k, k + 3, k + 2]]
    return rata(v, f)


def huruf(h, lo, hi):
    pol = _poligon_huruf(h)
    a = pol.bounds
    s = hi[2] - lo[2]   # tinggi semua huruf sama; huruf lebar dirapatkan mendatar
    sx = min(s, (hi[0] - lo[0]) * 1.06 / (a[2] - a[0]))
    pol = shapely.affinity.affine_transform(pol, [sx, 0, 0, s, (lo[0] + hi[0]) / 2 - sx * (a[0] + a[2]) / 2, lo[2]])
    return [("biru", timbul(pol, lo[1], hi[1]))]


def logo(lo, hi):
    p, t = bidang(lo, hi)
    keluar = -1 if lo[t] < 40 and t == 1 else 1
    lebar, tinggi = hi[p] - lo[p], hi[2] - lo[2]
    papan = Polygon([(-.5, -.5), (.5, -.5), (.5, .5), (-.5, .5)]).buffer(-.12).buffer(.12, quad_segs=8)
    H = shapely.union_all([shapely.box(-.27, -.3, -.12, .3), shapely.box(.12, -.3, .27, .3), shapely.box(-.13, -.075, .13, .075)])
    muka = lo[t] if keluar < 0 else hi[t]
    # bidang timbul() menghadap -d; diputar ke arah luar
    R = {(1, -1): np.eye(3), (1, 1): np.diag([-1.0, -1, 1]), (0, 1): np.array([[0, -1.0, 0], [1, 0, 0], [0, 0, 1]])}[(t, keluar)]
    c = [0, 0, (lo[2] + hi[2]) / 2]
    c[p], c[t] = (lo[p] + hi[p]) / 2, muka
    buat = lambda pol, d0, d1: ubah(timbul(shapely.affinity.scale(pol, lebar, tinggi, origin=(0, 0)), d0, d1), R, c)  # noqa: E731
    return [("biru", buat(papan, .06, hi[t] - lo[t])), ("putih", buat(H, 0, .08))]


def alat_mep(lo, hi, kelas):
    d = np.subtract(hi, lo)
    if kelas != "IfcChiller":
        kaki = kotak((lo[0], lo[1], lo[2]), (hi[0], hi[1], lo[2] + .12))
        badan = tegak((lo[0] + .08, lo[1] + .08, lo[2] + .12), (hi[0] - .08, hi[1] - .08, hi[2] - .05), .08)
        p, _ = bidang(lo, hi)
        pipa = []
        for k in range(max(1, int(d[p] / 1.6))):
            c = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, hi[2] - .1]
            c[p] = lo[p] + .8 + k * 1.6
            if c[p] < hi[p] - .3:
                pipa.append(silinder(c, .09, .35, 2, 12))
        return [("beton", kaki), ("mep", badan)] + ([("louver", gabung(*pipa))] if pipa else [])
    rangka, sirip, kipas = [kotak(lo, (hi[0], hi[1], lo[2] + .18)), kotak((lo[0], lo[1], hi[2] - .22), hi)], [], []
    n = max(1, round(d[1] / 1.83))
    for i in range(n + 1):
        y = min(lo[1] + d[1] * i / n, hi[1] - .08)
        rangka += [kotak((x, y, lo[2]), (x + .08, y + .08, hi[2])) for x in (lo[0], hi[0] - .08)]
    for z in np.arange(lo[2] + .24, hi[2] - .26, .11):
        sirip += [kotak((x, lo[1] + .04, z), (x + .05, hi[1] - .04, z + .025)) for x in (lo[0] + .02, hi[0] - .07)]
    inti = kotak((lo[0] + .1, lo[1] + .06, lo[2] + .18), (hi[0] - .1, hi[1] - .06, hi[2] - .22))
    for i in range(n):
        for s in (.27, .73):
            c = (lo[0] + d[0] * s, lo[1] + d[1] * (i + .5) / n, hi[2])
            kipas += [silinder(c, .5, .16, 2, 20, .47), silinder((c[0], c[1], hi[2] + .16), .13, .04, 2, 10)]
    return [("mep", gabung(*rangka)), ("louver", gabung(inti, *sirip, *kipas))]


def tangki(lo, hi):
    """Dinding panel tangki GRP: pelat dengan tonjolan tiap 1 m."""
    p, t = bidang(lo, hi)
    B = lambda *a: balok_di(lo, hi, p, t, *a)  # noqa: E731
    b = [B(lo[p], hi[p], lo[2], hi[2], -.03, .03)]
    n, m = max(1, round(hi[p] - lo[p])), max(1, round(hi[2] - lo[2]))
    du, dz = (hi[p] - lo[p]) / n, (hi[2] - lo[2]) / m
    for i in range(n):
        for j in range(m):
            u, z = lo[p] + i * du, lo[2] + j * dz
            b.append(B(u + .08, u + du - .08, z + .08, z + dz - .08, -.05, .05))
    return [("tangki", gabung(*b))]


AWALAN = [("PL-Gypsum", "plafon"), ("LT-PARKIR", "epoksi"), ("LT-SERVIS", "epoksi"), ("LT-UTIL", "epoksi"), ("LT-KLINIK", "vinil"),
          ("LT-RAWAT", "vinil"), ("LT-INTENSIF", "vinil"), ("LT-OK", "vinil"), ("LT-", "granit"), ("DL-", "inti"), ("DP-Bata", "dinding"),
          ("FS-PanelPutih", "panel_putih"), ("FS-PanelAbuTua", "panel_tua"), ("FS-Panel", "panel_abu"), ("Railing", "krom"),
          ("TP-Rumput", "rumput"), ("TP-TamanAtap", "rumput"), ("TP-Lereng", "lereng"), ("TP-Air", "air"), ("TP-Aspal", "aspal"),
          ("TP-Paving", "paving"), ("TP-MarkaKuning", "marka_kuning"), ("TP-Marka", "marka_putih"), ("TP-DekHelipad", "dek"),
          ("TP-AtapTangki", "atap"), ("TP-Kanopi", "panel_putih"), ("TP-Overstek", "panel_putih"), ("PG-Papan", "panel_tua"),
          ("PG-", "panel_abu"), ("HEB", "baja"), ("PL-1400", "krom")]
CAT = {"Putih": "cat_putih", "Abu": "cat_abu", "Hitam": "cat_hitam", "Merah": "cat_merah", "Hijau": "cat_hijau"}


def bentuk(kelas, tipe, kategori, v, f):
    """-> daftar (bahan, titik, normal, segitiga) untuk satu elemen."""
    lo, hi = v.min(0), v.max(0)
    keluar = lambda daftar: [(b, *x) for b, x in daftar]  # noqa: E731
    p = v[f]
    isi = abs(np.einsum("ij,ij->i", p[:, 0], np.cross(p[:, 1], p[:, 2])).sum()) / 6
    kotakkah = isi > .97 * float(np.prod(hi - lo))   # kotak penuh, berapa pun jumlah segitiganya
    if tipe.startswith("FS-Kaca") and kotakkah:
        return keluar(kaca(lo, hi, "Biru" in tipe))
    if kelas == "IfcDoor" and " Door" in tipe:
        return keluar(pintu(lo, hi, "Double" in tipe))
    if tipe.startswith("PG-Pagar") and kotakkah:
        return keluar(pagar(lo, hi))
    if tipe.startswith("TK-Panel"):
        return keluar(tangki(lo, hi))
    if tipe.startswith("RSTB Mobil"):
        return keluar(pasang("mobil", lo, hi, CAT.get(tipe.split(":")[1], "cat_abu"), 4.5))
    if tipe.startswith("RSTB Motor"):
        return keluar(pasang("motor", lo, hi, ["cat_hitam", "cat_merah", "cat_abu", "cat_putih"][int(lo[0] * 3 + lo[1] * 5) % 4], 1.9))
    if tipe.startswith("RSTB Lampu"):
        return keluar(lampu_jalan(lo, hi))
    if tipe.startswith("RSTB Huruf"):
        return keluar(huruf(tipe.split(":")[0][-1], lo, hi))
    if tipe.startswith("RSTB Logo"):
        return keluar(logo(lo, hi))
    if kategori == "mep":
        return keluar(alat_mep(lo, hi, kelas))
    if kelas == "IfcPile":
        return [("beton_pondasi", *halus(v, f))]
    if kelas == "IfcColumn" and kotakkah and not tipe.startswith("HEB"):
        return [("beton", *tegak(lo, hi))]
    if tipe.startswith("PG-Tiang") and kotakkah:
        return [("panel_abu", *tegak(lo, hi, .02))]
    if tipe.startswith("TP-Lereng"):   # potongan lereng menyatu: semua muka diberi normal lereng, tanpa garis sambungan
        a, _, i = rata(v, f)
        dy = hi[1] - lo[1]
        n = np.array([0, -(hi[2] - lo[2]) / dy, 1.0])
        return [("lereng", a, np.repeat([n / np.linalg.norm(n)], len(a), 0), i)]
    b = next((n for a, n in AWALAN if tipe.startswith(a)), {"pondasi": "beton_pondasi", "struktur": "beton"}.get(kategori, "dinding"))
    return [(b, *rata(v, f))]
