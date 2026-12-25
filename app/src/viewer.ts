import {
  Box3, BufferAttribute, BufferGeometry, Color, DirectionalLight, DoubleSide, EdgesGeometry, HemisphereLight, LineBasicMaterial,
  LineSegments, Material, Mesh, MeshLambertMaterial, Object3D, OrthographicCamera, Plane, Raycaster, Scene, Vector2, Vector3, WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
// Model federasi IFC 7 dari pipa data (P1): pipa/model.py -> data/model.glb
import modelUrl from '../../data/model.glb?url';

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
  /** 0 = sembunyi, 1 = sedang dikerjakan (diwarnai), 2 = selesai; null = kembali normal. */
  setStates(state: ((id: string) => 0 | 1 | 2) | null): void;
  /** Tambah objek bantu (alat, site layout); geometri dan materialnya dibuang bersama penampil. */
  add(obj: Object3D): void;
  redraw(): void;
}

export interface Elemen3D { id: string; level: number; kategori: string; center: [number, number, number] }

// Warna per kategori (extras.kategori pada node glb). Token desain dibaca dari CSS.
const WARNA: Record<string, (c: (n: string) => string) => [string, number]> = {
  pondasi: () => ['#a39d8c', 1],
  struktur: (c) => [c('--c-green-soft'), 1],
  arsitektur: () => ['#f3f1ea', 1],
  fasad: (c) => [c('--c-green'), 0.55],
  tapak: (c) => [c('--c-ground'), 1],
  mep: (c) => [c('--c-orange'), 1],
  konteks: () => ['#c9c9c4', 1],
};
const GARIS = new Set(['pondasi', 'struktur', 'fasad']); // garis tepi hanya untuk kategori bergeometri sederhana
// Kategori glb yang ikut tiap tombol filter; tapak selalu tampil, konteks (mobil, pohon) punya tombol sendiri.
const KELOMPOK: Record<Group, string[]> = { struktur: ['struktur', 'pondasi'], arsitektur: ['arsitektur', 'fasad'], mep: ['mep'] };
const ARAH: Record<ViewName, [number, number, number]> = {
  iso: [-0.55, 0.62, 0.8], // sudut isometrik seperti acuan
  top: [0, 1, 0.001],
  front: [0, 0, 1],
};

type Rentang = [string, number, number]; // [GlobalId, segitiga awal, jumlah]

export function createViewer(host: HTMLElement, interactive: boolean, label: string): Viewer {
  const css = getComputedStyle(document.documentElement);
  const color = (name: string) => css.getPropertyValue(name).trim();

  const renderer = new WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.localClippingEnabled = true;
  renderer.domElement.setAttribute('role', 'img');
  renderer.domElement.setAttribute('aria-label', label);
  host.prepend(renderer.domElement);
  host.setAttribute('aria-busy', 'true');
  const pinLayer = document.createElement('div');
  pinLayer.className = 'pins';
  host.append(pinLayer);

  const scene = new Scene();
  scene.add(new HemisphereLight('#ffffff', '#b7b2a4', 2.2));
  const sun = new DirectionalLight('#fff4e6', 1.4);
  sun.position.set(-40, 80, 60);
  scene.add(sun);

  const trash: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(x: T) => (trash.push(x), x);
  const planes: Plane[] = []; // bidang potong, dipakai bersama semua material model
  const materials = new Map<string, MeshLambertMaterial>();
  const material = (kategori: string) => {
    let m = materials.get(kategori);
    if (!m) {
      const [c, opacity] = (WARNA[kategori] ?? WARNA.konteks)(color);
      m = keep(new MeshLambertMaterial({
        color: new Color(c), flatShading: true, transparent: opacity < 1, opacity, depthWrite: opacity === 1,
        side: DoubleSide, clippingPlanes: planes,
      }));
      materials.set(kategori, m);
    }
    return m;
  };
  const edge = keep(new LineBasicMaterial({ color: color('--c-ink'), transparent: true, opacity: 0.22, clippingPlanes: planes }));
  const pilihIsi = keep(new MeshLambertMaterial({
    color: color('--c-orange'), flatShading: true, side: DoubleSide, clippingPlanes: planes,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  }));
  const aktifIsi = keep(new MeshLambertMaterial({
    color: color('--c-orange'), flatShading: true, side: DoubleSide, clippingPlanes: planes,
  }));
  // garis pilihan tembus pandang supaya elemen di dalam gedung tetap kelihatan letaknya
  const pilihGaris = keep(new LineBasicMaterial({ color: color('--c-orange-ink'), depthTest: false, clippingPlanes: planes }));

  const camera = new OrthographicCamera();
  camera.near = 1;
  camera.far = 2000;
  let half = 60; // setengah tinggi bidang pandang (m), diperbarui setelah model dimuat
  const target = new Vector3(0, 10, 0);
  const awal = target.clone();
  const arah = new Vector3(...ARAH.iso).normalize();
  const placeCamera = () => {
    camera.position.copy(target).addScaledVector(arah, 600);
    camera.lookAt(target);
  };
  placeCamera();

  let disposed = false;
  let level: number | null = null;
  let site = true;
  let pinsOn = true;
  let cut: { axis: Axis; ratio: number } | null = null;
  const off = new Set<string>(); // kategori glb yang disembunyikan
  const meshes: Mesh[] = [];
  const box = new Box3();
  let selected: { mesh: Mesh; solid: Mesh; lines: LineSegments } | null = null;
  let pins: { pin: Pin; el: HTMLButtonElement; pos: Vector3 }[] = [];

  const clipped = (p: Vector3) => planes.some((pl) => pl.distanceToPoint(p) < -0.01);

  const projected = new Vector3();
  const draw = () => {
    renderer.render(scene, camera);
    const { clientWidth: w, clientHeight: h } = host;
    for (const { pin, el, pos } of pins) {
      projected.copy(pos).project(camera);
      el.hidden = !pinsOn || (level !== null && pin.level !== level) || clipped(pos);
      el.style.transform = `translate(${((projected.x + 1) / 2) * w}px, ${((1 - projected.y) / 2) * h}px)`;
    }
  };

  let controls: OrbitControls | undefined;
  if (interactive) {
    controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(target);
    controls.minZoom = 0.6;
    controls.maxZoom = 8;
    controls.maxPolarAngle = Math.PI / 2;
    controls.addEventListener('change', draw);
    controls.update();
  }

  const fit = () => {
    const { clientWidth: w, clientHeight: h } = host;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    const aspect = w / h;
    const hh = Math.max(half, (half * 1.35) / aspect); // muat di layar tegak maupun lebar
    camera.left = -hh * aspect;
    camera.right = hh * aspect;
    camera.top = hh;
    camera.bottom = -hh;
    camera.updateProjectionMatrix();
    draw();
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
  const sorotGaris = keep(new LineBasicMaterial({ color: color('--c-orange-ink'), transparent: true, opacity: 0.6, clippingPlanes: planes }));
  const paint = () => {
    for (const o of sorotan) {
      scene.remove(o);
      o.geometry.dispose();
    }
    sorotan.length = 0;
    materials.forEach((m, kategori) => {
      const dasar = (WARNA[kategori] ?? WARNA.konteks)(color)[1];
      m.transparent = !!sorot || dasar < 1;
      m.opacity = sorot ? 0.1 : dasar;
      m.depthWrite = !sorot && dasar === 1;
      m.needsUpdate = true;
    });
    edge.opacity = sorot ? 0.07 : 0.22;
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
      m.visible = (level === null || m.userData.level === level) && !off.has(kategori) && (site || kategori !== 'konteks') &&
        (!state4d || m.userData.n4d > 0);
    }
    planes.length = 0;
    if (cut && !box.isEmpty()) {
      const { axis, ratio } = cut;
      const at = box.min[axis] + (box.max[axis] - box.min[axis]) * ratio;
      planes.push(new Plane(new Vector3(axis === 'x' ? -1 : 0, axis === 'y' ? -1 : 0, axis === 'z' ? -1 : 0), at));
    }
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

  // --- 4D: urutan indeks segitiga disusun ulang (selesai dulu, lalu yang berjalan); grup menentukan material ---
  let state4d: ((id: string) => 0 | 1 | 2) | null = null;
  const asli = new Map<Mesh, { index: Uint32Array; material: Material; sig: number }>();
  const setStates = (fn: ((id: string) => 0 | 1 | 2) | null) => {
    state4d = fn;
    dropSelection();
    for (const m of meshes) {
      const geo = m.geometry;
      let a = asli.get(m);
      if (!a) {
        if (!fn) continue;
        const index = Uint32Array.from(geo.index!.array);
        a = { index, material: m.material as Material, sig: -1 };
        asli.set(m, a);
        geo.setIndex(new BufferAttribute(index.slice(), 1));
      }
      const out = geo.index!.array as Uint32Array;
      m.children.forEach((c) => (c.visible = !fn)); // garis tepi memuat semua elemen: disembunyikan di mode 4D
      if (!fn) {
        out.set(a.index);
        geo.index!.needsUpdate = true;
        geo.clearGroups();
        m.material = a.material;
        m.userData.n4d = 1;
        a.sig = -1;
        continue;
      }
      const done: Rentang[] = [];
      const act: Rentang[] = [];
      let sig = 0;
      (m.userData.elemen as Rentang[]).forEach((r, i) => {
        const s = fn(r[0]);
        if (s === 2) { done.push(r); sig += (i + 1) * 3; } else if (s === 1) { act.push(r); sig += (i + 1) * 7919 + 1; }
      });
      m.userData.n4d = done.length + act.length;
      if (sig === a.sig) continue; // tidak berubah: indeks tidak perlu diunggah ulang
      a.sig = sig;
      let k = 0;
      const put = (list: Rentang[]) => list.forEach(([, s, n]) => { out.set(a!.index.subarray(s * 3, (s + n) * 3), k); k += n * 3; });
      put(done);
      const nDone = k;
      put(act);
      geo.index!.needsUpdate = true;
      geo.clearGroups();
      geo.addGroup(0, nDone, 0);
      geo.addGroup(nDone, k - nDone, 1);
      m.material = [a.material, aktifIsi];
    }
    apply();
  };

  let daftar: Elemen3D[] = [];
  const elements = () => {
    if (daftar.length || !meshes.length) return daftar;
    const p = new Vector3();
    for (const m of meshes) {
      m.updateWorldMatrix(true, false);
      const pos = m.geometry.getAttribute('position');
      const idx = asli.get(m)?.index ?? m.geometry.index!.array;
      for (const [id, s, n] of m.userData.elemen as Rentang[]) {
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
    if (state4d) return; // indeks sudah disusun ulang: faceIndex tidak lagi cocok dengan rentang elemen
    const r = renderer.domElement.getBoundingClientRect();
    raycaster.setFromCamera(new Vector2(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2), camera);
    const hit = raycaster
      .intersectObjects(meshes.filter((m) => m.visible), false)
      .find((h) => !clipped(h.point));
    const face = hit?.faceIndex;
    const found = hit && face != null
      ? (hit.object.userData.elemen as Rentang[]).find(([, a, n]) => face >= a && face < a + n)
      : undefined;
    if (found) select(hit!.object as Mesh, found);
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

  let loaded = () => {};
  const ready = new Promise<void>((r) => (loaded = r));
  new GLTFLoader().load(
    modelUrl,
    (gltf) => {
      if (disposed) return;
      gltf.scene.traverse((o) => {
        if (!(o instanceof Mesh)) return;
        const kategori = String(o.userData.kategori ?? 'konteks');
        (o.material as { dispose(): void }).dispose();
        o.material = material(kategori);
        keep(o.geometry);
        meshes.push(o);
      });
      for (const o of meshes) {
        if (GARIS.has(String(o.userData.kategori))) o.add(new LineSegments(keep(new EdgesGeometry(o.geometry, 30)), edge));
      }
      scene.add(gltf.scene);
      // bingkai kamera dari bangunan (tanpa tapak dan konteks yang melebar)
      meshes.forEach((n) => {
        if (['pondasi', 'struktur', 'arsitektur', 'fasad'].includes(n.userData.kategori)) box.expandByObject(n);
      });
      const size = box.getSize(new Vector3());
      box.getCenter(target);
      awal.copy(target);
      half = Math.max(size.x, size.y, size.z) * 0.42;
      controls?.target.copy(target);
      placeCamera();
      controls?.update();
      host.removeAttribute('aria-busy');
      fit();
      paint();
      apply();
      loaded();
    },
    undefined,
    (err) => {
      console.error(err);
      host.removeAttribute('aria-busy');
      host.dataset.error = 'model';
    },
  );

  const view = (name: ViewName) => {
    arah.set(...ARAH[name]).normalize();
    target.copy(awal);
    camera.zoom = 1;
    camera.updateProjectionMatrix();
    controls?.target.copy(target);
    placeCamera();
    controls?.update();
    draw();
  };

  const api: Viewer = {
    onPick: () => {},
    ready,
    elements,
    bounds: () => box.clone(),
    setStates,
    add(obj) {
      scene.add(obj);
      obj.traverse((o) => {
        const x = o as Partial<Mesh>;
        if (x.geometry) trash.push(x.geometry);
        const mat = x.material;
        if (mat) (Array.isArray(mat) ? mat : [mat]).forEach((mm) => trash.push(mm));
      });
    },
    redraw: draw,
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
        camera.zoom = zoom;
        camera.updateProjectionMatrix();
        placeCamera();
        if (geserKiriPx) {
          camera.updateMatrixWorld();
          const mPerPx = (camera.right - camera.left) / zoom / (host.clientWidth || 1);
          target.addScaledVector(new Vector3().setFromMatrixColumn(camera.matrixWorld, 0), geserKiriPx * mPerPx);
          placeCamera();
        }
        controls?.target.copy(target);
        controls?.update();
        draw();
      };
      if (host.hasAttribute('aria-busy')) void ready.then(maju); // model selesai dimuat mengatur ulang kamera
      else maju();
    },
    clearSelection() { dropSelection(); draw(); },
    highlight(ids) {
      sorot = ids && new Set(ids);
      paint();
      draw();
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
      resize.disconnect();
      controls?.dispose();
      dropSelection();
      sorot = null;
      paint();
      trash.forEach((x) => x.dispose());
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
  return api;
}
