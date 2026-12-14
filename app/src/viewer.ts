import {
  BoxGeometry, CanvasTexture, DirectionalLight, EdgesGeometry, Group, HemisphereLight, LineBasicMaterial,
  LineSegments, Mesh, MeshLambertMaterial, OrthographicCamera, Scene, Sprite, SpriteMaterial, SRGBColorSpace,
  WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { LEVELS } from './pages';

export interface Viewer {
  showLevel(level: number | null): void;
  dispose(): void;
}

// Bentuk contoh saja (bukan ukuran studi kasus). P1 menggantinya dengan glTF dari IFC.
const NX = 4, NZ = 3, BAY = 6, H = 4;
const W = NX * BAY, D = NZ * BAY;

export function createViewer(host: HTMLElement, interactive: boolean, label: string): Viewer {
  const css = getComputedStyle(document.documentElement);
  const color = (name: string) => css.getPropertyValue(name).trim();

  const renderer = new WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.domElement.setAttribute('role', 'img');
  renderer.domElement.setAttribute('aria-label', label);
  host.prepend(renderer.domElement);

  const scene = new Scene();
  scene.add(new HemisphereLight('#ffffff', '#b7b2a4', 2.2));
  const sun = new DirectionalLight('#fff4e6', 1.3);
  sun.position.set(30, 50, 20);
  scene.add(sun);

  const trash: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(x: T) => (trash.push(x), x);
  const material = (c: string, opacity = 1) =>
    keep(new MeshLambertMaterial({ color: c, transparent: opacity < 1, opacity, depthWrite: opacity === 1 }));

  const concrete = material('#f1f1ec');
  const column = material(color('--c-green'));
  const core = material(color('--c-orange'));
  const wall = material(color('--c-green'), 0.14);
  const soil = material(color('--c-ground'), 0.55);
  const edge = keep(new LineBasicMaterial({ color: color('--c-ink'), transparent: true, opacity: 0.35 }));

  function box(parent: Group, mat: MeshLambertMaterial, size: [number, number, number], pos: [number, number, number]) {
    const geo = keep(new BoxGeometry(...size));
    const mesh = new Mesh(geo, mat);
    mesh.position.set(...pos);
    const lines = new LineSegments(keep(new EdgesGeometry(geo)), edge);
    lines.position.copy(mesh.position);
    parent.add(mesh, lines);
  }

  const floors = new Map<number, Group>();
  for (const level of LEVELS) {
    const g = new Group();
    const y = level === -1 ? -H : (level - 1) * H; // elevasi pelat lantai
    box(g, concrete, [W + 1, 0.3, D + 1], [0, y, 0]);
    if (level < 7) {
      for (let i = 0; i <= NX; i++)
        for (let j = 0; j <= NZ; j++) box(g, column, [0.6, H - 0.3, 0.6], [-W / 2 + i * BAY, y + H / 2, -D / 2 + j * BAY]);
      box(g, core, [BAY * 0.6, H - 0.3, BAY * 0.6], [-BAY / 2, y + H / 2, -D / 2 + BAY * 1.5]);
    }
    if (level === -1) {
      box(g, wall, [W + 1, H, 0.3], [0, y + H / 2, -D / 2 - 0.5]);
      box(g, wall, [W + 1, H, 0.3], [0, y + H / 2, D / 2 + 0.5]);
      box(g, wall, [0.3, H, D + 1], [-W / 2 - 0.5, y + H / 2, 0]);
      box(g, wall, [0.3, H, D + 1], [W / 2 + 0.5, y + H / 2, 0]);
    }
    floors.set(level, g);
    scene.add(g);
  }

  // muka tanah berlubang di tapak, supaya basement terlihat
  const ground = new Group();
  const M = 7;
  box(ground, soil, [W + 2 * M, 0.2, M], [0, -0.3, -D / 2 - M / 2 - 0.7]);
  box(ground, soil, [W + 2 * M, 0.2, M], [0, -0.3, D / 2 + M / 2 + 0.7]);
  box(ground, soil, [M - 0.7, 0.2, D + 1.4], [-W / 2 - M / 2 - 0.35, -0.3, 0]);
  box(ground, soil, [M - 0.7, 0.2, D + 1.4], [W / 2 + M / 2 + 0.35, -0.3, 0]);
  scene.add(ground);

  // balon as seperti pada gambar denah: A–E dan 1–4
  function bubble(text: string, x: number, z: number) {
    const c = document.createElement('canvas');
    c.width = c.height = 96;
    const ctx = c.getContext('2d')!;
    ctx.beginPath();
    ctx.arc(48, 48, 42, 0, Math.PI * 2);
    ctx.fillStyle = color('--c-surface');
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = color('--c-orange');
    ctx.stroke();
    ctx.fillStyle = color('--c-ink');
    ctx.font = '600 46px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 48, 51);
    const map = keep(new CanvasTexture(c));
    map.colorSpace = SRGBColorSpace;
    const sprite = new Sprite(keep(new SpriteMaterial({ map, depthTest: false })));
    sprite.scale.setScalar(2.4);
    sprite.position.set(x, 0, z);
    sprite.renderOrder = 1; // digambar setelah tanah dan dinding tembus pandang
    ground.add(sprite);
  }
  for (let i = 0; i <= NX; i++) bubble('ABCDE'[i], -W / 2 + i * BAY, D / 2 + M);
  for (let j = 0; j <= NZ; j++) bubble(String(j + 1), -W / 2 - M, -D / 2 + j * BAY);

  const camera = new OrthographicCamera();
  camera.position.set(-55, 62, 80);
  camera.lookAt(0, 8, 0);
  camera.near = 1;
  camera.far = 400;

  const draw = () => renderer.render(scene, camera);

  let controls: OrbitControls | undefined;
  if (interactive) {
    controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 8, 0);
    controls.minZoom = 0.5;
    controls.maxZoom = 4;
    controls.maxPolarAngle = Math.PI / 2;
    controls.addEventListener('change', draw);
    controls.update();
  }

  const resize = new ResizeObserver(() => {
    const { clientWidth: w, clientHeight: h } = host;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    const half = Math.max(23, 27 / (w / h)); // muat di layar tegak maupun lebar
    camera.left = (-half * w) / h;
    camera.right = (half * w) / h;
    camera.top = half;
    camera.bottom = -half;
    camera.updateProjectionMatrix();
    draw();
  });
  resize.observe(host);

  return {
    showLevel(level) {
      floors.forEach((g, n) => (g.visible = level === null || n === level));
      draw();
    },
    dispose() {
      resize.disconnect();
      controls?.dispose();
      trash.forEach((x) => x.dispose());
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
