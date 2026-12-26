import {
  Box3, Box3Helper, BufferAttribute, BufferGeometry, Color, DoubleSide, EdgesGeometry, HemisphereLight, LineBasicMaterial, LineSegments, Material, MathUtils, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, Object3D, PerspectiveCamera, Plane, PointLight, Raycaster, Vector2, Vector3, WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { asetStudio } from './aset';
import { t } from './i18n';
import { buatStudio, type RentangEl, type Suasana } from './studio';

export type Group = 'struktur' | 'arsitektur' | 'mep';
export type ViewName = 'iso' | 'top' | 'front';
export type Axis = 'x' | 'y' | 'z';

export interface Pin { label: string; title: string; point: [number, number, number]; level: number }

export interface Viewer {
  showLevel(level: number | null): void;
  showGroup(group: Group, on: boolean): void;
  showSite(on: boolean): void;
  showPins(on: boolean): void;
  setPins(pins: (Pin | null)[]): void;
  setCut(axis: Axis | null, ratio: number): void;
  view(name: ViewName): void;
  /** Arahkan kamera ke satu titik (koordinat glTF) tanpa mengubah sudut pandang. */
  focus(point: [number, number, number], zoom?: number, geserKiriPx?: number): void;
  clearSelection(): void;
  /** Sorot sekumpulan elemen (GlobalId); yang lain jadi bayangan. null = kembali normal. */
  highlight(ids: string[] | null): void;
  reset(): void;
  onPick: (id: string | null) => void;
  dispose(): void;
  // --- 4D (tab Jadwal) ---
  /** Selesai saat model.glb dimuat. */
  ready: Promise<void>;
  /** Semua elemen glb beserta titik tengahnya (koordinat glTF); kosong sebelum ready. */
  elements(): Elemen3D[];
  /** Kotak bangunan (pondasi, struktur, arsitektur, fasad). */
  bounds(): Box3;
  /** Minggu mulai dan selesai per elemen; animasi pasang (tulangan, bekisting, cor) mengikuti minggu(). null = model jadi. */
  jadwal(rencana: Map<string, [number, number]> | null): void;
  minggu(w: number): void;
  suasana(s: Suasana): void;
  /** Letakkan kamera langsung (kamera otomatis 4D dan video). */
  kamera(pos: [number, number, number], target: [number, number, number]): void;
  /** Dipanggil saat pengguna menggeser atau memperbesar sendiri. */
  onGerak: () => void;
  bahan(n: string, warna?: string): MeshStandardMaterial;
  /** Tambah objek bantu (alat, site layout); geometri dan materialnya dibuang bersama penampil. */
  add(obj: Object3D): void;
  redraw(cepat?: boolean): void;
  // --- alat BIM (tab Model dan Koordinasi) ---
  /** Muat model MEP 7.9 (sekali); selesai saat sudah tampil. */
  muatMep(): Promise<void>;
  showSystem(kode: string, on: boolean): void;
  /** Sembunyikan elemen satu per satu: false = tidak tampil. null = semua tampil. */
  saring(tampil: ((id: string) => boolean) | null): void;
  /** Warna per elemen (#rrggbb); null = bahan asli. */
  warnai(warna: ((id: string) => string) | null): void;
  /** Selain MEP dibuat tembus pandang. */
  tembus(on: boolean): void;
  /** Kotak potong, pecahan 0..1 dari kotak bangunan [min, maks] per sumbu glTF. */
  setBox(b: Record<Axis, [number, number]> | null): void;
  /** Jarak urai antar-lantai (m). */
  urai(jarak: number): void;
  /** Mode ukur: klik dua titik; hasil terakhir dilaporkan (m). */
  ukur(on: boolean, hasil?: (u: Ukuran | null) => void): void;
  jalan(o: Jalan | null): void;
  /** Tekan (true) atau lepas arah jalan, untuk tombol layar sentuh. */
  langkah(arah: 'maju' | 'mundur' | 'kiri' | 'kanan', on: boolean): void;
  foto(): Promise<Blob>;
  /** Pilih elemen menurut GlobalId dan arahkan kamera; false bila tidak ada di model yang dimuat. */
  pilih(id: string, geserKiriPx?: number): boolean;
  posisi(): { pos: [number, number, number]; target: [number, number, number] };
  /** Kotak transparan penanda ruang (koordinat glTF); null = hapus. */
  tandaRuang(b: Box3 | null): void;
}
export interface Ukuran { jarak: number; datar: number; tegak: number }
export interface Jalan { mulai: [number, number, number]; arah?: number; halang?: (x: number, z: number, y: number) => boolean; gerak?: (x: number, y: number, z: number) => void }

export interface Elemen3D { id: string; level: number; kategori: string; center: [number, number, number] }

// Kategori glb yang ikut tiap tombol filter; tapak selalu tampil, konteks (mobil, pohon) punya tombol sendiri.
const KELOMPOK: Record<Group, string[]> = { struktur: ['struktur', 'pondasi'], arsitektur: ['arsitektur', 'fasad'], mep: ['mep'] };
const ARAH: Record<ViewName, [number, number, number]> = {
  iso: [-0.72, 0.36, 0.86],
  top: [0, 1, 0.001],
  front: [0, 0.05, 1],
};

type Rentang = RentangEl;
const FOV = 32;

export function createViewer(host: HTMLElement, interactive: boolean, label: string): Viewer {
  const css = getComputedStyle(document.documentElement);
  const color = (name: string) => css.getPropertyValue(name).trim();
  // HP dan layar sentuh kecil memakai mutu hemat: tanpa cermin sungai dan oklusi ambien
  const hemat = matchMedia('(pointer: coarse)').matches || Math.min(screen.width, screen.height) < 700 || (navigator.hardwareConcurrency ?? 8) < 6;

  const renderer = new WebGLRenderer({ antialias: hemat, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.localClippingEnabled = true;
  renderer.domElement.setAttribute('role', 'img');
  renderer.domElement.setAttribute('aria-label', label);
  host.prepend(renderer.domElement);
  host.setAttribute('aria-busy', 'true');
  const pinLayer = document.createElement('div');
  pinLayer.className = 'pins';
  host.append(pinLayer);

  const planes: Plane[] = []; const TINGGI_MATA = 1.6; // bidang potong, dipakai bersama semua material model
  const studio = buatStudio(renderer, asetStudio, hemat ? 'hemat' : 'tinggi', planes);
  const { scene, meshes } = studio;

  const trash: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(x: T) => (trash.push(x), x);
  const pilihIsi = keep(new MeshStandardMaterial({
    color: color('--c-orange'), emissive: color('--c-orange'), emissiveIntensity: 0.35, flatShading: true, side: DoubleSide, clippingPlanes: planes,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  }));
  const samar = keep(new MeshBasicMaterial({ color: '#7d93a8', transparent: true, opacity: 0.045, depthWrite: false, side: DoubleSide, clippingPlanes: planes }));
  const berwarna = keep(new MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: DoubleSide, clippingPlanes: planes }));
  const kacaSamar = keep(new MeshBasicMaterial({ color: '#5f7994', transparent: true, opacity: 0.07, depthWrite: false, side: DoubleSide, clippingPlanes: planes }));
  const garisUkur = keep(new LineBasicMaterial({ color: color('--c-danger'), depthTest: false }));
  // garis pilihan tembus pandang supaya elemen di dalam gedung tetap kelihatan letaknya
  const pilihGaris = keep(new LineBasicMaterial({ color: color('--c-orange-ink'), depthTest: false, clippingPlanes: planes }));

  const camera = new PerspectiveCamera(FOV, 1, 1, 3200);
  let jarak = 170; // jarak kamera dasar (m) pada zoom 1
  const target = new Vector3(0, 10, 0);
  const awal = target.clone();
  const arah = new Vector3(...ARAH.iso).normalize();
  const placeCamera = (zoom = 1) => {
    camera.position.copy(target).addScaledVector(arah, jarak / zoom);
    camera.lookAt(target);
  };
  placeCamera();

  let disposed = false;
  let level: number | null = null;
  let site = true;
  let pinsOn = true;
  let cut: { axis: Axis; ratio: number } | null = null;
  const off = new Set<string>(); // kategori glb yang disembunyikan
  const box = new Box3();
  let kotak: Record<Axis, [number, number]> | null = null;
  let jarakUrai = 0, xray = false, saringan: ((id: string) => boolean) | null = null, warna: ((id: string) => string) | null = null;
  const sistemMati = new Set<string>();
  const garisKotak = new Box3Helper(new Box3(), new Color(color('--c-orange')));
  garisKotak.visible = false;
  scene.add(garisKotak);
  const ruangKotak = new Box3Helper(new Box3(), new Color(color('--c-safe')));
  ruangKotak.visible = false;
  Object.assign(ruangKotak.material as Material, { depthTest: false, transparent: true });
  ruangKotak.renderOrder = 2;
  scene.add(ruangKotak);
  keep(garisKotak.geometry); keep(garisKotak.material as Material); keep(ruangKotak.geometry); keep(ruangKotak.material as Material);
  // penerangan ruang dalam, hanya menyala saat mode jalan
  const lampuDalam = [new HemisphereLight('#ffffff', '#cbbfa8', 2.4), new PointLight('#fff1da', 26, 16, 1.6)];
  for (const l of lampuDalam) { l.visible = false; scene.add(l); }
  const naik = (lv: number) => jarakUrai * (lv < 0 ? 0 : lv);
  /** Segitiga asli (sebelum disaring). */
  const segitiga = (m: Mesh): ArrayLike<number> => (m.userData.asli as ArrayLike<number>) ?? m.geometry.index!.array;
  let ukuran: { a: Vector3; b: Vector3 | null; garis: LineSegments | null; el: HTMLElement }[] = [];
  let modeUkur: ((u: Ukuran | null) => void) | null = null;
  let jalan: (Jalan & { yaw: number; pitch: number; y: number; id: number; lalu: number }) | null = null;
  const tekan = new Set<string>();
  let selected: { mesh: Mesh; solid: Mesh; lines: LineSegments } | null = null;
  let pins: { pin: Pin; el: HTMLButtonElement; pos: Vector3 }[] = [];
  let siapGambar = false;

  const clipped = (p: Vector3) => planes.some((pl) => pl.distanceToPoint(p) < -0.01);

  const projected = new Vector3();
  const gambar = (cepat: boolean) => {
    if (!siapGambar || disposed) return;
    studio.render(camera, cepat);
    letakUkur();
    const { clientWidth: w, clientHeight: h } = host;
    const terpakai: [number, number][] = [];
    for (const { pin, el, pos } of pins) {
      projected.copy(pos);
      if (jarakUrai) projected.y += naik(pin.level);
      projected.project(camera);
      el.hidden = !pinsOn || !!jalan || projected.z > 1 || (level !== null && pin.level !== level) || clipped(pos);
      if (el.hidden) continue;
      // pin yang berimpit digeser ke samping supaya semua nomor terbaca dan bisa dipilih
      let x = ((projected.x + 1) / 2) * w;
      const y = ((1 - projected.y) / 2) * h;
      while (terpakai.some(([a, b]) => Math.hypot(a - x, b - y) < 28)) x += 14;
      terpakai.push([x, y]);
      el.style.transform = `translate(${x}px, ${y}px)`;
    }
  };
  const letakUkur = () => {
    for (const u of ukuran) {
      projected.copy(u.a);
      if (u.b) projected.add(u.b).multiplyScalar(0.5);
      projected.project(camera);
      u.el.hidden = projected.z > 1;
      u.el.style.transform = `translate(${((projected.x + 1) / 2) * host.clientWidth}px, ${((1 - projected.y) / 2) * host.clientHeight}px)`;
    }
  };
  // Gambar hanya bila ada perubahan: ringan selama bergerak, lengkap begitu diam.
  let antre = 0, tenang = 0;
  const draw = (cepat = false) => {
    if (cepat) {
      clearTimeout(tenang);
      tenang = window.setTimeout(() => draw(), 170);
    }
    cancelAnimationFrame(antre);
    antre = requestAnimationFrame(() => gambar(cepat));
  };

  let controls: OrbitControls | undefined;
  if (interactive) {
    controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(target);
    controls.minDistance = 6;
    controls.maxDistance = 420;
    controls.maxPolarAngle = Math.PI / 2 - 0.02;
    controls.addEventListener('change', () => draw(true));
    controls.addEventListener('start', () => api.onGerak());
    controls.update();
  }

  const fit = () => {
    const { clientWidth: w, clientHeight: h } = host;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    studio.ukuran(w, h);
    camera.aspect = w / h;
    // layar tegak: sudut pandang vertikal dilebarkan supaya gedung tetap muat
    camera.fov = camera.aspect < 1.35 ? MathUtils.radToDeg(2 * Math.atan((Math.tan(MathUtils.degToRad(FOV / 2)) * 1.35) / camera.aspect)) : FOV;
    camera.fov = Math.min(camera.fov, 62);
    camera.updateProjectionMatrix();
    gambar(false);
  };
  const resize = new ResizeObserver(fit);
  resize.observe(host);

  const dropSelection = () => {
    if (!selected) return;
    scene.remove(selected.solid, selected.lines);
    selected.solid.geometry.dispose();
    selected.lines.geometry.dispose();
    selected = null;
  };

  let sorot: Set<string> | null = null;
  const sorotan: (Mesh | LineSegments)[] = [];
  const asli = new Map<Mesh, Material>();
  const sorotGaris = keep(new LineBasicMaterial({ color: color('--c-orange-ink'), transparent: true, opacity: 0.6, clippingPlanes: planes }));
  const paint = () => {
    for (const o of sorotan) {
      scene.remove(o);
      o.geometry.dispose();
    }
    sorotan.length = 0;
    for (const m of meshes) {
      if (!asli.has(m)) asli.set(m, m.material as Material);
      const mep = m.userData.kategori === 'mep';
      m.material = sorot ? samar : xray && !mep ? kacaSamar : warna ? berwarna : asli.get(m)!;
      m.castShadow = !sorot && !xray && m.userData.bayang;
    }
    if (!sorot) return;
    for (const mesh of meshes) {
      const index = segitiga(mesh);
      const pilih: number[] = [];
      for (const [id, start, count] of mesh.userData.elemen as Rentang[]) {
        if (sorot.has(id)) for (let i = start * 3; i < (start + count) * 3; i++) pilih.push(index[i]);
      }
      if (!pilih.length) continue;
      const geometry = new BufferGeometry();
      geometry.setAttribute('position', mesh.geometry.getAttribute('position'));
      geometry.setIndex(pilih);
      const solid = new Mesh(geometry, pilihIsi);
      const lines = new LineSegments(new EdgesGeometry(geometry, 30), sorotGaris);
      mesh.updateWorldMatrix(true, false);
      for (const o of [solid, lines]) {
        o.applyMatrix4(mesh.matrixWorld);
        scene.add(o);
        sorotan.push(o);
      }
    }
  };

  const apply = () => {
    for (const m of meshes) {
      const kategori = String(m.userData.kategori);
      m.visible = !m.userData.sembunyi && (level === null || m.userData.level === level) && !off.has(kategori) && !(kategori === 'mep' && sistemMati.has(String(m.userData.bahan))) && (site || kategori !== 'konteks');
    }
    const teknis = level !== null || !!sorot || xray || jarakUrai > 0 || !!saringan;
    studio.pohonTapak.visible = site && !teknis && !empatD && !warna;
    studio.polos(teknis || warna ? color('--c-surface-alt') : null);
    planes.length = 0;
    if (cut && !box.isEmpty()) {
      const { axis, ratio } = cut;
      const at = box.min[axis] + (box.max[axis] - box.min[axis]) * ratio;
      planes.push(new Plane(new Vector3(axis === 'x' ? -1 : 0, axis === 'y' ? -1 : 0, axis === 'z' ? -1 : 0), at));
    }
    garisKotak.visible = !!kotak && !box.isEmpty();
    if (kotak && !box.isEmpty()) {
      for (const s of ['x', 'y', 'z'] as const) {
        const [a, b] = kotak[s].map((r) => box.min[s] - 0.5 + (box.max[s] - box.min[s] + 1) * r);
        garisKotak.box.min[s] = a;
        garisKotak.box.max[s] = b;
        const n = new Vector3();
        planes.push(new Plane(n.clone().setComponent('xyz'.indexOf(s), 1), -a), new Plane(n.clone().setComponent('xyz'.indexOf(s), -1), b));
      }
    }
    studio.potong(planes.length > 0);
    studio.bayangan();
    if (selected && !selected.mesh.visible) {
      dropSelection();
      api.onPick(null);
    }
    draw();
  };

  const select = (mesh: Mesh, [, start, count]: Rentang) => {
    dropSelection();
    const source = mesh.geometry;
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', source.getAttribute('position'));
    geometry.setIndex(Array.from({ length: count * 3 }, (_, i) => segitiga(mesh)[start * 3 + i]));
    const solid = new Mesh(geometry, pilihIsi);
    const lines = new LineSegments(new EdgesGeometry(geometry, 30), pilihGaris);
    mesh.updateWorldMatrix(true, false);
    solid.applyMatrix4(mesh.matrixWorld);
    lines.applyMatrix4(mesh.matrixWorld);
    lines.renderOrder = 1;
    scene.add(solid, lines);
    selected = { mesh, solid, lines };
  };

  // --- 4D: mesin studio menggambar tiap elemen menurut minggu mulai dan selesainya ---
  let empatD: Map<string, [number, number]> | null = null;
  let kini = 0;

  let daftar: Elemen3D[] = [];
  const elements = () => {
    if (daftar.length || !meshes.length) return daftar;
    const p = new Vector3();
    const sudah = new Set<string>();
    for (const m of meshes) {
      m.updateWorldMatrix(true, false);
      const pos = m.geometry.getAttribute('position');
      const idx = segitiga(m);
      for (const [id, s, n] of m.userData.elemen as Rentang[]) {
        if (sudah.has(id)) continue; // satu elemen bisa punya beberapa bahan
        sudah.add(id);
        const c = new Vector3();
        // rata-rata titik sudut segitiga (cukup untuk mengurutkan pemasangan)
        for (let i = s * 3; i < (s + n) * 3; i++) c.add(p.fromBufferAttribute(pos, idx[i]));
        c.divideScalar(Math.max(1, n * 3)).applyMatrix4(m.matrixWorld);
        daftar.push({ id, level: Number(m.userData.level), kategori: String(m.userData.kategori), center: [c.x, c.y, c.z] });
      }
    }
    return daftar;
  };

  const raycaster = new Raycaster();
  const pick = (x: number, y: number) => {
    const r = renderer.domElement.getBoundingClientRect();
    raycaster.setFromCamera(new Vector2(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2), camera);
    const hit = raycaster
      .intersectObjects(meshes.filter((m) => m.visible), false)
      .map((h) => ({ h, el: (h.object.userData.elemen as Rentang[]).find(([, a, n]) => h.faceIndex! >= a && h.faceIndex! < a + n) }))
      .find(({ h, el }) => el && !clipped(h.point) && (!empatD || kini > (empatD.get(el[0])?.[0] ?? Infinity)));
    const found = hit?.el;
    if (modeUkur) { if (hit) titikUkur(hit.h.point.clone(), hit.h.object as Mesh, hit.h.faceIndex!); return; }
    if (found) select(hit!.h.object as Mesh, found);
    else dropSelection();
    draw();
    api.onPick(found?.[0] ?? null);
  };

  /** Klik ukur menempel ke sudut segitiga terdekat bila jaraknya < 14 px di layar. */
  const titikUkur = (p: Vector3, m: Mesh, muka: number) => {
    const pos = m.geometry.getAttribute('position'), px = (v: Vector3) => v.clone().project(camera).multiply(new Vector3(host.clientWidth / 2, host.clientHeight / 2, 0));
    const asal = px(p);
    let dekat = 14;
    for (let i = 0; i < 3; i++) {
      const v = new Vector3().fromBufferAttribute(pos, segitiga(m)[muka * 3 + i]).applyMatrix4(m.matrixWorld);
      const d = px(v).distanceTo(asal);
      if (d < dekat) { dekat = d; p.copy(v); }
    }
    const buka = ukuran.at(-1);
    if (buka && !buka.b) {
      buka.b = p;
      const d = p.clone().sub(buka.a);
      const u: Ukuran = { jarak: d.length(), datar: Math.hypot(d.x, d.z), tegak: Math.abs(d.y) };
      buka.garis = new LineSegments(new BufferGeometry().setFromPoints([buka.a, p]), garisUkur);
      buka.garis.renderOrder = 3;
      scene.add(buka.garis);
      buka.el.textContent = `${u.jarak.toLocaleString(document.documentElement.lang === 'id' ? 'id-ID' : 'en-GB', { minimumFractionDigits: 3, maximumFractionDigits: 3 })} m`;
      modeUkur?.(u);
    } else {
      const el = document.createElement('span');
      el.className = 'ukur-label';
      el.textContent = '1';
      pinLayer.append(el);
      ukuran.push({ a: p, b: null, garis: null, el });
      modeUkur?.(null);
    }
    draw();
  };
  const hapusUkur = () => {
    for (const u of ukuran) { u.el.remove(); if (u.garis) { scene.remove(u.garis); u.garis.geometry.dispose(); } }
    ukuran = [];
  };

  // --- jalan di dalam gedung: seret untuk menoleh, WASD atau panah untuk melangkah ---
  const TOMBOL: Record<string, string> = { KeyW: 'maju', ArrowUp: 'maju', KeyS: 'mundur', ArrowDown: 'mundur', KeyA: 'kiri', ArrowLeft: 'kiri', KeyD: 'kanan', ArrowRight: 'kanan', ShiftLeft: 'lari', ShiftRight: 'lari' };
  const pandang = () => {
    if (!jalan) return;
    const { yaw, pitch } = jalan;
    lampuDalam[1].position.copy(camera.position);
    camera.lookAt(camera.position.x + Math.sin(yaw) * Math.cos(pitch), camera.position.y + Math.sin(pitch), camera.position.z - Math.cos(yaw) * Math.cos(pitch));
  };
  const melangkah = (t: number) => {
    if (!jalan || disposed) return;
    const dt = Math.min(0.06, (t - jalan.lalu) / 1000);
    jalan.lalu = t;
    const m = +tekan.has('maju') - +tekan.has('mundur'), s = +tekan.has('kanan') - +tekan.has('kiri');
    if (m || s) {
      const v = ((tekan.has('lari') ? 5 : 2.2) * dt) / Math.hypot(m, s), p = camera.position;
      const dx = (Math.sin(jalan.yaw) * m + Math.cos(jalan.yaw) * s) * v, dz = (-Math.cos(jalan.yaw) * m + Math.sin(jalan.yaw) * s) * v;
      if (!jalan.halang?.(p.x + dx, p.z, jalan.y)) p.x += dx; // tiap sumbu sendiri: menyusur dinding, tidak menempel
      if (!jalan.halang?.(p.x, p.z + dz, jalan.y)) p.z += dz;
      jalan.gerak?.(p.x, jalan.y, p.z);
      pandang();
      draw(true);
    }
    jalan.id = requestAnimationFrame(melangkah);
  };
  const kunci = (e: KeyboardEvent) => {
    const k = TOMBOL[e.code];
    if (!jalan || !k || (e.target as HTMLElement).closest?.('input, select, textarea')) return;
    e.preventDefault();
    if (e.type === 'keydown') tekan.add(k); else tekan.delete(k);
  };
  const toleh = (e: PointerEvent) => {
    if (!jalan || !(e.buttons & 1)) return;
    jalan.yaw -= e.movementX * 0.0045;
    jalan.pitch = MathUtils.clamp(jalan.pitch + e.movementY * 0.0035, -1.2, 1.2);
    pandang();
    draw(true);
  };
  const lepasTombol = () => tekan.clear();
  if (interactive) {
    window.addEventListener('keydown', kunci);
    window.addEventListener('keyup', kunci);
    window.addEventListener('blur', lepasTombol);
    renderer.domElement.addEventListener('pointermove', toleh);
  }

  // klik = tekan-lepas tanpa geser; geser dipakai OrbitControls untuk memutar
  let down: { x: number; y: number } | null = null;
  if (interactive) {
    renderer.domElement.addEventListener('pointerdown', (e) => {
      down = e.isPrimary && e.button === 0 ? { x: e.clientX, y: e.clientY } : null;
    });
    renderer.domElement.addEventListener('pointerup', (e) => {
      if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 6) pick(e.clientX, e.clientY);
      down = null;
    });
  }

  const ready = studio.siap.then(() => {
    if (disposed) return;
    for (const m of meshes) {
      m.userData.bayang = m.castShadow;
      m.userData.y0 = m.position.y;
      if (['pondasi', 'struktur', 'arsitektur', 'fasad'].includes(m.userData.kategori)) box.expandByObject(m);
    }
    // bingkai kamera dari bangunan di atas tanah (tiang bor tidak ikut)
    const size = box.getSize(new Vector3());
    box.getCenter(target);
    target.y = box.max.y * 0.36;
    awal.copy(target);
    jarak = Math.max(size.x, size.z) * 1.5;
    controls?.target.copy(target);
    placeCamera();
    controls?.update();
    siapGambar = true;
    host.removeAttribute('aria-busy');
    fit();
    paint();
    apply();
  }).catch((err) => {
    console.error(err);
    host.removeAttribute('aria-busy');
    host.dataset.error = 'model';
    throw err;
  });

  const saringUlang = (list: Mesh[]) => {
    for (const m of list) {
      const index = m.geometry.index!;
      if (!saringan && !m.userData.asli) continue;
      m.userData.asli ??= index.array.slice();
      const arr = index.array as Uint16Array;
      arr.set(m.userData.asli as Uint16Array);
      if (saringan) for (const [id, a, n] of m.userData.elemen as Rentang[]) if (!saringan(id)) arr.fill(0, a * 3, (a + n) * 3);
      index.needsUpdate = true;
    }
  };
  const warnaiUlang = (list: Mesh[]) => {
    if (!warna) return;
    const c = new Color(), sudah = new Map<string, [number, number, number]>();
    for (const m of list) {
      const isi = new Uint8Array(m.geometry.getAttribute('position').count * 4), idx = segitiga(m);
      for (const [id, a, n] of m.userData.elemen as Rentang[]) {
        const h = warna(id);
        let r = sudah.get(h);
        if (!r) { c.set(h); r = [c.r * 255, c.g * 255, c.b * 255]; sudah.set(h, r); }
        for (let i = a * 3; i < (a + n) * 3; i++) isi.set(r, idx[i] * 4);
      }
      m.geometry.setAttribute('color', new BufferAttribute(isi, 4, true));
    }
  };
  const uraiUlang = (list: Mesh[]) => {
    for (const m of list) {
      if (['tapak', 'konteks'].includes(String(m.userData.kategori))) continue;
      m.position.y = Number(m.userData.y0) + naik(Number(m.userData.level));
      m.updateMatrixWorld();
    }
  };
  let mep: Promise<void> | undefined;

  const view = (name: ViewName) => {
    arah.set(...ARAH[name]).normalize();
    target.copy(awal);
    controls?.target.copy(target);
    placeCamera(name === 'front' ? 1.15 : 1);
    controls?.update();
    draw();
  };

  const api: Viewer = {
    onPick: () => {},
    ready,
    elements,
    bounds: () => box.clone(),
    onGerak: () => {},
    jadwal(r) {
      empatD = r;
      studio.jadwal(r);
      apply();
    },
    minggu(w) {
      kini = w;
      studio.minggu(w);
      const jadi = [...(empatD?.values() ?? [])].reduce((a, [x]) => Math.max(a, x), 0);
      studio.pohonTapak.visible = site && level === null && !sorot && (!empatD || w >= jadi);
    },
    suasana(s) { void studio.suasana(s).then(() => draw()); draw(); },
    kamera(pos, ke) {
      camera.position.set(...pos);
      target.set(...ke);
      controls?.target.copy(target);
      camera.lookAt(target);
      controls?.update();
    },
    bahan: studio.bahan,
    add(obj) {
      scene.add(obj);
      obj.traverse((o) => {
        const x = o as Partial<Mesh>;
        if (x.geometry) trash.push(x.geometry);
        const mat = x.material;
        if (mat) (Array.isArray(mat) ? mat : [mat]).forEach((mm) => trash.push(mm));
      });
    },
    muatMep: () => (mep ??= ready.then(() => studio.tambah('mep.glb')).then((baru) => {
      if (disposed) return;
      for (const m of baru) { m.userData.bayang = false; m.userData.y0 = m.position.y; }
      daftar = [];
      saringUlang(baru); warnaiUlang(baru); uraiUlang(baru);
      paint();
      apply();
    }).catch((err) => { mep = undefined; throw err; })),
    showSystem(kode, on) { if (on) sistemMati.delete(kode); else sistemMati.add(kode); apply(); },
    saring(f) { saringan = f; dropSelection(); saringUlang(meshes); apply(); },
    warnai(f) { warna = f; warnaiUlang(meshes); paint(); apply(); },
    tembus(on) { xray = on; paint(); apply(); },
    setBox(b) { kotak = b; apply(); },
    urai(j) { jarakUrai = j; dropSelection(); uraiUlang(meshes); paint(); apply(); },
    ukur(on, hasil) { hapusUkur(); modeUkur = on ? hasil ?? (() => {}) : null; host.classList.toggle('mode-ukur', on); draw(); },
    jalan(o) {
      if (jalan) cancelAnimationFrame(jalan.id);
      const dulu = jalan;
      tekan.clear();
      host.classList.toggle('mode-jalan', !!o);
      if (controls) controls.enabled = !o;
      for (const l of lampuDalam) l.visible = !!o;
      if (!o) {
        jalan = null;
        if (dulu) { camera.near = 1; fit(); view('iso'); }
        return;
      }
      jalan = { ...o, yaw: o.arah ?? dulu?.yaw ?? 0, pitch: 0, y: o.mulai[1], id: 0, lalu: performance.now() };
      camera.near = 0.08;
      camera.position.set(o.mulai[0], o.mulai[1] + TINGGI_MATA, o.mulai[2]);
      fit();
      pandang();
      o.gerak?.(...o.mulai);
      jalan.id = requestAnimationFrame(melangkah);
      draw();
    },
    langkah(a, on) { if (on) tekan.add(a); else tekan.delete(a); },
    foto: () => new Promise((ok, gagal) => {
      gambar(false);
      renderer.domElement.toBlob((b) => (b ? ok(b) : gagal(new Error('foto'))), 'image/png');
    }),
    pilih(id, geser = 0) {
      for (const m of meshes) {
        const r = (m.userData.elemen as Rentang[]).find((x) => x[0] === id);
        if (!r || !m.visible) continue;
        select(m, r);
        const b = new Box3(), p = new Vector3(), pos = m.geometry.getAttribute('position');
        for (let i = r[1] * 3; i < (r[1] + r[2]) * 3; i++) b.expandByPoint(p.fromBufferAttribute(pos, segitiga(m)[i]).applyMatrix4(m.matrixWorld));
        const c = b.getCenter(p);
        api.focus([c.x, c.y, c.z], MathUtils.clamp(jarak / (b.getSize(new Vector3()).length() * 2.6 + 9), 1.5, 14), geser);
        return true;
      }
      return false;
    },
    posisi: () => ({ pos: camera.position.toArray(), target: (controls?.target ?? target).toArray() }),
    tandaRuang(b) { ruangKotak.visible = !!b; if (b) ruangKotak.box.copy(b); draw(); },
    redraw: (cepat = false) => { studio.waktu(performance.now() / 1000); draw(cepat); },
    showLevel(l) { level = l; apply(); },
    showGroup(group, on) {
      KELOMPOK[group].forEach((k) => (on ? off.delete(k) : off.add(k)));
      apply();
    },
    showSite(on) { site = on; apply(); },
    showPins(on) { pinsOn = on; draw(); },
    setPins(list) {
      pinLayer.replaceChildren();
      pins = list.flatMap((pin, i) => {
        if (!pin) return [];
        const el = document.createElement('button');
        el.type = 'button';
        el.className = 'pin';
        el.dataset.pin = String(i);
        el.textContent = pin.label;
        el.title = pin.title;
        el.setAttribute('aria-label', `${pin.label}. ${pin.title}`);
        pinLayer.append(el);
        return [{ pin, el, pos: new Vector3(...pin.point) }];
      });
      draw();
    },
    setCut(axis, ratio) { cut = axis ? { axis, ratio } : null; apply(); },
    view,
    focus(point, zoom = 3, geserKiriPx = 0) {
      const maju = () => {
        arah.copy(camera.position).sub(controls?.target ?? target).normalize(); // sudut hasil putaran pengguna
        target.set(...point);
        placeCamera(zoom);
        if (geserKiriPx) {
          camera.updateMatrixWorld();
          const mPerPx = (2 * Math.tan(MathUtils.degToRad(camera.fov / 2)) * (jarak / zoom)) / (host.clientHeight || 1);
          target.addScaledVector(new Vector3().setFromMatrixColumn(camera.matrixWorld, 0), geserKiriPx * mPerPx);
          placeCamera(zoom);
        }
        controls?.target.copy(target);
        controls?.update();
        draw();
      };
      if (!siapGambar) void ready.then(maju); // model selesai dimuat mengatur ulang kamera
      else maju();
    },
    clearSelection() { dropSelection(); draw(); },
    highlight(ids) {
      sorot = ids && new Set(ids);
      paint();
      apply();
    },
    reset() {
      level = null;
      site = true;
      pinsOn = true;
      cut = null;
      kotak = null;
      saringan = null;
      warna = null;
      xray = false;
      jarakUrai = 0;
      sistemMati.clear();
      ruangKotak.visible = false;
      if (jalan) api.jalan(null);
      api.ukur(false);
      saringUlang(meshes);
      uraiUlang(meshes);
      off.clear();
      dropSelection();
      sorot = null;
      paint();
      view('iso');
      apply();
    },
    dispose() {
      disposed = true;
      clearTimeout(tenang);
      cancelAnimationFrame(antre);
      if (jalan) cancelAnimationFrame(jalan.id);
      hapusUkur();
      window.removeEventListener('keydown', kunci);
      window.removeEventListener('keyup', kunci);
      window.removeEventListener('blur', lepasTombol);
      tombol?.remove();
      resize.disconnect();
      controls?.dispose();
      dropSelection();
      sorot = null;
      paint();
      studio.dispose();
      trash.forEach((x) => x.dispose());
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
  // tombol suasana di sudut panggung
  let tombol: HTMLButtonElement | null = null;
  if (interactive) {
    let s: Suasana = 'siang';
    tombol = document.createElement('button');
    tombol.type = 'button';
    tombol.className = 'stage-mood';
    const isi = () => {
      tombol!.textContent = t(s === 'siang' ? 'viewer.dusk' : 'viewer.day');
      tombol!.dataset.suasana = s;
    };
    isi();
    tombol.addEventListener('click', () => { s = s === 'siang' ? 'senja' : 'siang'; isi(); api.suasana(s); });
    host.append(tombol);
  }
  return api;
}
