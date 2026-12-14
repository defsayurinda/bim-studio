import {
  Box3, Color, DirectionalLight, EdgesGeometry, HemisphereLight, LineBasicMaterial, LineSegments, Mesh,
  MeshLambertMaterial, Object3D, OrthographicCamera, Scene, Vector3, WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
// Model federasi IFC 7 dari pipa data (P1): pipa/model.py -> data/model.glb
import modelUrl from '../../data/model.glb?url';

export interface Viewer {
  showLevel(level: number | null): void;
  dispose(): void;
}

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

export function createViewer(host: HTMLElement, interactive: boolean, label: string): Viewer {
  const css = getComputedStyle(document.documentElement);
  const color = (name: string) => css.getPropertyValue(name).trim();

  const renderer = new WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.domElement.setAttribute('role', 'img');
  renderer.domElement.setAttribute('aria-label', label);
  host.prepend(renderer.domElement);
  host.setAttribute('aria-busy', 'true');

  const scene = new Scene();
  scene.add(new HemisphereLight('#ffffff', '#b7b2a4', 2.2));
  const sun = new DirectionalLight('#fff4e6', 1.4);
  sun.position.set(-40, 80, 60);
  scene.add(sun);

  const trash: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(x: T) => (trash.push(x), x);
  const materials = new Map<string, MeshLambertMaterial>();
  const material = (kategori: string) => {
    let m = materials.get(kategori);
    if (!m) {
      const [c, opacity] = (WARNA[kategori] ?? WARNA.konteks)(color);
      m = keep(new MeshLambertMaterial({
        color: new Color(c), flatShading: true, transparent: opacity < 1, opacity, depthWrite: opacity === 1,
      }));
      materials.set(kategori, m);
    }
    return m;
  };
  const edge = keep(new LineBasicMaterial({ color: color('--c-ink'), transparent: true, opacity: 0.22 }));

  const camera = new OrthographicCamera();
  camera.near = 1;
  camera.far = 2000;
  let half = 60; // setengah tinggi bidang pandang (m), diperbarui setelah model dimuat
  const target = new Vector3(0, 10, 0);
  const arah = new Vector3(-0.55, 0.62, 0.8).normalize(); // sudut isometrik seperti acuan
  const placeCamera = () => {
    camera.position.copy(target).addScaledVector(arah, 600);
    camera.lookAt(target);
  };
  placeCamera();

  let disposed = false;
  let level: number | null = null;
  const floors: Object3D[] = [];

  const draw = () => renderer.render(scene, camera);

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

  const apply = () => {
    floors.forEach((n) => (n.visible = level === null || n.userData.level === level));
    draw();
  };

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
        if (GARIS.has(kategori)) o.add(new LineSegments(keep(new EdgesGeometry(o.geometry, 30)), edge));
        floors.push(o);
      });
      scene.add(gltf.scene);
      // bingkai kamera dari bangunan (tanpa tapak dan konteks yang melebar)
      const box = new Box3();
      floors.forEach((n) => {
        if (['pondasi', 'struktur', 'arsitektur', 'fasad'].includes(n.userData.kategori)) box.expandByObject(n);
      });
      const size = box.getSize(new Vector3());
      box.getCenter(target);
      half = Math.max(size.x, size.y, size.z) * 0.42;
      controls?.target.copy(target);
      placeCamera();
      controls?.update();
      host.removeAttribute('aria-busy');
      fit();
      apply();
    },
    undefined,
    (err) => {
      console.error(err);
      host.removeAttribute('aria-busy');
      host.dataset.error = 'model';
    },
  );

  return {
    showLevel(l) {
      level = l;
      apply();
    },
    dispose() {
      disposed = true;
      resize.disconnect();
      controls?.dispose();
      trash.forEach((x) => x.dispose());
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
