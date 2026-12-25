import {
  Box3, BufferGeometry, DoubleSide, EdgesGeometry, LineBasicMaterial, LineSegments, Material, MathUtils, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, Object3D, PerspectiveCamera, Plane, Raycaster, Vector2, Vector3, WebGLRenderer,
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
}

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

  const planes: Plane[] = []; // bidang potong, dipakai bersama semua material model
  const studio = buatStudio(renderer, asetStudio, hemat ? 'hemat' : 'tinggi', planes);
  const { scene, meshes } = studio;

  const trash: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(x: T) => (trash.push(x), x);
  const pilihIsi = keep(new MeshStandardMaterial({
    color: color('--c-orange'), emissive: color('--c-orange'), emissiveIntensity: 0.35, flatShading: true, side: DoubleSide, clippingPlanes: planes,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  }));
  const samar = keep(new MeshBasicMaterial({ color: '#7d93a8', transparent: true, opacity: 0.045, depthWrite: false, side: DoubleSide, clippingPlanes: planes }));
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
  let selected: { mesh: Mesh; solid: Mesh; lines: LineSegments } | null = null;
  let pins: { pin: Pin; el: HTMLButtonElement; pos: Vector3 }[] = [];
  let siapGambar = false;

  const clipped = (p: Vector3) => planes.some((pl) => pl.distanceToPoint(p) < -0.01);

  const projected = new Vector3();
  const gambar = (cepat: boolean) => {
    if (!siapGambar || disposed) return;
    studio.render(camera, cepat);
    const { clientWidth: w, clientHeight: h } = host;
    for (const { pin, el, pos } of pins) {
      projected.copy(pos).project(camera);
      el.hidden = !pinsOn || projected.z > 1 || (level !== null && pin.level !== level) || clipped(pos);
      el.style.transform = `translate(${((projected.x + 1) / 2) * w}px, ${((1 - projected.y) / 2) * h}px)`;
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
      m.material = sorot ? samar : asli.get(m)!;
      m.castShadow = !sorot && m.userData.bayang;
    }
    if (!sorot) return;
    for (const mesh of meshes) {
      const index = mesh.geometry.index!.array;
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
      m.visible = !m.userData.sembunyi && (level === null || m.userData.level === level) && !off.has(kategori) && (site || kategori !== 'konteks');
    }
    studio.pohonTapak.visible = site && level === null && !sorot && !empatD;
    studio.polos(level !== null || sorot ? color('--c-surface-alt') : null);
    planes.length = 0;
    if (cut && !box.isEmpty()) {
      const { axis, ratio } = cut;
      const at = box.min[axis] + (box.max[axis] - box.min[axis]) * ratio;
      planes.push(new Plane(new Vector3(axis === 'x' ? -1 : 0, axis === 'y' ? -1 : 0, axis === 'z' ? -1 : 0), at));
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
    geometry.setIndex(Array.from(source.index!.array.slice(start * 3, (start + count) * 3)));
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
      const idx = m.geometry.index!.array;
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
    if (found) select(hit!.h.object as Mesh, found);
    else dropSelection();
    draw();
    api.onPick(found?.[0] ?? null);
  };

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
