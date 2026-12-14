// Alat lapangan dan site layout prosedural untuk tab Jadwal 4D (Three.js murni, tanpa aset berlisensi).
// Letak, ukuran, dan zona adalah [Asumsi BIM Studio P3] untuk visualisasi, bukan rencana lapangan studi kasus.
import {
  Box3, BoxGeometry, BufferGeometry, Color, CylinderGeometry, DoubleSide, Float32BufferAttribute, Group, LineBasicMaterial,
  LineSegments, Mesh, MeshBasicMaterial, MeshLambertMaterial, Object3D, Path, RingGeometry, Shape, ShapeGeometry,
} from 'three';

/** Rentang minggu tiap kegiatan yang memicu alat (dari jadwal.json). */
export type Rentang = Record<string, [number, number]>;

export interface Lapangan {
  root: Group;
  update(week: number, time: number, layout: boolean): void;
}

const css = (n: string) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();

export function buatLapangan(box: Box3, ground: number, basement: number, r: Rentang): Lapangan {
  const root = new Group();
  const lam = (c: string, opacity = 1) => new MeshLambertMaterial({
    color: new Color(c), transparent: opacity < 1, opacity, depthWrite: opacity === 1, side: DoubleSide,
  });
  const flat = (c: string, opacity: number) => new MeshBasicMaterial({
    color: new Color(c), transparent: true, opacity, depthWrite: false, side: DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  });
  const kuning = lam(css('--c-equip'));
  const gelap = lam(css('--c-ink'));
  const putih = lam('#f7f7f2');
  const garisKuning = new LineBasicMaterial({ color: css('--c-equip-ink') });
  const garisPerancah = new LineBasicMaterial({ color: css('--c-muted'), transparent: true, opacity: 0.7 });

  const kotak = (w: number, h: number, d: number, m: MeshLambertMaterial, x = 0, y = 0, z = 0) => {
    const o = new Mesh(new BoxGeometry(w, h, d), m);
    o.position.set(x, y + h / 2, z);
    return o;
  };
  const silinder = (rad: number, h: number, m: MeshLambertMaterial) => new Mesh(new CylinderGeometry(rad, rad, h, 14), m);
  const garis = (pts: number[], m: LineBasicMaterial) => {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(pts, 3));
    return new LineSegments(g, m);
  };
  const aktif = (k: string, w: number) => !!r[k] && w >= r[k][0] && w < r[k][1];
  const progres = (k: string, w: number) => (r[k] ? Math.min(1, Math.max(0, (w - r[k][0]) / (r[k][1] - r[k][0]))) : 0);

  const x0 = box.min.x, x1 = box.max.x, z0 = box.min.z, z1 = box.max.z;
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const W = x1 - x0, D = z1 - z0;
  const top = box.max.y;

  // --- tanah: muka tanah dengan lubang galian, dan volume tanah yang digali (basement hanya berisi pondasi di model)
  const tepi = 2;
  const muka = new Shape().moveTo(x0 - 40, -(z0 - 40)).lineTo(x1 + 40, -(z0 - 40)).lineTo(x1 + 40, -(z1 + 40)).lineTo(x0 - 40, -(z1 + 40));
  muka.holes.push(new Path().moveTo(x0 - tepi, -(z0 - tepi)).lineTo(x1 + tepi, -(z0 - tepi)).lineTo(x1 + tepi, -(z1 + tepi)).lineTo(x0 - tepi, -(z1 + tepi)));
  const tanahMuka = new Mesh(new ShapeGeometry(muka), lam(css('--c-ground')));
  tanahMuka.rotation.x = -Math.PI / 2;
  tanahMuka.position.y = ground - 0.06;
  root.add(tanahMuka);
  const dasar = basement - 1.2; // [Asumsi] dasar galian di bawah muka basement (pile cap)
  const tanah = kotak(W + 2 * tepi, 1, D + 2 * tepi, lam('#a88b5f', 0.72), cx, 0, cz);
  root.add(tanah);
  const dinding = new Group(); // turap/dinding penahan sementara
  for (const [w, d, x, z] of [[W + 2 * tepi, 0.4, cx, z0 - tepi], [W + 2 * tepi, 0.4, cx, z1 + tepi], [0.4, D + 2 * tepi, x0 - tepi, cz], [0.4, D + 2 * tepi, x1 + tepi, cz]]) {
    dinding.add(kotak(w, ground - dasar + 0.8, d, gelap, x, dasar, z));
  }
  root.add(dinding);

  // --- jalur truk (cincin di luar bangunan), dipakai truk walau layout dimatikan
  const off = 9;
  const jalur: [number, number][] = [[x0 - off, z0 - off], [x1 + off, z0 - off], [x1 + off, z1 + off], [x0 - off, z1 + off]];
  const keliling = 2 * (W + D + 4 * off);
  const diJalur = (s: number): [number, number, number] => {
    let d = ((s % keliling) + keliling) % keliling;
    for (let i = 0; i < 4; i++) {
      const [ax, az] = jalur[i];
      const [bx, bz] = jalur[(i + 1) % 4];
      const len = Math.hypot(bx - ax, bz - az);
      if (d <= len) return [ax + ((bx - ax) * d) / len, az + ((bz - az) * d) / len, Math.atan2(-(bz - az), bx - ax)];
      d -= len;
    }
    return [jalur[0][0], jalur[0][1], 0];
  };

  // --- tower crane: tiang rangka, jib berputar, kait
  const tinggiTC = top + 12;
  const R = Math.max(W, D) * 0.62; // [Asumsi] jangkauan jib
  const rangka = (h: number, s: number) => {
    const p: number[] = [];
    const q = s / 2;
    const sudut = [[-q, -q], [q, -q], [q, q], [-q, q]];
    for (const [a, b] of sudut) p.push(a, 0, b, a, h, b);
    for (let y = 0; y <= h; y += s) {
      for (let i = 0; i < 4; i++) {
        const [a, b] = sudut[i];
        const [c, d] = sudut[(i + 1) % 4];
        p.push(a, y, b, c, y, d);
        if (y + s <= h) p.push(a, y, b, c, y + s, d);
      }
    }
    return garis(p, garisKuning);
  };
  const jibRangka = (len: number, s: number) => {
    const p: number[] = [];
    for (let x = 0; x < len; x += s) {
      p.push(x, 0, -s / 2, x + s, 0, -s / 2, x, 0, s / 2, x + s, 0, s / 2, x, 0, -s / 2, x + s, s, 0, x, 0, s / 2, x + s, s, 0, x, s, 0, x + s, s, 0);
    }
    return garis(p, garisKuning);
  };
  const crane = (x: number, z: number, phase: number) => {
    const g = new Group();
    g.position.set(x, ground, z);
    g.add(kotak(4, 1, 4, gelap));
    g.add(rangka(tinggiTC, 1.6));
    const atas = new Group();
    atas.position.y = tinggiTC;
    atas.add(kotak(2.2, 2, 2.2, kuning, 0, 0, 0));
    atas.add(kotak(1.6, 1.4, 1.4, putih, 1.2, 0.3, 1.4)); // kabin
    const jib = jibRangka(R, 1.4);
    jib.position.y = 1;
    atas.add(jib);
    const kontra = jibRangka(R * 0.3, 1.4);
    kontra.rotation.y = Math.PI;
    kontra.position.y = 1;
    atas.add(kontra, kotak(3, 2.2, 2.4, gelap, -R * 0.26, -0.4, 0));
    const troli = new Group();
    const tali = garis([0, 0, 0, 0, -1, 0], garisKuning);
    const kait = kotak(1.2, 1, 1.2, kuning, 0, -1, 0);
    troli.add(kotak(1.4, 0.5, 1.4, gelap, 0, 0.5, 0), tali, kait);
    atas.add(troli);
    g.add(atas);
    root.add(g);
    return { g, atas, troli, tali, kait, phase };
  };
  const cranes = [crane(x0 + W * 0.3, z1 + 6, 0), crane(x0 + W * 0.75, z0 - 6, 2.1)];

  // --- rig tiang bor (2 rig)
  const rig = () => {
    const g = new Group();
    g.add(kotak(5, 1.2, 3.2, gelap), kotak(3.4, 1.8, 2.6, kuning, -0.4, 1.2, 0), kotak(0.8, 20, 0.8, kuning, 2.2, 1.2, 0));
    g.add(kotak(0.3, 18, 0.3, gelap, 2.9, 1.5, 0)); // kelly bar
    root.add(g);
    return g;
  };
  const rigs = [rig(), rig()];

  // --- ekskavator
  const ekskavator = () => {
    const g = new Group();
    g.add(kotak(4.6, 0.9, 0.8, gelap, 0, 0, -1.3), kotak(4.6, 0.9, 0.8, gelap, 0, 0, 1.3));
    const badan = new Group();
    badan.position.y = 0.9;
    badan.add(kotak(3.6, 1.4, 2.8, kuning, -0.3), kotak(1.3, 1.5, 1.2, putih, 0.8, 1.4, 0.7));
    const lengan = new Group();
    lengan.position.set(1.3, 1.6, -0.4);
    const boom = kotak(4.2, 0.5, 0.5, kuning, 2.1, -0.25, 0);
    boom.position.set(2.1, 0, 0);
    const siku = new Group();
    siku.position.x = 4.2;
    const stick = kotak(3, 0.4, 0.4, kuning);
    stick.position.set(1.5, 0, 0);
    const bucket = kotak(1, 1, 1.2, gelap);
    bucket.position.set(3, -0.4, 0);
    siku.add(stick, bucket);
    lengan.add(boom, siku);
    badan.add(lengan);
    g.add(badan);
    root.add(g);
    return { g, badan, lengan, siku };
  };
  const ex = [ekskavator(), ekskavator()];

  // --- pompa dewatering di sudut galian + pipa buang
  const pompa = new Group();
  const air = lam(css('--c-water'));
  for (const [x, z] of [[x0 - tepi - 2.5, z0 - tepi - 2.5], [x1 + tepi + 2.5, z0 - tepi - 2.5], [x1 + tepi + 2.5, z1 + tepi + 2.5], [x0 - tepi - 2.5, z1 + tepi + 2.5]]) {
    pompa.add(kotak(1.6, 1.1, 1.1, air, x, ground, z));
    const pipa = silinder(0.18, ground - dasar + 1.2, air);
    pipa.position.set(x + Math.sign(cx - x) * 2.2, (ground + dasar) / 2 + 0.5, z + Math.sign(cz - z) * 2.2);
    pompa.add(pipa);
  }
  root.add(pompa);

  // --- truk mixer: drum berputar, berjalan di jalur truk
  const truk = () => {
    const g = new Group();
    g.add(kotak(7, 0.8, 2.3, gelap, 0, 0.5), kotak(1.8, 2, 2.3, putih, 2.7, 1.3));
    const drum = new Mesh(new CylinderGeometry(0.9, 1.2, 4, 10), kuning);
    drum.rotation.z = Math.PI / 2 - 0.25;
    drum.position.set(-1, 2.6, 0);
    g.add(drum);
    root.add(g);
    return { g, drum };
  };
  const truks = [truk(), truk()];

  // --- perancah dan bekisting di lantai yang dicor; perancah fasad
  const cangkang = (s: number) => { // kerangka satuan (tinggi 1) di keliling bangunan
    const p: number[] = [];
    const e = 1.2;
    const rect = [[x0 - e, z0 - e], [x1 + e, z0 - e], [x1 + e, z1 + e], [x0 - e, z1 + e]];
    for (let i = 0; i < 4; i++) {
      const [ax, az] = rect[i];
      const [bx, bz] = rect[(i + 1) % 4];
      const len = Math.hypot(bx - ax, bz - az);
      const n = Math.max(1, Math.round(len / s));
      for (let k = 0; k < n; k++) {
        const x = ax + ((bx - ax) * k) / n, z = az + ((bz - az) * k) / n;
        const xn = ax + ((bx - ax) * (k + 1)) / n, zn = az + ((bz - az) * (k + 1)) / n;
        p.push(x, 0, z, x, 1, z);
        for (const y of [0, 0.5, 1]) p.push(x, y, z, xn, y, zn);
        p.push(x, 0, z, xn, 0.5, zn, x, 0.5, z, xn, 1, zn);
      }
    }
    return garis(p, garisPerancah);
  };
  const perancah = cangkang(2.5);
  const perancahFasad = cangkang(2.5);
  const papan = kotak(W, 0.12, D, lam('#c98a4b', 0.55), cx, 0, cz); // bekisting pelat
  root.add(perancah, perancahFasad, papan);

  // --- scissor lift (2 unit) di sisi fasad
  const scissor = (x: number, z: number) => {
    const g = new Group();
    g.position.set(x, ground, z);
    g.add(kotak(2.4, 0.6, 1.2, kuning));
    const lengan = garis(new Array(48).fill(0), garisKuning);
    const meja = kotak(2.6, 0.15, 1.3, kuning);
    const pagar = garis([-1.3, 0, -0.65, 1.3, 0, -0.65, 1.3, 0, -0.65, 1.3, 0, 0.65, 1.3, 0, 0.65, -1.3, 0, 0.65, -1.3, 0, 0.65, -1.3, 0, -0.65], garisKuning);
    g.add(lengan, meja, pagar);
    root.add(g);
    return { g, lengan, meja, pagar };
  };
  const lifts = [scissor(x0 - 3.5, cz - D * 0.2), scissor(x1 + 3.5, cz + D * 0.15)];

  // --- site layout dan zona K3 (bisa dinyalakan)
  const layout = new Group();
  const lantaiDatar = (geo: BufferGeometry, c: string, opacity: number, y = ground + 0.05) => {
    const o = new Mesh(geo, flat(c, opacity));
    o.rotation.x = -Math.PI / 2;
    o.position.y = y;
    layout.add(o);
    return o;
  };
  const cincin = new Shape().moveTo(x0 - off - 2, -(z0 - off - 2)).lineTo(x1 + off + 2, -(z0 - off - 2)).lineTo(x1 + off + 2, -(z1 + off + 2)).lineTo(x0 - off - 2, -(z1 + off + 2));
  cincin.holes.push(new Path().moveTo(x0 - off + 2, -(z0 - off + 2)).lineTo(x1 + off - 2, -(z0 - off + 2)).lineTo(x1 + off - 2, -(z1 + off - 2)).lineTo(x0 - off + 2, -(z1 + off - 2)));
  lantaiDatar(new ShapeGeometry(cincin), css('--c-route'), 0.55);
  const gudang = kotak(14, 4, 8, lam(css('--c-store')), x0 - off - 14, ground, z0 + 6);
  const keet = kotak(10, 3, 6, lam(css('--c-green')), x0 - off - 14, ground, z0 + 18);
  const kumpul = lantaiDatar(new ShapeGeometry(new Shape().moveTo(0, 0).lineTo(10, 0).lineTo(10, 10).lineTo(0, 10)), css('--c-safe'), 0.6);
  kumpul.position.set(x0 - off - 19, ground + 0.05, z1 + 4);
  layout.add(gudang, keet);
  const radius = cranes.map((c) => {
    const o = lantaiDatar(new RingGeometry(R - 0.5, R, 96), css('--c-orange'), 0.9, ground + 0.08);
    const isi = lantaiDatar(new RingGeometry(0, R, 96), css('--c-orange'), 0.07, ground + 0.07);
    o.position.x = isi.position.x = c.g.position.x;
    o.position.z = isi.position.z = c.g.position.z;
    return [o, isi];
  });
  const bahayaGalian = lantaiDatar(new ShapeGeometry((() => {
    const s = new Shape().moveTo(x0 - tepi - 4, -(z0 - tepi - 4)).lineTo(x1 + tepi + 4, -(z0 - tepi - 4)).lineTo(x1 + tepi + 4, -(z1 + tepi + 4)).lineTo(x0 - tepi - 4, -(z1 + tepi + 4));
    s.holes.push(new Path().moveTo(x0 - tepi, -(z0 - tepi)).lineTo(x1 + tepi, -(z0 - tepi)).lineTo(x1 + tepi, -(z1 + tepi)).lineTo(x0 - tepi, -(z1 + tepi)));
    return s;
  })()), css('--c-danger'), 0.45, ground + 0.09);
  const bahayaJatuh = bahayaGalian.clone(); // zona jatuhan benda di keliling lantai yang dikerjakan
  layout.add(bahayaJatuh);
  bahayaJatuh.scale.set(1.25, 1.25, 1); // diskalakan dari titik asal: geser balik supaya tetap di pusat bangunan
  bahayaJatuh.position.set(cx - cx * 1.25, ground + 0.11, cz - cz * 1.25);
  const bahayaRig = rigs.map(() => lantaiDatar(new RingGeometry(0, 7, 40), css('--c-danger'), 0.35, ground + 0.1));
  root.add(layout);

  const tampil = (o: Object3D, on: boolean) => (o.visible = on);

  const update = (w: number, time: number, lay: boolean) => {
    // tanah dan galian
    const pg = progres('GAL', w);
    const sebelum = w < (r.GAL?.[0] ?? 0);
    const sisa = sebelum ? 1 : 1 - pg;
    tampil(tanah, sisa > 0.001);
    const puncak = dasar + (ground - dasar) * sisa;
    tanah.scale.y = Math.max(0.001, puncak - dasar);
    tanah.position.y = dasar + (puncak - dasar) / 2;
    tampil(dinding, w >= (r.GAL?.[0] ?? 0) && w < (r.STR2?.[0] ?? 0));
    tampil(pompa, aktif('GAL', w) || aktif('STR1', w));

    // rig tiang bor menyapu denah
    const pt = progres('TB', w);
    rigs.forEach((g, i) => {
      tampil(g, aktif('TB', w));
      const lajur = (pt * 6 + i * 3) % 6;
      g.position.set(x0 + 3 + ((lajur % 1) * (W - 6)), ground, z0 + ((Math.floor(lajur) + 0.5) / 6) * D);
      g.rotation.y = Math.floor(lajur) % 2 ? Math.PI : 0;
      tampil(bahayaRig[i], lay && aktif('TB', w));
      bahayaRig[i].position.x = g.position.x;
      bahayaRig[i].position.z = g.position.z;
    });

    // ekskavator di atas muka tanah galian
    ex.forEach((e, i) => {
      tampil(e.g, aktif('GAL', w));
      const s = (pg * 2 + i * 0.5) % 1;
      e.g.position.set(x0 + 4 + s * (W - 8), Math.max(dasar, puncak), cz + (i ? D * 0.25 : -D * 0.25));
      e.badan.rotation.y = Math.sin(time * 0.9 + i) * 0.9;
      e.lengan.rotation.z = 0.35 + Math.sin(time * 1.7 + i) * 0.25;
      e.siku.rotation.z = -1.3 + Math.sin(time * 1.7 + i + 0.8) * 0.35;
    });

    // tower crane
    const tc = aktif('TC', w);
    cranes.forEach((c, i) => {
      tampil(c.g, tc);
      c.atas.rotation.y = time * 0.25 + c.phase;
      const jarak = R * (0.35 + 0.3 * (0.5 + 0.5 * Math.sin(time * 0.6 + c.phase)));
      const turun = 6 + 8 * (0.5 + 0.5 * Math.sin(time * 0.8 + c.phase));
      c.troli.position.set(jarak, 0.4, 0);
      c.tali.scale.y = turun;
      c.kait.position.y = -turun - 1;
      radius[i].forEach((o) => tampil(o, lay && tc));
    });

    // pekerjaan struktur: perancah + bekisting di lantai yang sedang dicor, truk mixer
    const str = ['STR1', 'STR2', 'STR3', 'STR4', 'STR5', 'STR6', 'STR7'].findIndex((k) => aktif(k, w));
    const tinggi = (top - ground) / 7;
    tampil(perancah, str >= 0);
    tampil(papan, str >= 0 && str < 6);
    if (str >= 0) {
      const lantaiY = ground + str * tinggi;
      perancah.position.y = lantaiY;
      perancah.scale.y = tinggi + 1.2;
      papan.position.y = lantaiY + tinggi - 0.3;
    }
    const cor = str >= 0 || aktif('GAL', w) || aktif('TB', w);
    truks.forEach((t, i) => {
      tampil(t.g, cor);
      const [x, z, rot] = diJalur(time * 6 + i * keliling * 0.5);
      t.g.position.set(x, ground, z);
      t.g.rotation.y = rot;
      t.drum.rotation.y = time * 3;
    });

    // fasad: perancah naik mengikuti progres; scissor lift untuk fasad dan arsitektur
    const fas = aktif('FAS', w);
    tampil(perancahFasad, fas);
    perancahFasad.position.y = ground;
    perancahFasad.scale.y = Math.max(2, (top - ground) * progres('FAS', w));
    const angkat = fas || aktif('ARS', w);
    lifts.forEach((l, i) => {
      tampil(l.g, angkat);
      const h = 2 + 5 * (0.5 + 0.5 * Math.sin(time * 0.7 + i * 1.7));
      l.meja.position.y = 0.6 + h;
      l.pagar.position.y = 1.6 + h;
      const pos = l.lengan.geometry.getAttribute('position') as Float32BufferAttribute;
      let j = 0;
      for (let k = 0; k < 4; k++) {
        const ya = 0.6 + (h * k) / 4, yb = 0.6 + (h * (k + 1)) / 4;
        for (const z of [-0.5, 0.5]) for (const v of [-1, ya, z, 1, yb, z, 1, ya, z, -1, yb, z]) pos.array[j++] = v;
      }
      pos.needsUpdate = true;
      l.lengan.geometry.computeBoundingSphere();
    });

    // layout: zona bahaya galian dan jatuhan benda sesuai fase
    tampil(layout, lay);
    tampil(bahayaGalian, lay && w >= (r.GAL?.[0] ?? 0) && w < (r.STR2?.[0] ?? 0));
    tampil(bahayaJatuh, lay && (str >= 0 || fas));
  };

  return { root, update };
}
