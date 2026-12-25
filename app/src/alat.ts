// Alat lapangan, pekerja, dan site layout prosedural untuk tab Jadwal 4D (Three.js murni, tanpa aset berlisensi).
// Letak, ukuran, jumlah pekerja, dan zona adalah [Asumsi BIM Studio] untuk visualisasi, bukan rencana lapangan studi kasus.
import {
  Box3, BoxGeometry, BufferAttribute, BufferGeometry, Color, CylinderGeometry, DoubleSide, ExtrudeGeometry, Group, InstancedMesh, LatheGeometry, Material,
  Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, Path, Quaternion, RingGeometry, Shape, ShapeGeometry, SphereGeometry,
  Vector2, Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Rentang minggu tiap kegiatan yang memicu alat (dari jadwal.json). */
export type Rentang = Record<string, [number, number]>;

export interface Lapangan {
  root: Group;
  update(week: number, time: number, layout: boolean): void;
}

type V3 = [number, number, number];
const css = (n: string) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const NAIK = new Vector3(0, 1, 0);

export function buatLapangan(box: Box3, ground: number, basement: number, r: Rentang, permukaan: (n: string, warna?: string) => Material): Lapangan {
  const root = new Group();
  const std = (color: string, roughness = 0.5, metalness = 0.1, lain: object = {}) => new MeshStandardMaterial({ color, roughness, metalness, side: DoubleSide, ...lain });
  const flat = (c: string, opacity: number) => new MeshBasicMaterial({
    color: new Color(c), transparent: true, opacity, depthWrite: false, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  });
  const B = {
    kuning: std('#e8a80c', 0.42, 0.15), gelap: std('#23272b', 0.6, 0.3), putih: std('#e9e9e4', 0.4, 0.05), karet: std('#17181a', 0.95, 0),
    kaca: std('#142028', 0.06, 0.2), baja: std('#8b939a', 0.4, 0.8), besi: std('#6b4a36', 0.75, 0.5), galvanis: std('#a9b1b6', 0.38, 0.85),
    kayu: std('#a9783f', 0.85, 0), beton: std('#a8a59c', 0.95, 0), oranye: std('#d9581c', 0.5, 0.1), biru: std('#1f5c8f', 0.5, 0.2),
    jaring: std('#2f7d57', 0.95, 0, { transparent: true, opacity: 0.4, depthWrite: false }),
  };
  type Bahan = keyof typeof B;

  // --- perakit: geometri dikumpulkan per bahan lalu digabung menjadi sedikit mesh
  const rakit = () => {
    const isi = new Map<Bahan, BufferGeometry[]>();
    const tambah = (b: Bahan, g: BufferGeometry) => {
      const x = g.index ? g.toNonIndexed() : g;
      for (const n of Object.keys(x.attributes)) if (n !== 'position' && n !== 'normal') x.deleteAttribute(n);
      if (!isi.has(b)) isi.set(b, []);
      isi.get(b)!.push(x);
    };
    const api = {
      tambah,
      kotak(b: Bahan, w: number, h: number, d: number, x = 0, y = 0, z = 0) { tambah(b, new BoxGeometry(w, h, d).translate(x, y + h / 2, z)); return api; },
      bulat(b: Bahan, w: number, h: number, d: number, x = 0, y = 0, z = 0, r = 0.12) { tambah(b, new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2, h / 2, d / 2)).translate(x, y + h / 2, z)); return api; },
      batang(b: Bahan, p: V3, q: V3, t: number, sisi = 6, t2 = t) {
        const a = new Vector3(...p), c = new Vector3(...q), d = c.clone().sub(a), L = d.length();
        tambah(b, new CylinderGeometry(t2, t, L, sisi).applyQuaternion(new Quaternion().setFromUnitVectors(NAIK, d.normalize())).translate((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2));
        return api;
      },
      /** Profil sisi (x, y) ditebalkan ke arah z, berpusat di z. */
      profil(b: Bahan, titik: [number, number][], tebal: number, z = 0, bulatan = 0.03) {
        const s = new Shape(titik.map(([x, y]) => new Vector2(x, y)));
        tambah(b, new ExtrudeGeometry(s, { depth: tebal - 2 * bulatan, bevelEnabled: bulatan > 0, bevelSize: bulatan, bevelThickness: bulatan, bevelSegments: 2 }).translate(0, 0, z - tebal / 2 + bulatan));
        return api;
      },
      jadi() {
        const g = new Group();
        isi.forEach((list, b) => {
          const m = new Mesh(mergeGeometries(list), B[b]);
          m.castShadow = b !== 'jaring';
          m.receiveShadow = true;
          g.add(m);
          list.forEach((x) => x.dispose());
        });
        return g;
      },
    };
    return api;
  };
  const roda = (k: ReturnType<typeof rakit>, x: number, z: number, jari = 0.52, lebar = 0.32) => {
    k.tambah('karet', new CylinderGeometry(jari, jari, lebar, 20).rotateX(Math.PI / 2).translate(x, jari, z));
    k.tambah('baja', new CylinderGeometry(jari * 0.55, jari * 0.55, lebar + 0.03, 14).rotateX(Math.PI / 2).translate(x, jari, z));
  };
  const rantai = (k: ReturnType<typeof rakit>, L: number, z: number, lebar = 0.65, jari = 0.45) => {
    const s = new Shape();
    s.absarc(L / 2 - jari, jari, jari, -Math.PI / 2, Math.PI / 2).absarc(-L / 2 + jari, jari, jari, Math.PI / 2, (Math.PI * 3) / 2);
    k.tambah('karet', new ExtrudeGeometry(s, { depth: lebar, bevelEnabled: false, curveSegments: 8 }).translate(0, 0, z - lebar / 2));
    for (let i = 0; i < Math.floor(L / 0.24); i++) for (const y of [-0.015, 2 * jari - 0.02]) k.kotak('gelap', 0.13, 0.045, lebar + 0.05, -L / 2 + jari * 0.6 + i * 0.24, y, z);
    for (let i = 0; i < 5; i++) k.tambah('baja', new CylinderGeometry(jari * 0.45, jari * 0.45, lebar + 0.06, 12).rotateX(Math.PI / 2).translate(-L / 2 + jari + (i * (L - 2 * jari)) / 4, jari, z));
  };

  const aktif = (k: string, w: number) => !!r[k] && w >= r[k][0] && w < r[k][1];
  const progres = (k: string, w: number) => (r[k] ? Math.min(1, Math.max(0, (w - r[k][0]) / (r[k][1] - r[k][0]))) : 0);
  const pasang = <T extends Object3D>(o: T) => (root.add(o), o);

  const x0 = box.min.x, x1 = box.max.x, z0 = box.min.z, z1 = Math.min(box.max.z, 22);
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const W = x1 - x0, D = z1 - z0;
  const top = box.max.y;
  // gedung utama lebih ramping daripada kotak model: crane dan perancah mengikuti gedung utama
  const g0 = x0, g1 = x0 + W * 0.62, gw = g1 - g0;

  // ------------------------------------------------------------ tanah kerja dan galian
  const TX = 70, TZ0 = -64.8, TZ1 = 25.2, tepi = 2;
  const datar = (s: Shape, m: Material, y: number) => {
    const o = new Mesh(new ShapeGeometry(s), m);
    o.rotation.x = -Math.PI / 2;
    o.position.y = y;
    o.receiveShadow = true;
    return pasang(o);
  };
  const persegi = (a: number, b: number, c: number, d: number) => new Shape().moveTo(a, -b).lineTo(c, -b).lineTo(c, -d).lineTo(a, -d);
  const tanahBahan = permukaan('tanah');
  const muka = persegi(-TX, TZ0, TX, TZ1);
  muka.holes.push(new Path().moveTo(x0 - tepi, -(z0 - tepi)).lineTo(x1 + tepi, -(z0 - tepi)).lineTo(x1 + tepi, -(z1 + tepi)).lineTo(x0 - tepi, -(z1 + tepi)));
  const tanahMuka = datar(muka, tanahBahan, ground);
  const tutup = datar(persegi(x0 - tepi, z0 - tepi, x1 + tepi, z1 + tepi), tanahBahan, ground); // sebelum digali dan setelah diurug
  const dasar = Math.max(basement, ground - 2.6); // [Asumsi] dasar galian setinggi dasar pile cap umum
  const lantaiGali = datar(persegi(x0 - tepi, z0 - tepi, x1 + tepi, z1 + tepi), tanahBahan, dasar);
  // muka gali: bagian yang belum digali bergeser dari barat ke timur
  const blok = pasang(new Mesh(new BoxGeometry(1, 1, D + 2 * tepi).translate(0.5, 0.5, 0), tanahBahan));
  blok.position.set(x0 - tepi, dasar, cz);
  blok.receiveShadow = blok.castShadow = true;
  // turap baja bergelombang + balok pengikat
  const turapK = rakit();
  const turap = (ax: number, az: number, bx: number, bz: number) => {
    const L = Math.hypot(bx - ax, bz - az), n = Math.round(L / 0.6), ux = (bx - ax) / L, uz = (bz - az) / L, H = ground - dasar + 1.4;
    for (let i = 0; i < n; i++) {
      const s = (i + 0.5) * (L / n), d = i % 2 ? 0.14 : -0.14;
      turapK.tambah('besi', new BoxGeometry(0.62, H, 0.05).rotateY(Math.atan2(-uz, ux) + (i % 2 ? 0.35 : -0.35)).translate(ax + ux * s - uz * d, dasar - 0.4 + H / 2, az + uz * s + ux * d));
    }
    turapK.batang('baja', [ax, ground - 0.5, az], [bx, ground - 0.5, bz], 0.16, 4);
  };
  turap(x0 - tepi, z0 - tepi, x1 + tepi, z0 - tepi);
  turap(x1 + tepi, z0 - tepi, x1 + tepi, z1 + tepi);
  turap(x1 + tepi, z1 + tepi, x0 - tepi, z1 + tepi);
  turap(x0 - tepi, z1 + tepi, x0 - tepi, z0 - tepi);
  const dinding = pasang(turapK.jadi());

  // ------------------------------------------------------------ jalur truk di keliling bangunan
  const off = 6;
  const jalur: [number, number][] = [[Math.max(x0 - off, -TX + 4), z0 - off], [Math.min(x1 + off, TX - 4), z0 - off], [Math.min(x1 + off, TX - 4), Math.min(z1 + off, TZ1 - 3)], [Math.max(x0 - off, -TX + 4), Math.min(z1 + off, TZ1 - 3)]];
  const panjang = jalur.map((a, i) => Math.hypot(jalur[(i + 1) % 4][0] - a[0], jalur[(i + 1) % 4][1] - a[1]));
  const keliling = panjang.reduce((a, b) => a + b, 0);
  const titik = (s: number): [number, number] => {
    let d = ((s % keliling) + keliling) % keliling;
    for (let i = 0; i < 4; i++) {
      if (d <= panjang[i]) { const a = jalur[i], b = jalur[(i + 1) % 4], q = d / panjang[i]; return [a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q]; }
      d -= panjang[i];
    }
    return jalur[0];
  };
  /** Letak dan arah halus: belokan dibulatkan dari titik gandar depan dan belakang. */
  const diJalur = (s: number): [number, number, number] => {
    const a = titik(s - 3), b = titik(s + 3);
    return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.atan2(-(b[1] - a[1]), b[0] - a[0])];
  };
  const [jx0, jz0] = jalur[0], [jx1, jz1] = jalur[2];
  const cincin = persegi(jx0 - 2.6, jz0 - 2.6, jx1 + 2.6, jz1 + 2.6);
  cincin.holes.push(new Path().moveTo(jx0 + 2.6, -(jz0 + 2.6)).lineTo(jx1 - 2.6, -(jz0 + 2.6)).lineTo(jx1 - 2.6, -(jz1 - 2.6)).lineTo(jx0 + 2.6, -(jz1 - 2.6)));
  const jalanKerja = datar(cincin, permukaan('batu'), ground + 0.03);

  // ------------------------------------------------------------ tower crane
  const tinggiTC = top + 11, R = Math.min(48, gw * 0.62); // [Asumsi] jangkauan jib
  const crane = (x: number, z: number, phase: number) => {
    const g = new Group();
    g.position.set(x, ground, z);
    const s = 1.7, q = s / 2;
    const tiang = rakit().kotak('beton', 5, 1.1, 5);
    const sudut: [number, number][] = [[-q, -q], [q, -q], [q, q], [-q, q]];
    for (const [a, b] of sudut) tiang.batang('kuning', [a, 1, b], [a, tinggiTC, b], 0.09, 4);
    for (let y = 1, i = 0; y < tinggiTC - s * 0.5; y += s, i++) {
      sudut.forEach(([a, b], k) => {
        const [c, d] = sudut[(k + 1) % 4], yt = Math.min(y + s, tinggiTC);
        tiang.batang('kuning', [a, y, b], [c, y, d], 0.045, 4);
        tiang.batang('kuning', i % 2 ? [a, y, b] : [c, y, d], i % 2 ? [c, yt, d] : [a, yt, b], 0.045, 4);
      });
      if (i % 2) tiang.kotak('baja', 0.04, 1.6, 0.4, 0.2, y, 0); // tangga
    }
    g.add(tiang.jadi());
    const atas = new Group();
    atas.position.y = tinggiTC;
    const k = rakit();
    k.tambah('gelap', new CylinderGeometry(1.25, 1.25, 0.6, 24).translate(0, 0.3, 0));
    k.kotak('kuning', 1.9, 1.3, 1.9, 0, 0.6, 0);
    k.bulat('putih', 1.7, 2.0, 1.3, 1.5, 0.2, 1.55, 0.15).bulat('kaca', 0.9, 1.25, 1.34, 1.95, 0.75, 1.55, 0.1);
    const jib = (L: number, arah: 1 | -1, h: number) => {
      const n = Math.round(L / 1.6), u = L / n;
      const pt = (i: number, b: 0 | 1 | 2): V3 => { const c = 1 - (i / n) * 0.35; return b === 2 ? [arah * (1 + i * u), 1.7 + h * c, 0] : [arah * (1 + i * u), 1.7, (b ? 0.6 : -0.6)]; };
      for (const b of [0, 1, 2] as const) k.batang('kuning', pt(0, b), pt(n, b), b === 2 ? 0.085 : 0.075, 5);
      for (let i = 0; i < n; i++) {
        k.batang('kuning', pt(i, 0), pt(i, 1), 0.035, 4);
        for (const b of [0, 1] as const) { k.batang('kuning', pt(i, b), pt(i + 0.5, 2), 0.035, 4); k.batang('kuning', pt(i + 0.5, 2), pt(i + 1, b), 0.035, 4); }
      }
    };
    jib(R, 1, 1.3);
    jib(R * 0.3, -1, 1.0);
    // menara puncak dan batang gantung
    for (const [a, b] of [[-0.6, -0.6], [0.6, -0.6], [0.6, 0.6], [-0.6, 0.6]]) k.batang('kuning', [a, 1.9, b], [0, 8, 0], 0.07, 5);
    k.batang('gelap', [0, 8, 0], [R * 0.45, 2.8, 0], 0.035, 5).batang('gelap', [0, 8, 0], [R * 0.82, 2.65, 0], 0.035, 5).batang('gelap', [0, 8, 0], [-R * 0.28, 2.5, 0], 0.035, 5);
    for (let i = 0; i < 4; i++) k.kotak('beton', 0.55, 2.6, 1.5, -R * 0.3 + i * 0.62, -0.6, 0);
    k.bulat('gelap', 1.6, 1.0, 1.1, -R * 0.18, 1.8, 0);
    atas.add(k.jadi());
    const troli = new Group();
    troli.add(rakit().kotak('gelap', 1.3, 0.25, 1.5, 0, 1.35, 0).jadi());
    const tali = rakit().batang('gelap', [-0.18, 0, 0], [-0.18, -1, 0], 0.022, 4).batang('gelap', [0.18, 0, 0], [0.18, -1, 0], 0.022, 4).jadi();
    tali.position.y = 1.4;
    const kait = new Group();
    kait.add(rakit().bulat('kuning', 0.55, 0.7, 0.3, 0, -0.7, 0, 0.1).batang('baja', [0, -0.7, 0], [0, -1.05, 0], 0.05).jadi());
    // muatan bergantian: ikat besi, bucket cor, panel fasad
    const sling = (m: ReturnType<typeof rakit>, x: number) => m.batang('baja', [0, -1, 0], [x, -2.6, 0], 0.018, 4).batang('baja', [0, -1, 0], [-x, -2.6, 0], 0.018, 4);
    const besi = sling(rakit(), 2.4);
    for (let i = 0; i < 14; i++) besi.batang('besi', [-4.5, -2.7 - (i % 4) * 0.07, -0.13 + (i % 5) * 0.065], [4.5, -2.75 - (i % 3) * 0.07, -0.13 + (i % 5) * 0.065], 0.02, 4);
    const ember = sling(rakit(), 0.6);
    ember.tambah('oranye', new CylinderGeometry(0.85, 0.35, 1.7, 14).translate(0, -3.4, 0));
    ember.batang('gelap', [0, -4.25, 0], [0, -4.7, 0], 0.2, 8);
    const panel = sling(rakit(), 1.4).kotak('galvanis', 3.2, 1.8, 0.08, 0, -4.4, 0).kotak('kaca', 2.9, 1.5, 0.1, 0, -4.25, 0);
    const muatan = [besi.jadi(), ember.jadi(), panel.jadi()];
    kait.add(...muatan);
    troli.add(tali, kait);
    atas.add(troli);
    g.add(atas);
    pasang(g);
    return { g, atas, troli, tali, kait, muatan, phase };
  };
  const cranes = [crane(g0 + gw * 0.3, z1 + 5.5, 0.4), crane(g0 + gw * 0.85, z0 - 5, 2.6)];

  // ------------------------------------------------------------ rig tiang bor
  const rig = () => {
    const g = new Group();
    const k = rakit();
    rantai(k, 5.2, -1.5, 0.75, 0.5);
    rantai(k, 5.2, 1.5, 0.75, 0.5);
    k.kotak('gelap', 3.4, 0.35, 2.4, 0, 0.75, 0).bulat('kuning', 4.2, 1.5, 2.7, -0.9, 1.15, 0, 0.18).bulat('gelap', 1.1, 1.3, 2.6, -2.8, 1.2, 0, 0.2);
    for (let i = 0; i < 6; i++) k.kotak('gelap', 1.4, 0.05, 0.03, -1.4, 1.5 + i * 0.16, 1.36);
    k.bulat('putih', 1.5, 1.7, 1.15, 0.9, 1.2, 0.95, 0.15).bulat('kaca', 0.9, 1.0, 1.18, 1.25, 1.75, 0.95, 0.1);
    k.kotak('kuning', 0.65, 19.5, 0.8, 2.4, 1.0, 0).batang('kuning', [0.4, 2.4, -0.4], [2.2, 8.5, -0.2], 0.14, 8).batang('kuning', [0.4, 2.4, 0.4], [2.2, 8.5, 0.2], 0.14, 8);
    k.batang('baja', [0.2, 2.2, 0], [2.1, 5.4, 0], 0.09, 8);
    k.kotak('gelap', 1.7, 0.6, 0.6, 2.8, 20.3, 0).batang('gelap', [3.3, 20.4, 0], [3.3, 14, 0], 0.02, 4);
    g.add(k.jadi());
    const bor = new Group(); // kelly bar + mata bor ulir
    const m = rakit().batang('baja', [0, 0, 0], [0, 13, 0], 0.16, 8).bulat('kuning', 0.9, 1.0, 0.9, 0, 5.4, 0, 0.1);
    for (let i = 0; i < 26; i++) {
      const a = i * 0.8;
      m.tambah('gelap', new BoxGeometry(0.42, 0.05, 0.42).translate(0.22, 0, 0).rotateY(a).translate(0, -2.4 + i * 0.09, 0));
    }
    m.batang('gelap', [0, -2.6, 0], [0, 0.2, 0], 0.1, 8);
    bor.add(m.jadi());
    bor.position.set(3.3, 3, 0);
    g.add(bor);
    pasang(g);
    return { g, bor };
  };
  const rigs = [rig(), rig()];

  // ------------------------------------------------------------ ekskavator
  const ekskavator = () => {
    const g = new Group();
    const bawah = rakit();
    rantai(bawah, 4.4, -1.15);
    rantai(bawah, 4.4, 1.15);
    bawah.kotak('gelap', 2.4, 0.35, 1.9, 0, 0.45, 0).tambah('gelap', new CylinderGeometry(0.75, 0.75, 0.3, 20).translate(0, 0.95, 0));
    g.add(bawah.jadi());
    const badan = new Group();
    badan.position.y = 1.1;
    const k = rakit();
    k.profil('kuning', [[-2.4, 0.15], [-2.55, 0.6], [-2.4, 1.15], [-0.4, 1.3], [0.3, 0.75], [1.5, 0.7], [1.5, 0], [-2.1, 0]], 2.6, 0, 0.08);
    k.bulat('gelap', 0.55, 0.95, 2.5, -2.35, 0.1, 0, 0.2);
    k.bulat('kuning', 1.55, 1.65, 1.0, 0.75, 0.05, 0.75, 0.16).bulat('kaca', 1.3, 0.95, 1.04, 0.92, 0.65, 0.75, 0.12);
    k.batang('gelap', [-1.4, 1.2, -0.7], [-1.4, 1.8, -0.7], 0.08, 8);
    badan.add(k.jadi());
    const lengan = new Group();
    lengan.position.set(1.2, 0.7, -0.35);
    lengan.add(rakit().profil('kuning', [[-0.2, -0.2], [1.6, 1.15], [2.6, 1.45], [4.7, 0.55], [4.75, 0.2], [2.7, 0.95], [1.9, 0.75], [0.2, -0.3]], 0.42, 0, 0.04)
      .batang('baja', [0.3, -0.45, 0.32], [2.0, 0.85, 0.32], 0.06, 8).batang('baja', [0.3, -0.45, -0.32], [2.0, 0.85, -0.32], 0.06, 8)
      .batang('baja', [2.4, 1.55, 0], [4.5, 1.0, 0], 0.06, 8).jadi());
    const siku = new Group();
    siku.position.set(4.6, 0.4, 0);
    siku.add(rakit().profil('kuning', [[-0.6, 0.5], [0, 0.3], [2.7, 0.1], [2.75, -0.12], [0, -0.25], [-0.3, 0]], 0.34, 0, 0.03).batang('baja', [0.3, 0.4, 0], [2.2, 0.3, 0], 0.05, 8).jadi());
    const bucket = new Group();
    bucket.position.set(2.7, 0, 0);
    const bk = rakit().profil('gelap', [[0, 0.1], [0.5, -0.1], [0.75, -0.6], [0.45, -1.1], [-0.15, -1.15], [-0.1, -1.05], [0.35, -0.98], [0.6, -0.6], [0.4, -0.2], [-0.1, -0.1]], 1.1, 0, 0);
    for (let i = 0; i < 5; i++) bk.kotak('baja', 0.24, 0.07, 0.1, -0.24, -1.17, -0.44 + i * 0.22);
    bk.kotak('gelap', 0.6, 0.85, 0.04, 0.25, -1.05, -0.53).kotak('gelap', 0.6, 0.85, 0.04, 0.25, -1.05, 0.53);
    bucket.add(bk.jadi());
    siku.add(bucket);
    lengan.add(siku);
    badan.add(lengan);
    g.add(badan);
    pasang(g);
    return { g, badan, lengan, siku, bucket };
  };
  const ex = [ekskavator(), ekskavator(), ekskavator()];

  // ------------------------------------------------------------ truk: mixer, jungkit, pompa beton
  const sasis = (L: number, gandar: number[]) => {
    const k = rakit();
    k.kotak('gelap', L, 0.28, 0.9, 0, 0.75, 0);
    for (const x of gandar) for (const s of [-1, 1]) roda(k, x, s * 0.98, 0.52, 0.34);
    const m = L / 2;
    k.profil('oranye', [[m - 1.9, 0.75], [m - 1.9, 2.95], [m - 0.35, 2.95], [m - 0.05, 2.0], [m, 0.6], [m - 0.3, 0.55]], 2.35, 0, 0.07);
    k.profil('kaca', [[m - 0.42, 2.7], [m - 0.12, 1.95], [m - 0.04, 1.93], [m - 0.33, 2.72]], 2.05, 0, 0).kotak('kaca', 0.95, 0.75, 2.4, m - 1.0, 1.95, 0);
    k.kotak('gelap', 0.12, 0.3, 2.3, m + 0.02, 0.5, 0).kotak('putih', 0.06, 0.18, 0.4, m + 0.05, 1.0, 0.8).kotak('putih', 0.06, 0.18, 0.4, m + 0.05, 1.0, -0.8);
    k.batang('gelap', [m - 0.4, 2.2, 1.3], [m - 0.4, 1.7, 1.42], 0.07, 6).batang('gelap', [m - 0.4, 2.2, -1.3], [m - 0.4, 1.7, -1.42], 0.07, 6);
    return k;
  };
  const mixer = () => {
    const g = new Group();
    g.add(sasis(8.4, [2.9, 1.7, -1.9, -3.1]).kotak('gelap', 0.3, 1.6, 1.6, 1.6, 1, 0).kotak('gelap', 0.3, 2.1, 1.4, -3.4, 1, 0)
      .profil('baja', [[-4.4, 3.5], [-3.7, 2.9], [-3.6, 3.0], [-4.3, 3.7]], 0.9, 0, 0).batang('baja', [-4.1, 2.8, 0], [-5.0, 1.5, 0], 0.2, 8).jadi());
    const drum = new Group();
    const k = rakit();
    k.tambah('putih', new LatheGeometry([[0.05, -2.7], [0.75, -2.65], [1.15, -1.7], [1.28, -0.4], [1.1, 1.0], [0.62, 2.5], [0.55, 2.7]].map(([a, b]) => new Vector2(a, b)), 26));
    for (let i = 0; i < 46; i++) { // pita ulir penanda putaran
      const y = -2.0 + i * 0.09, j = y < -0.4 ? 1.15 + ((y + 1.7) / 1.3) * 0.13 : y < 1 ? 1.28 - ((y + 0.4) / 1.4) * 0.18 : 1.1 - ((y - 1) / 1.5) * 0.48;
      k.tambah('oranye', new BoxGeometry(0.03, 0.2, 0.34).translate(j + 0.01, y, 0).rotateY(i * 0.26));
    }
    drum.add(k.jadi());
    const miring = new Group();
    miring.position.set(-1.1, 2.35, 0);
    miring.rotation.z = Math.PI / 2 - 0.24;
    miring.add(drum);
    g.add(miring);
    pasang(g);
    return { g, drum };
  };
  const mixers = [mixer(), mixer()];
  const jungkit = () => {
    const g = new Group();
    const k = sasis(7.8, [2.6, -1.5, -2.7]);
    k.profil('kuning', [[-3.9, 1.35], [1.6, 1.1], [1.9, 2.75], [2.7, 2.8], [2.7, 2.95], [1.5, 2.95], [-4.1, 2.6]], 0.1, 1.2, 0.02).profil('kuning', [[-3.9, 1.35], [1.6, 1.1], [1.9, 2.75], [2.7, 2.8], [2.7, 2.95], [1.5, 2.95], [-4.1, 2.6]], 0.1, -1.2, 0.02);
    k.kotak('kuning', 5.5, 0.12, 2.4, -1.15, 1.15, 0).kotak('kuning', 0.12, 1.75, 2.4, 1.65, 1.15, 0).kotak('kuning', 0.1, 1.2, 2.4, -3.95, 1.35, 0);
    g.add(k.jadi());
    const isi = new Mesh(new SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(2.7, 0.9, 1.1).translate(-1.15, 2.2, 0), tanahBahan);
    isi.castShadow = true;
    g.add(isi);
    pasang(g);
    return { g, isi };
  };
  const jungkits = [jungkit(), jungkit()];
  // pompa beton: lengan empat ruas dari truk ke lantai yang dicor
  const pompaBeton = pasang(new Group());
  pompaBeton.add(sasis(9.6, [3.4, 2.1, -2.2, -3.5]).kotak('putih', 5.6, 0.9, 1.9, -1.4, 1.05, 0).batang('kuning', [2.0, 1.2, 0], [2.0, 3.4, 0], 0.38, 12)
    .batang('kuning', [3.0, 1, 1], [4.2, 0.1, 3.4], 0.1, 6).batang('kuning', [3.0, 1, -1], [4.2, 0.1, -3.4], 0.1, 6).batang('kuning', [-3.6, 1, 1], [-4.6, 0.1, 3.4], 0.1, 6).batang('kuning', [-3.6, 1, -1], [-4.6, 0.1, -3.4], 0.1, 6).jadi());
  pompaBeton.position.set(g0 + gw * 0.55, ground, z1 + 4.2);
  const ruas: Mesh[] = [0, 1, 2, 3].map((i) => {
    const m = new Mesh(new BoxGeometry(1, 0.42 - i * 0.07, 0.36 - i * 0.05).translate(0.5, 0, 0), B.kuning);
    m.castShadow = true;
    return pasang(m);
  });
  const selang = pasang(new Mesh(new CylinderGeometry(0.1, 0.1, 1, 8).translate(0, -0.5, 0), B.karet));
  const rentang2 = (o: Object3D, a: Vector3, b: Vector3) => {
    o.position.copy(a);
    o.scale.x = a.distanceTo(b);
    o.quaternion.setFromUnitVectors(new Vector3(1, 0, 0), b.clone().sub(a).normalize());
  };

  // ------------------------------------------------------------ pompa dewatering
  const dw = rakit();
  for (const [x, z] of [[x0 - tepi - 1.6, z0 - tepi - 1.4], [x1 + tepi + 1.6, z0 - tepi - 1.4], [x1 + tepi + 1.6, z1 + tepi + 1.4], [x0 - tepi - 1.6, z1 + tepi + 1.4]]) {
    const sx = Math.sign(cx - x), sz = Math.sign(cz - z);
    dw.bulat('biru', 1.6, 0.8, 0.9, x, ground + 0.25, z, 0.15).kotak('gelap', 1.8, 0.2, 1.0, x, ground, z);
    dw.batang('biru', [x, ground + 0.7, z], [x + sx * 2.6, ground + 0.9, z + sz * 2.4], 0.11, 8).batang('biru', [x + sx * 2.6, ground + 0.9, z + sz * 2.4], [x + sx * 2.6, dasar + 0.1, z + sz * 2.4], 0.11, 8);
    dw.batang('biru', [x - sx * 0.8, ground + 0.6, z], [x - sx * 0.8, ground + 0.12, TZ1 + 3], 0.1, 8);
  }
  const pompa = pasang(dw.jadi());

  // ------------------------------------------------------------ perancah pipa di keliling gedung (tinggi satuan, dijajar per tingkat)
  const TK = 2; // tinggi satu tingkat perancah
  const tingkat = rakit();
  const e1 = 0.7, e2 = 1.75;
  const sisi: [number, number, number, number, number, number][] = [[g0, z1, g1, z1, 0, 1], [g0, z0, g1, z0, 0, -1], [g0, z0, g0, z1, -1, 0]];
  for (const [ax, az, bx, bz, nx, nz] of sisi) {
    const L = Math.hypot(bx - ax, bz - az), n = Math.round(L / 2.4), ux = (bx - ax) / L, uz = (bz - az) / L;
    const p = (s: number, e: number, y: number): V3 => [ax + ux * s + nx * e, y, az + uz * s + nz * e];
    for (let i = 0; i <= n; i++) {
      const s = (i * L) / n;
      tingkat.batang('galvanis', p(s, e1, 0), p(s, e1, TK), 0.028, 5).batang('galvanis', p(s, e2, 0), p(s, e2, TK), 0.028, 5).batang('galvanis', p(s, e1, TK), p(s, e2, TK), 0.024, 4);
      if (i < n && i % 2 === 0) tingkat.batang('galvanis', p(s, e2, 0), p(s + L / n, e2, TK), 0.02, 4);
    }
    for (const y of [1, TK]) tingkat.batang('galvanis', p(0, e2, y), p(L, e2, y), 0.022, 4);
    tingkat.tambah('kayu', new BoxGeometry(Math.abs(bx - ax) || 0.95, 0.05, Math.abs(bz - az) || 0.95).translate((ax + bx) / 2 + (nx * (e1 + e2)) / 2, 0.03, (az + bz) / 2 + (nz * (e1 + e2)) / 2));
    tingkat.tambah('jaring', new BoxGeometry(Math.abs(bx - ax) || 0.02, TK, Math.abs(bz - az) || 0.02).translate((ax + bx) / 2 + nx * (e2 + 0.06), TK / 2, (az + bz) / 2 + nz * (e2 + 0.06)));
  }
  const contoh = tingkat.jadi();
  const nTk = Math.ceil((top - ground) / TK);
  const perancah = contoh.children.map((c) => {
    const m = new InstancedMesh((c as Mesh).geometry, (c as Mesh).material as Material, nTk);
    for (let i = 0; i < nTk; i++) m.setMatrixAt(i, new Matrix4().makeTranslation(0, ground + i * TK, 0));
    m.castShadow = (c as Mesh).material !== B.jaring;
    return pasang(m);
  });

  // penyangga bekisting di bawah pelat yang dicor
  const px: V3[] = [];
  for (let x = g0 + 1.5; x < g1; x += 2.6) for (let z = z0 + 1.5; z < z1; z += 2.6) px.push([x, 0, z]);
  const penyangga = pasang(new InstancedMesh(new CylinderGeometry(0.035, 0.05, 1, 6).translate(0, 0.5, 0), B.galvanis, px.length));

  // ------------------------------------------------------------ scissor lift
  const scissor = (x: number, z: number) => {
    const g = new Group();
    g.position.set(x, ground, z);
    const k = rakit().bulat('oranye', 2.5, 0.55, 1.15, 0, 0.25, 0, 0.08);
    for (const a of [-0.9, 0.9]) for (const b of [-0.55, 0.55]) roda(k, a, b, 0.28, 0.2);
    g.add(k.jadi());
    const lengan = Array.from({ length: 16 }, () => {
      const m = new Mesh(new BoxGeometry(1, 0.09, 0.05), B.gelap);
      m.castShadow = true;
      g.add(m);
      return m;
    });
    const mj = rakit().kotak('oranye', 2.6, 0.12, 1.2);
    for (const y of [0.55, 1.1]) mj.batang('kuning', [-1.28, y, -0.58], [1.28, y, -0.58], 0.025).batang('kuning', [-1.28, y, 0.58], [1.28, y, 0.58], 0.025).batang('kuning', [-1.28, y, -0.58], [-1.28, y, 0.58], 0.025).batang('kuning', [1.28, y, -0.58], [1.28, y, 0.58], 0.025);
    for (const a of [-1.28, 0, 1.28]) for (const b of [-0.58, 0.58]) mj.batang('kuning', [a, 0, b], [a, 1.1, b], 0.025);
    const meja = mj.jadi();
    g.add(meja);
    pasang(g);
    return { g, lengan, meja };
  };
  const lifts = [scissor(g0 - 3.4, cz - D * 0.2), scissor(g1 + 3.2, cz + D * 0.12), scissor(g0 + gw * 0.7, z0 - 3.4)];

  // ------------------------------------------------------------ pekerja: rompi oranye, helm kuning atau putih
  const orang = (() => {
    const bagian: [string, BufferGeometry][] = [
      ['#2b3440', new CylinderGeometry(0.075, 0.065, 0.8, 7).translate(-0.09, 0.42, 0.05)], ['#2b3440', new CylinderGeometry(0.075, 0.065, 0.8, 7).translate(0.09, 0.42, -0.05)],
      ['#e8601c', new CylinderGeometry(0.2, 0.17, 0.62, 10).scale(1, 1, 0.68).translate(0, 1.12, 0)], ['#e9f06a', new CylinderGeometry(0.203, 0.198, 0.05, 10).scale(1, 1, 0.7).translate(0, 1.1, 0)],
      ['#d9d2c4', new CylinderGeometry(0.05, 0.045, 0.6, 6).rotateX(0.5).translate(-0.25, 1.15, 0.12)], ['#d9d2c4', new CylinderGeometry(0.05, 0.045, 0.6, 6).rotateX(-0.25).translate(0.25, 1.13, -0.05)],
      ['#a8764f', new SphereGeometry(0.115, 10, 8).translate(0, 1.56, 0)], ['#f3c417', new SphereGeometry(0.15, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 1.59, 0)], ['#f3c417', new CylinderGeometry(0.19, 0.19, 0.02, 12).translate(0, 1.6, 0.03)],
      ['#1b1b1b', new BoxGeometry(0.1, 0.09, 0.25).translate(-0.09, 0.04, 0.09)], ['#1b1b1b', new BoxGeometry(0.1, 0.09, 0.25).translate(0.09, 0.04, -0.01)],
    ];
    const c = new Color();
    const list = bagian.map(([w, g0_]) => {
      const g = g0_.index ? g0_.toNonIndexed() : g0_;
      g.deleteAttribute('uv');
      c.set(w);
      const n = g.getAttribute('position').count, a = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) c.toArray(a, i * 3);
      g.setAttribute('color', new BufferAttribute(a, 3));
      return g;
    });
    const m = new InstancedMesh(mergeGeometries(list), new MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), 46);
    m.castShadow = true;
    m.frustumCulled = false;
    return pasang(m);
  })();

  // ------------------------------------------------------------ fasilitas lapangan: direksi keet, gudang, tumpukan material, pagar proyek
  const fk = rakit();
  const kontainer = (b: Bahan, x: number, y: number, z: number, putar = false) => {
    const L = 6.05, H = 2.6, T = 2.44;
    const taruh = (g: BufferGeometry) => (putar ? g.rotateY(Math.PI / 2) : g).translate(x, y, z);
    fk.tambah(b, taruh(new BoxGeometry(L, H, T).translate(0, H / 2, 0)));
    for (let i = 0; i < 22; i++) for (const s of [-1, 1]) fk.tambah(b, taruh(new BoxGeometry(0.13, H - 0.35, 0.06).translate(-L / 2 + 0.25 + i * 0.265, H / 2, s * (T / 2 + 0.02))));
    fk.tambah('gelap', taruh(new BoxGeometry(L + 0.06, 0.13, T + 0.12).translate(0, 0.06, 0)));
    fk.tambah('gelap', taruh(new BoxGeometry(L + 0.06, 0.13, T + 0.12).translate(0, H - 0.05, 0)));
    fk.tambah('kaca', taruh(new BoxGeometry(1.3, 0.95, T + 0.16).translate(1.4, 1.55, 0)));
    fk.tambah('putih', taruh(new BoxGeometry(0.9, 2.05, T + 0.15).translate(-1.3, 1.05, 0)));
  };
  const kx = 58, kz = -46;
  for (let i = 0; i < 3; i++) { kontainer('putih', kx, ground, kz + i * 2.7); kontainer(i === 1 ? 'biru' : 'putih', kx, ground + 2.65, kz + i * 2.7); }
  kontainer('oranye', kx - 9, ground, kz - 1);
  // besi tulangan, pipa, kayu bekisting
  for (let i = 0; i < 40; i++) fk.batang('besi', [44, ground + 0.25 + (i % 5) * 0.06, kz + 9 + (i % 8) * 0.14], [55, ground + 0.25 + (i % 5) * 0.06, kz + 9 + (i % 8) * 0.14], 0.025, 4);
  for (let i = 0; i < 9; i++) fk.batang('beton', [45, ground + 0.35 + (i > 4 ? 0.6 : 0), kz + 12 + (i % 5) * 0.72 + (i > 4 ? 0.36 : 0)], [52, ground + 0.35 + (i > 4 ? 0.6 : 0), kz + 12 + (i % 5) * 0.72 + (i > 4 ? 0.36 : 0)], 0.34, 12);
  for (let i = 0; i < 12; i++) fk.kotak('kayu', 2.44, 0.06, 1.22, 57, ground + i * 0.075, kz + 11 + (i % 2) * 0.05);
  const fasilitas = pasang(fk.jadi());
  const pg = rakit(); // pagar proyek seng
  const seng = (ax: number, az: number, bx: number, bz: number) => {
    const L = Math.hypot(bx - ax, bz - az), n = Math.round(L / 2.4), a = Math.atan2(-(bz - az), bx - ax);
    for (let i = 0; i < n; i++) {
      const q = (i + 0.5) / n, x = ax + (bx - ax) * q, z = az + (bz - az) * q;
      if (az === bz && az < 0 && Math.abs(x - 25) < 5) continue; // gerbang proyek
      pg.tambah(i % 6 < 3 ? 'biru' : 'putih', new BoxGeometry(L / n - 0.03, 2.1, 0.04).rotateY(a).translate(x, ground + 1.05, z));
    }
  };
  seng(-TX + 0.6, TZ0 + 0.8, TX - 0.6, TZ0 + 0.8);
  seng(-TX + 0.6, TZ0 + 0.8, -TX + 0.6, TZ1 - 0.8);
  seng(TX - 0.6, TZ0 + 0.8, TX - 0.6, TZ1 - 0.8);
  seng(-TX + 0.6, TZ1 - 0.8, TX - 0.6, TZ1 - 0.8);
  const pagarProyek = pasang(pg.jadi());

  // ------------------------------------------------------------ site layout dan zona K3 (bisa dinyalakan)
  const layout = pasang(new Group());
  const zona = (geo: BufferGeometry, c: string, opacity: number, y = ground + 0.12) => {
    const o = new Mesh(geo, flat(c, opacity));
    o.rotation.x = -Math.PI / 2;
    o.position.y = y;
    layout.add(o);
    return o;
  };
  zona(new ShapeGeometry(cincin), css('--c-route'), 0.6);
  zona(new ShapeGeometry(persegi(43, kz + 7.5, 60, kz + 16)), css('--c-store'), 0.6);
  zona(new ShapeGeometry(persegi(kx - 13, kz - 3, kx + 4, kz + 7)), css('--c-green'), 0.5);
  zona(new ShapeGeometry(persegi(56, 8, 67, 19)), css('--c-safe'), 0.7);
  const radius = cranes.map((c) => [zona(new RingGeometry(R - 0.5, R + 1, 96), css('--c-orange'), 0.9, ground + 0.15), zona(new RingGeometry(0, R, 96), css('--c-orange'), 0.09, ground + 0.14)].map((o) => {
    o.position.x = c.g.position.x;
    o.position.z = c.g.position.z;
    return o;
  }));
  const bingkai = (d: number) => {
    const s = persegi(x0 - tepi - d, z0 - tepi - d, x1 + tepi + d, z1 + tepi + d);
    s.holes.push(new Path().moveTo(x0 - tepi, -(z0 - tepi)).lineTo(x1 + tepi, -(z0 - tepi)).lineTo(x1 + tepi, -(z1 + tepi)).lineTo(x0 - tepi, -(z1 + tepi)));
    return new ShapeGeometry(s);
  };
  const bahayaGalian = zona(bingkai(3), css('--c-danger'), 0.5, ground + 0.16);
  const bahayaJatuh = zona(bingkai(5), css('--c-danger'), 0.4, ground + 0.16);
  const bahayaRig = rigs.map(() => zona(new RingGeometry(0, 7, 40), css('--c-danger'), 0.35, ground + 0.17));

  const tampil = (o: Object3D, on: boolean) => (o.visible = on);
  const m4 = new Matrix4(), q4 = new Quaternion(), v3 = new Vector3(), satu = new Vector3(1, 1, 1);
  const elevasi = [0, 4.5, 9, 13.2, 17.4, 21.6, 25.8, 29.4]; // muka lantai LT1..atap (m, dari model)
  const halus = (t: number) => t * t * (3 - 2 * t);

  const update = (w: number, time: number, lay: boolean) => {
    const mulaiGali = r.GAL?.[0] ?? 0, selesaiGali = r.GAL?.[1] ?? 0;
    const pgali = progres('GAL', w), gali = Math.min(1, 0.12 + pgali / 0.68); // [Asumsi] muka gali berjalan di depan pekerjaan pile cap
    const terbuka = w >= mulaiGali && w < selesaiGali;
    tampil(tanahMuka, w < (r.TPK?.[1] ?? 1e9));
    tampil(tutup, !terbuka);
    tampil(lantaiGali, terbuka);
    tampil(blok, terbuka && gali < 1);
    blok.position.x = x0 - tepi + (W + 2 * tepi) * gali;
    blok.scale.set(Math.max(0.01, (W + 2 * tepi) * (1 - gali)), ground - dasar, 1);
    tampil(dinding, w >= mulaiGali - 1 && w < selesaiGali);
    tampil(pompa, terbuka);
    tampil(jalanKerja, w >= 3 && w < (r.TPK?.[0] ?? 1e9) + 12);
    tampil(fasilitas, w >= 2 && w < (r.UJI?.[0] ?? 1e9));
    tampil(pagarProyek, w >= 1 && w < (r.UJI?.[0] ?? 1e9) - 14);

    // rig menyapu denah titik demi titik: pindah, lalu mengebor
    const pt = progres('TB', w);
    rigs.forEach(({ g, bor }, i) => {
      const nyala = aktif('TB', w);
      tampil(g, nyala);
      const n = 9, u = pt * 3 * n + i * 13, titikKe = Math.floor(u), sela = halus(Math.min(1, (u - titikKe) * 3));
      const letak = (k: number): [number, number] => { const b = Math.floor(k / n) % 3, a = k % n; return [x0 + 4 + ((b % 2 ? n - 1 - a : a) / (n - 1)) * (W - 12), z0 + 4 + ((b + (i ? 0.5 : 0)) / 3.4) * (D - 6)]; };
      const [ax, az] = letak(titikKe), [bx, bz] = letak(titikKe + 1);
      g.position.set(ax + (bx - ax) * sela, terbuka && x0 - tepi + (W + 2 * tepi) * gali > ax ? dasar : ground, az + (bz - az) * sela);
      g.rotation.y = i ? 0.5 : -0.35;
      bor.rotation.y = time * 3.2;
      bor.position.y = 3 - 2.2 * (0.5 + 0.5 * Math.sin(time * 0.9 + i));
      tampil(bahayaRig[i], lay && nyala);
      bahayaRig[i].position.x = g.position.x;
      bahayaRig[i].position.z = g.position.z;
    });

    // ekskavator di muka gali: gali, putar, tuang
    const menggali = terbuka && gali < 1, urug = aktif('LHN', w);
    ex.forEach((e, i) => {
      tampil(e.g, menggali || (urug && i < 2));
      const f = (time * 0.16 + i * 0.37) % 1;
      const putar = f < 0.4 ? 0 : f < 0.55 ? halus((f - 0.4) / 0.15) : f < 0.75 ? 1 : 1 - halus((f - 0.75) / 0.25);
      const keruk = f < 0.4 ? halus(f / 0.4) : 1;
      if (menggali) e.g.position.set(blok.position.x - 7.5, dasar, z0 + D * (0.18 + i * 0.32));
      else e.g.position.set(-46 + i * 60 + Math.sin(time * 0.1 + i) * 4, ground, 15);
      e.badan.rotation.y = putar * (i % 2 ? -2.0 : 2.0);
      e.lengan.rotation.z = -0.12 - 0.35 * (1 - keruk) + (f > 0.4 ? 0.42 * Math.min(1, (f - 0.4) * 8) * (f > 0.75 ? 1 - (f - 0.75) * 4 : 1) : 0);
      e.siku.rotation.z = -1.0 - keruk * 0.75 + (f > 0.55 && f < 0.75 ? 0.5 : 0);
      e.bucket.rotation.z = -0.4 - keruk * 0.9 + (f > 0.55 && f < 0.8 ? 1.7 : 0);
    });

    // tower crane: putar ke titik angkat, naikkan muatan, putar ke titik pasang
    const tc = aktif('TC', w), fas = aktif('FAS', w);
    const str = ['STR1', 'STR2', 'STR3', 'STR4', 'STR5', 'STR6', 'STR7'].findIndex((k) => aktif(k, w));
    cranes.forEach((c, i) => {
      tampil(c.g, tc);
      const f = (time * 0.055 + c.phase * 0.2) % 1, siklus = Math.floor(time * 0.055 + c.phase * 0.2);
      const maju = f < 0.12 ? 0 : f < 0.45 ? halus((f - 0.12) / 0.33) : f < 0.62 ? 1 : 1 - halus((f - 0.62) / 0.38);
      const arah0 = i ? 0.25 : -0.35, ayun = i ? -1.75 - (siklus % 3) * 0.35 : 1.45 + (siklus % 3) * 0.4;
      c.atas.rotation.y = arah0 + ayun * maju;
      const jarak = R * (0.86 - 0.42 * maju * (0.6 + 0.4 * ((siklus * 7) % 5) / 5));
      const lantaiKerja = ground + (str >= 0 ? elevasi[Math.min(7, str + 1)] : top * progres('FAS', w));
      const bawah = tinggiTC - 6, atasLantai = Math.max(5, tinggiTC + ground - lantaiKerja - 7);
      const turun = f < 0.12 ? bawah : f < 0.3 ? bawah + (atasLantai - 3 - bawah) * halus((f - 0.12) / 0.18) : f < 0.5 ? atasLantai - 3 : f < 0.62 ? atasLantai : f < 0.8 ? atasLantai - 3 : atasLantai - 3 + (bawah - atasLantai + 3) * halus((f - 0.8) / 0.2);
      c.troli.position.x = jarak;
      c.tali.scale.y = turun;
      c.kait.position.y = 1.4 - turun;
      c.kait.rotation.y = -c.atas.rotation.y + 0.3 * Math.sin(time * 0.4);
      c.muatan.forEach((m, k) => tampil(m, f < 0.6 && k === (str >= 0 ? siklus % 2 : 2)));
      radius[i].forEach((o) => tampil(o, lay && tc));
    });

    // perancah naik satu tingkat di atas lantai kerja, dilepas dari atas saat fasad selesai
    const lantaiAtas = str >= 0 ? elevasi[Math.min(7, str + 1)] + 1.2 : 0;
    const pf = progres('FAS', w);
    const setinggi = str >= 0 ? lantaiAtas : w >= (r.STR7?.[1] ?? 1e9) && w < (r.FAS?.[1] ?? 0) ? (top - ground) * (1 - Math.max(0, pf - 0.45) / 0.55) : 0;
    const n = Math.min(nTk, Math.ceil(setinggi / TK));
    perancah.forEach((m) => { m.count = n; m.visible = n > 0; });

    // penyangga pelat
    const adaPelat = str >= 0 && str < 6;
    tampil(penyangga, adaPelat);
    if (adaPelat && penyangga.userData.str !== str) {
      penyangga.userData.str = str;
      const h = elevasi[str + 1] - elevasi[str] - 0.35;
      px.forEach(([x, , z], i) => penyangga.setMatrixAt(i, m4.compose(v3.set(x, elevasi[str], z), q4.identity(), new Vector3(1, h, 1))));
      penyangga.instanceMatrix.needsUpdate = true;
    }

    // truk
    const cor = str >= 0 || (terbuka && gali >= 0.9) || aktif('TB', w);
    mixers.forEach((t, i) => {
      tampil(t.g, cor);
      const [x, z, rot] = diJalur(time * 5 + i * keliling * 0.5);
      t.g.position.set(x, ground + 0.03, z);
      t.g.rotation.y = rot;
      t.drum.rotation.y = -time * 1.8;
    });
    jungkits.forEach((t, i) => {
      tampil(t.g, menggali || urug);
      const s = time * 6 + (i * 0.5 + 0.25) * keliling;
      const [x, z, rot] = diJalur(s);
      t.g.position.set(x, ground + 0.03, z);
      t.g.rotation.y = rot;
      tampil(t.isi, Math.floor(s / keliling) % 2 === 0);
    });

    // pompa beton menyapu pelat
    const memompa = str >= 0;
    tampil(pompaBeton, memompa);
    [...ruas, selang].forEach((o) => tampil(o, memompa));
    if (memompa) {
      const y = elevasi[Math.min(7, str + 1)] + 1.3;
      const a = new Vector3(pompaBeton.position.x + 2, ground + 3.4, pompaBeton.position.z);
      const ujung = new Vector3(a.x + Math.sin(time * 0.23) * gw * 0.24, y, cz + D * 0.12 + Math.cos(time * 0.31) * D * 0.22);
      const puncak = Math.max(y + 5, 12);
      const p1 = new Vector3(a.x, puncak * 0.62 + 1, a.z + 1), p2 = new Vector3(a.x + (ujung.x - a.x) * 0.35, puncak, a.z + (ujung.z - a.z) * 0.35), p3 = new Vector3(a.x + (ujung.x - a.x) * 0.72, y + 3.6, a.z + (ujung.z - a.z) * 0.72), p4 = new Vector3(ujung.x, y + 2.1, ujung.z);
      [[a, p1], [p1, p2], [p2, p3], [p3, p4]].forEach(([s, e], i) => rentang2(ruas[i], s, e));
      selang.position.copy(p4);
      selang.scale.y = p4.y - y + 0.8;
    }

    // scissor lift
    const angkat = fas || aktif('ARS', w);
    lifts.forEach((l, i) => {
      tampil(l.g, angkat);
      const h = 2 + 5.5 * (0.5 + 0.5 * Math.sin(time * 0.35 + i * 1.7)), t = h / 4, L = Math.sqrt(Math.max(0.2, 2.3 ** 2 - t * t));
      l.meja.position.y = 0.8 + h;
      l.lengan.forEach((m, k) => {
        const lapis = k >> 2, s = k & 1 ? 1 : -1;
        m.position.set(0, 0.8 + t * (lapis + 0.5), k & 2 ? 0.45 : -0.45);
        m.scale.x = 2.3;
        m.rotation.z = s * Math.atan2(t, L);
      });
    });

    // pekerja: sebagian di tanah, sebagian di lantai kerja
    const ramai = w < 1 ? 0 : w >= (r.UJI?.[1] ?? 98) ? 0 : w >= (r.UJI?.[0] ?? 90) ? 10 : 46;
    orang.count = ramai;
    for (let i = 0; i < ramai; i++) {
      const a = (i * 0.618) % 1, b = (i * 0.414 + 0.13) % 1, jalan = Math.sin(time * 0.25 + i * 2.1) * 2.2;
      let x: number, y = ground, z: number;
      if (i < 20 && str >= 0) { x = g0 + 2 + a * (gw - 4) + jalan; z = z0 + 2 + b * (D - 4); y = str < 6 ? elevasi[str + 1] : elevasi[6]; }
      else if (i < 20 && terbuka) { x = x0 + 2 + a * Math.max(2, (W + 2 * tepi) * gali - 12) + jalan * 0.4; z = z0 + 2 + b * (D - 4); y = dasar; }
      else if (i < 20 && n > 0) { const lt = Math.floor(b * n); x = g0 + 2 + a * (gw - 4) + jalan; z = i % 2 ? z1 + 1.2 : z0 - 1.2; y = ground + lt * TK + 0.06; }
      else { const s = a * keliling, [jx, jz] = titik(s), luarX = jx > cx ? 1 : -1; x = jx + luarX * 2.8 * (Math.abs(jx - cx) > W * 0.4 ? 1 : 0) + jalan * 0.5; z = jz + (jz > cz ? 3 : -3.6) * (Math.abs(jx - cx) > W * 0.4 ? 0.4 : 1); }
      q4.setFromAxisAngle(NAIK, i * 1.7 + Math.cos(time * 0.25 + i * 2.1) * 1.2);
      orang.setMatrixAt(i, m4.compose(v3.set(x, y + Math.abs(Math.sin(time * 3 + i)) * 0.02, z), q4, satu));
    }
    orang.instanceMatrix.needsUpdate = true;

    tampil(layout, lay);
    tampil(bahayaGalian, lay && terbuka);
    tampil(bahayaJatuh, lay && (str >= 0 || fas));
  };
  return { root, update };
}
