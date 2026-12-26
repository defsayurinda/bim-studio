// Mesin tampilan bersama (BIM Studio dan halaman pusat): bahan, cahaya, langit, sungai, pohon, dan animasi pasang per elemen.
// Lingkungan di luar tapak, isi ruang di balik kaca, dan pohon latar adalah [Asumsi visual], bukan data studi kasus.
import {
  BufferAttribute, BufferGeometry, Color, DataTexture, DataUtils, DepthTexture, DirectionalLight, DoubleSide, EquirectangularReflectionMapping,
  Euler, FloatType, FogExp2, Group, HalfFloatType, InstancedMesh, LinearFilter, LinearMipmapLinearFilter, Material, Matrix4, Mesh,
  MeshDepthMaterial, MeshStandardMaterial, NearestFilter, NeutralToneMapping, Object3D, PCFShadowMap, PerspectiveCamera, Plane,
  PlaneGeometry, PMREMGenerator, Quaternion, RepeatWrapping, RGBADepthPacking, RGBAFormat, Scene, SRGBColorSpace, Texture, TextureLoader,
  UnsignedIntType, Vector2, Vector3, WebGLRenderer, WebGLRenderTarget,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { Water } from 'three/examples/jsm/objects/Water.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

export type Suasana = 'siang' | 'senja';
export type RentangEl = [string, number, number]; // [GlobalId, segitiga awal, jumlah]
export type Pohon = [number, number, number, number]; // x, y, z, tinggi

export interface Studio {
  scene: Scene;
  meshes: Mesh[];
  /** Pohon tapak (dari IFC) dan lingkungan luar (asumsi). */
  pohonTapak: Group;
  lingkungan: Group;
  siap: Promise<void>;
  /** Muat model tambahan (mep.glb) ke adegan dan ke meshes; warna dari berkasnya. */
  tambah(nama: string): Promise<Mesh[]>;
  suasana(s: Suasana): Promise<void>;
  /** Minggu mulai dan selesai per GlobalId; null = tampil jadi semua. */
  jadwal(r: Map<string, [number, number]> | null): void;
  minggu(w: number): void;
  /** Isi potongan (sisi dalam benda) diwarnai saat model dipotong. */
  potong(aktif: boolean): void;
  waktu(t: number): void;
  bayangan(): void;
  ukuran(w: number, h: number): void;
  /** cepat = tanpa oklusi ambien dan tanpa memperbarui pantulan sungai (saat kamera bergerak). */
  render(camera: PerspectiveCamera, cepat?: boolean): void;
  /** Latar polos untuk tampilan teknis (per lantai, sorotan); null = langit dan lingkungan kembali. */
  polos(warna: string | null): void;
  /** Bahan permukaan bertekstur untuk objek tambahan (tanah kerja, jalan sementara). */
  bahan(n: string, warna?: string): MeshStandardMaterial;
  dispose(): void;
}

const SUASANA = {
  siang: { matahari: '#fff0d8', kuat: 3.7, arah: [0.83, 1.02, 0.56], putar: 0, env: 0.95, latar: 1.0, kabut: '#b9cbd8', padat: 0.0011, malam: 0, pajanan: 1.0 },
  senja: { matahari: '#ff9d63', kuat: 1.5, arah: [-0.75, 0.34, 0.42], putar: 2.55, env: 0.42, latar: 0.85, kabut: '#6f6a88', padat: 0.0014, malam: 1, pajanan: 1.0 },
} as const;

const N_EL = 1024; // lebar tekstur data elemen
const BETON = new Set(['beton', 'beton_pondasi', 'inti']);
const DATAR = new Set(['rumput', 'lereng', 'aspal', 'paving', 'marka_putih', 'marka_kuning', 'granit', 'vinil', 'epoksi', 'plafon', 'atap', 'dek']);
const ANGKAT = new Set(['kaca_pita', 'kaca_tirai', 'panel_putih', 'panel_abu', 'panel_tua', 'aluminium', 'pintu', 'kaca_pintu', 'krom', 'mep', 'louver', 'tangki', 'baja', 'biru', 'putih']);

const UMUM = /* glsl */ `
  uniform float uMinggu, u4d, uMalam, uPotong;
  float acak(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float derau(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(acak(i), acak(i + vec2(1, 0)), f.x), mix(acak(i + vec2(0, 1)), acak(i + vec2(1, 1)), f.x), f.y); }
`;
const VTX_AWAL = /* glsl */ `
  attribute float aEl; uniform sampler2D uEl; uniform float uMinggu, u4d;
  varying vec3 vDunia, vNd; varying vec4 vEl;
`;
const vtxAkhir = (angkat: boolean) => /* glsl */ `
  vEl = texelFetch(uEl, ivec2(int(aEl) % ${N_EL}, int(aEl) / ${N_EL}), 0);
  vec4 dunia = modelMatrix * vec4(transformed, 1.);
  if (u4d > .5) {
    float maju = clamp((uMinggu - vEl.x) / max(vEl.y - vEl.x, .001), 0., 1.);
    ${angkat ? 'float s = 1. - clamp(maju * 1.6, 0., 1.); dunia.y += s * s * 7.;' : ''}
    gl_Position = projectionMatrix * viewMatrix * dunia;
    mvPosition = viewMatrix * dunia;
    if (uMinggu <= vEl.x) gl_Position = vec4(2., 2., 2., 1.);
  }
  vDunia = dunia.xyz;
`;
// Tahap pasang: beton = tulangan, bekisting, cor, lalu jadi; dinding = susunan bata ringan, lalu plester; bidang datar = dihampar.
const pasangFrag = (jenis: string) => /* glsl */ `
  float tahap = 1.; vec3 warnaPasang = vec3(0.); float pakaiPasang = 0.;
  if (u4d > .5) {
    tahap = clamp((uMinggu - vEl.x) / max(vEl.y - vEl.x, .001), 0., 1.);
    if (tahap < 1.) {
      float tinggi = (vDunia.y - vEl.z) / max(vEl.w - vEl.z, .02);
      vec3 an = abs(vNd);
      vec2 b = an.y > .6 ? vDunia.xz : an.x > an.z ? vDunia.zy : vDunia.xy;
      ${jenis === 'beton' ? `
      if (tahap < .36) {
        if (vEl.w - vEl.z > 1. && tinggi > tahap / .3) discard;
        vec2 g = abs(fract(b / .22) - .5) * .22; float w = max(.014, fwidth(b.x) * .7);
        if (min(g.x, g.y) > w) discard;
        warnaPasang = vec3(.20, .105, .06); pakaiPasang = 1.;
      } else if (tahap < .62 || tinggi > (tahap - .62) / .3) {
        vec2 pn = fract(b / vec2(1.22, 1.22)); float sm = step(.985, max(pn.x, pn.y));
        float serat = derau(b * vec2(3., 46.)) * .25 + .8;
        warnaPasang = mix(vec3(.47, .27, .115) * serat, vec3(.16, .085, .03), sm); pakaiPasang = 1.;
      } else { warnaPasang = vec3(.17, .175, .175); pakaiPasang = 1. - smoothstep(.9, 1., tahap); }` : ''}
      ${jenis === 'dinding' ? `
      if (tahap < .62) {
        if (tinggi > tahap / .6) discard;
        vec2 q = b / vec2(.6, .2); q.x += mod(floor(q.y), 2.) * .5; vec2 r = fract(q);
        float nat = step(.97, r.x) + step(.93, r.y);
        warnaPasang = mix(vec3(.62, .62, .59) * (.9 + .15 * acak(floor(q))), vec3(.33, .32, .3), min(nat, 1.)); pakaiPasang = 1.;
      } else if (tinggi > (tahap - .62) / .3) { warnaPasang = vec3(.56, .56, .53); pakaiPasang = 1.; }` : ''}
      ${jenis === 'datar' ? 'if (!gl_FrontFacing || derau(vDunia.xz * .35) * .6 + derau(vDunia.xz * 1.7) * .4 > tahap * 1.05) discard;' : ''}
      ${jenis === 'naik' ? 'if (tinggi > tahap * 1.02) discard;' : ''}
    }
  }
`;

/** Warna permukaan menurut nama bahan (posisi dunia, tanpa UV). */
function permukaan(n: string): { warna: string; kasar?: string; pancar?: string } {
  const lum = 'dot(tx, vec3(.3, .59, .11))';
  if (BETON.has(n) || n === 'dek' || n === 'atap') {
    return { warna: `vec3 tx = petak(uTx, .25); diffuseColor.rgb *= clamp(${lum} / .25, .55, 1.35) * (.9 + .2 * derau(bid * .35));` };
  }
  if (n === 'rumput' || n === 'lereng') {
    return { warna: 'vec3 tx = petak(uTx, .3); vec3 t2 = petak(uTx, .043); float mk = derau(vDunia.xz * .035) * .6 + derau(vDunia.xz * .21) * .4; diffuseColor.rgb = tx * (.55 + t2 * 3.6) * mix(vec3(.80, .98, .72), vec3(1.05, 1.02, .82), mk) * 1.05;' };
  }
  if (n === 'aspal') return { warna: 'vec3 tx = petak(uTx, .11); vec3 t2 = petak(uTx, .63); diffuseColor.rgb = mix(tx, t2, .65) * (.8 + .35 * derau(bid * .13));' };
  if (n === 'paving') return { warna: `vec3 tx = petak(uTx, .3); diffuseColor.rgb = mix(vec3(${lum}), tx, .45) * 1.25;` };
  if (n === 'tanah') return { warna: 'vec3 tx = petak(uTx, .16); vec3 t2 = petak(uTx, .037); diffuseColor.rgb = mix(tx, vec3(.27, .15, .085) * (.7 + t2 * 1.6), .62);' };
  if (n === 'batu') return { warna: 'diffuseColor.rgb = petak(uTx, .35) * .8;' };
  if (n.startsWith('panel_')) {
    const [a, b] = n === 'panel_putih' ? [1.2, 0.9] : [1.2, 0.6];
    return {
      warna: `vec2 q = bid / vec2(${a}, ${b.toFixed(1)}); vec2 fq = fract(q), aa = fwidth(q) + .0001; vec2 lb = vec2(.012 / ${a}, .012 / ${b.toFixed(1)});
        vec2 nt = smoothstep(lb + aa, lb, min(fq, 1. - fq)) * clamp(lb / aa * 1.6, .12, 1.);
        float ubin = acak(floor(q)); diffuseColor.rgb *= (.965 + .055 * ubin) * (1. - .62 * max(nt.x, nt.y));`,
      kasar: 'roughnessFactor *= .85 + .35 * ubin;',
    };
  }
  if (n === 'granit' || n === 'vinil') return { warna: 'vec2 q = bid / .6; vec2 aa = fwidth(q) + .0001; vec2 fq = fract(q); vec2 nt = smoothstep(vec2(.006) + aa, vec2(.006), min(fq, 1. - fq)) * clamp(.012 / aa, 0., 1.); diffuseColor.rgb *= (.95 + .07 * acak(floor(q))) * (1. - .4 * max(nt.x, nt.y));' };
  if (n === 'pintu') return { warna: 'diffuseColor.rgb *= .78 + .4 * derau(vec2((vDunia.x + vDunia.z) * 55., vDunia.y * 2.2));' };
  if (n === 'kaca_pita' || n === 'kaca_tirai') {
    // ruang semu di balik kaca: sinar pandang dilacak ke kotak ruang 3 m x tinggi lantai x 5 m
    return {
      warna: '',
      pancar: /* glsl */ `
        vec3 an2 = abs(vNd); bool sx = an2.x > an2.z; vec3 pd = normalize(vDunia - cameraPosition);
        if (an2.y < .5 && uPotong < .5) {
          float lebar = 3., dalam = 5.;
          float lt = ${n === 'kaca_pita' ? 'vEl.z - 1.0' : 'floor((vDunia.y - .001) / 4.35) * 4.35'}, at = ${n === 'kaca_pita' ? 'vEl.w + .75' : 'lt + 3.6'};
          float u = sx ? vDunia.z : vDunia.x; vec2 id = vec2(floor(u / lebar), floor(vDunia.y / 2.1) + (sx ? 40. : 0.) + (vNd.x + vNd.z > 0. ? 90. : 0.));
          vec3 ro = vec3(fract(u / lebar) * lebar, vDunia.y - lt, 0.), rd = vec3(sx ? pd.z : pd.x, pd.y, abs(sx ? pd.x : pd.z)) + 1e-5;
          vec3 kt = vec3(lebar, at - lt, dalam); vec3 tt = max((step(0., rd) * kt - ro) / rd, 0.);
          float t = min(tt.x, min(tt.y, tt.z)); vec3 h = ro + rd * t;
          float a1 = acak(id), a2 = acak(id + 7.7), a3 = acak(id + 13.1);
          vec3 dd = mix(vec3(.72, .70, .64), vec3(.60, .68, .70), a2), wr;
          if (t == tt.y) { if (rd.y > 0.) { vec2 l = abs(fract(h.xz / vec2(1.5, 1.7)) - .5); wr = vec3(.72) + step(l.x, .3) * step(l.y, .07) * vec3(2.2); } else wr = vec3(.36, .37, .36); }
          else if (t == tt.z) { wr = dd; if (h.y < 2.1 && abs(h.x - 1. - a3) < .45) wr = vec3(.33, .22, .14); if (h.y > 1.1 && h.y < 1.35) wr *= .82; }
          else wr = dd * .82;
          if (h.y < .85 && h.z > 1. && h.z < 3.4) wr = mix(wr, vec3(.75, .8, .82), .55);
          wr *= mix(1., .45, h.z / dalam);
          float hid = step(.42, a1); float hangat = step(.5, a3);
          vec3 lampu = mix(vec3(.85, .95, 1.), vec3(1., .74, .43), hangat);
          float terang = mix(.085 + .10 * a2, hid * (.75 + .55 * a2) + .012, uMalam);
          vec3 isi = wr * lampu * terang;
          float tirai = at - lt - 1.2 - 1.1 * step(.55, a2) * a1;
          if (ro.y > tirai + .4 && a2 > .3) isi = mix(vec3(.62, .62, .58) * mix(.17, .10 + hid * .55, uMalam) * lampu, isi, .12) * (.88 + .12 * step(.5, fract(ro.y * 14.)));
          float fr = pow(1. - clamp(abs(dot(pd, vNd)), 0., 1.), 4.);
          totalEmissiveRadiance += isi * (1. - .85 * fr) * ${n === 'kaca_pita' ? 'vec3(.92, .98, 1.)' : 'vec3(.62, .84, 1.)'};
        }`,
    };
  }
  if (n === 'lampu') return { warna: '', pancar: 'totalEmissiveRadiance += vec3(1., .78, .48) * (.15 + uMalam * 9.);' };
  if (n === 'lampu_merah') return { warna: '', pancar: 'totalEmissiveRadiance += vec3(.5, .02, .01) * (.1 + uMalam * .6);' };
  // hanya muka depan yang terang; sisi tebal huruf dibuat gelap supaya tulisan terbaca dari samping
  if (n === 'biru') {
    const muka = 'float muka = max(step(.9, ab.z), step(.9, ab.x) * step(8.0, vDunia.x));';
    return { warna: `${muka} diffuseColor.rgb *= mix(.22, 1., muka);`, pancar: 'totalEmissiveRadiance += vec3(.10, .30, .85) * uMalam * mix(.05, 2.4, muka);' };
  }
  if (n === 'putih') return { warna: '', pancar: 'totalEmissiveRadiance += vec3(1.) * uMalam * 2.;' };
  return { warna: '' };
}
const TEKSTUR: Record<string, string> = {
  beton: 'beton', beton_pondasi: 'beton', inti: 'beton', dek: 'beton', atap: 'beton', rumput: 'rumput', lereng: 'rumput', aspal: 'aspal',
  paving: 'paving', tanah: 'tanah', batu: 'batu',
};
const PETAK = /* glsl */ `uniform sampler2D uTx; varying vec3 vDunia, vNd; varying vec4 vEl;
  vec3 petak(sampler2D s, float k){ vec3 a = abs(vNd); vec2 p = a.y > .55 ? vDunia.xz : a.x > a.z ? vDunia.zy : vDunia.xy; return texture2D(s, p * k).rgb; }`;

export function buatStudio(renderer: WebGLRenderer, url: (nama: string) => string, mutu: 'tinggi' | 'hemat', planes: Plane[] = []): Studio {
  const scene = new Scene();
  const buang: { dispose(): void }[] = [];
  const simpan = <T extends { dispose(): void }>(x: T) => (buang.push(x), x);
  const tinggi = mutu === 'tinggi';
  renderer.toneMapping = NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;

  const kosong = simpan(new DataTexture(new Float32Array(4), 1, 1, RGBAFormat, FloatType));
  const seragam = {
    uEl: { value: kosong as DataTexture }, uMinggu: { value: 0 }, u4d: { value: 0 }, uMalam: { value: 0 }, uPotong: { value: 0 },
  };
  const pemuat = new TextureLoader();
  const gambar = new Map<string, Promise<Texture>>();
  const tekstur = (n: string) => {
    let t = gambar.get(n);
    if (!t) {
      t = pemuat.loadAsync(url(`${n}.webp`)).then((x) => {
        x.colorSpace = SRGBColorSpace;
        x.wrapS = x.wrapT = RepeatWrapping;
        x.anisotropy = tinggi ? 8 : 2;
        return simpan(x);
      });
      gambar.set(n, t);
    }
    return t;
  };
  const tunggu: Promise<unknown>[] = [];

  const jenis = (n: string) => (BETON.has(n) ? 'beton' : n === 'dinding' ? 'dinding' : DATAR.has(n) ? 'datar' : ANGKAT.has(n) ? 'angkat' : 'naik');
  /** elemen = false: permukaan tanpa data elemen (tanah, jalan luar). */
  const tambal = (m: MeshStandardMaterial, n: string, elemen = true) => {
    const s = permukaan(n);
    const tx = { value: null as Texture | null };
    if (TEKSTUR[n]) tunggu.push(tekstur(TEKSTUR[n]).then((x) => (tx.value = x)));
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, seragam, { uTx: tx });
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>\n${elemen ? VTX_AWAL : 'varying vec3 vDunia, vNd; varying vec4 vEl;'}`)
        .replace('#include <project_vertex>', `#include <project_vertex>\nvNd = normalize(mat3(modelMatrix) * objectNormal);
          ${elemen ? vtxAkhir(jenis(n) === 'angkat') : 'vEl = vec4(0.); vDunia = (modelMatrix * vec4(transformed, 1.)).xyz;'}`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>\n${UMUM}${PETAK}`)
        .replace('#include <map_fragment>', `
          vec3 ab = abs(vNd); vec2 bid = ab.y > .55 ? vDunia.xz : ab.x > ab.z ? vDunia.zy : vDunia.xy;
          ${elemen ? pasangFrag(jenis(n)) : ''}
          ${s.warna}
          ${elemen ? 'diffuseColor.rgb = mix(diffuseColor.rgb, warnaPasang, pakaiPasang);' : ''}`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${s.kasar ?? ''}`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${s.pancar ?? ''}`)
        // sisi dalam benda terlihat hanya saat dipotong: diisi warna arsir gelap
        .replace('#include <opaque_fragment>', `#include <opaque_fragment>
          if (uPotong > .5 && !gl_FrontFacing) { float ar = step(.5, fract((gl_FragCoord.x + gl_FragCoord.y) / 9.)); gl_FragColor = vec4(mix(vec3(.05, .06, .065), vec3(.11, .12, .125), ar), 1.); }`);
    };
    m.customProgramCacheKey = () => `studio-${n}-${elemen}`;
    return m;
  };
  const bayang = new Map<string, MeshDepthMaterial>();
  const bahanBayang = (n: string) => {
    const j = jenis(n);
    let m = bayang.get(j);
    if (!m) {
      m = simpan(new MeshDepthMaterial({ depthPacking: RGBADepthPacking, side: DoubleSide }));
      m.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, seragam);
        sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${VTX_AWAL}`)
          .replace('#include <project_vertex>', `#include <project_vertex>\nvNd = vec3(0., 1., 0.);${vtxAkhir(j === 'angkat')}`);
      };
      m.customProgramCacheKey = () => `studio-bayang-${j}`;
      bayang.set(j, m);
    }
    return m;
  };
  const luar = (n: string, warna = '#ffffff', kasar = 1) => simpan(tambal(new MeshStandardMaterial({ color: warna, roughness: kasar, side: DoubleSide }), n, false));

  // ------------------------------------------------------------ cahaya dan langit
  const matahari = new DirectionalLight('#fff', 3);
  matahari.castShadow = true;
  matahari.shadow.mapSize.setScalar(tinggi ? 4096 : 2048);
  Object.assign(matahari.shadow.camera, { left: -105, right: 105, top: 85, bottom: -85, near: 10, far: 420 });
  matahari.shadow.bias = -0.0004;
  matahari.shadow.normalBias = 0.06;
  scene.add(matahari, matahari.target);
  const pmrem = simpan(new PMREMGenerator(renderer));
  const langit = {} as Record<Suasana, { env: Texture; latar: Texture }>;
  const muatLangit = async (s: Suasana) => {
    if (langit[s]) return;
    const [hdr, latar] = await Promise.all([new HDRLoader().loadAsync(url(`cahaya-${s}.hdr`)), pemuat.loadAsync(url(`langit-${s}.webp`))]);
    if (s === 'senja') { // cahaya langit dibuat lebih netral supaya dinding putih tidak menjadi merah muda
      const d = hdr.image.data as unknown as Uint16Array;
      for (let i = 0; i < d.length; i += 4) {
        const w = [0, 1, 2].map((k) => DataUtils.fromHalfFloat(d[i + k])), l = w[0] * 0.21 + w[1] * 0.72 + w[2] * 0.07;
        for (let k = 0; k < 3; k++) d[i + k] = DataUtils.toHalfFloat(l + (w[k] - l) * 0.4);
      }
    }
    hdr.mapping = latar.mapping = EquirectangularReflectionMapping;
    latar.colorSpace = SRGBColorSpace;
    langit[s] = { env: simpan(pmrem.fromEquirectangular(hdr).texture), latar: simpan(latar) };
    hdr.dispose();
  };
  let kini: Suasana = 'siang';
  let warnaPolos: string | null = null;
  const terapPolos = () => {
    scene.background = new Color(warnaPolos!);
    scene.backgroundIntensity = 1;
    scene.fog = null;
    if (langit[kini]) scene.environment = langit[kini].env;
    scene.environmentIntensity = SUASANA[kini].env * 1.15;
  };
  const suasana = (s: Suasana) => {
    kini = s;
    const p = SUASANA[s];
    matahari.color.set(p.matahari);
    matahari.intensity = p.kuat;
    matahari.position.set(...(p.arah as unknown as [number, number, number])).normalize().multiplyScalar(210);
    matahari.position.z -= 8;
    matahari.target.position.set(0, 4, -8);
    seragam.uMalam.value = p.malam;
    scene.fog = new FogExp2(p.kabut, p.padat);
    renderer.toneMappingExposure = p.pajanan;
    const pasang = () => {
      if (kini !== s || !langit[s]) return;
      if (warnaPolos) return terapPolos();
      scene.environment = langit[s].env;
      scene.background = langit[s].latar;
      scene.environmentRotation = scene.backgroundRotation = new Euler(0, p.putar, 0);
      scene.environmentIntensity = p.env;
      scene.backgroundIntensity = p.latar;
    };
    pasang();
    renderer.shadowMap.needsUpdate = true;
    return muatLangit(s).then(pasang);
  };

  // ------------------------------------------------------------ lingkungan luar: tanah, sungai, jalan, pohon latar
  const lingkungan = new Group();
  const pohonTapak = new Group();
  scene.add(lingkungan, pohonTapak);
  const MUKA = -0.93, AIR = -6.43, TEPI = 25.2, SEBERANG = 285;
  const LERENG = [21.5, 20.5, 19, 16.5, 14.5, 15, 17.5]; // lebar lereng tiap 20 m (TP-Lereng di IFC)
  const lebarLereng = (x: number) => {
    const u = Math.min(6, Math.max(0, (x + 60) / 20)), i = Math.min(5, Math.floor(u));
    return LERENG[i] + (LERENG[i + 1] - LERENG[i]) * (u - i);
  };
  const garisAir = (x: number) => { let a = TEPI, b = TEPI + 45; for (let i = 0; i < 20; i++) { const m = (a + b) / 2; if (profil(x, m) > AIR) a = m; else b = m; } return a; };
  const profil = (x: number, z: number): number => {
    const goyang = Math.sin(x * 0.013) * 5 + Math.sin(x * 0.041 + 1) * 2;
    const jauh = Math.min(1, Math.max(0, Math.hypot(Math.max(0, Math.abs(x) - 75), Math.max(0, -z - 80)) / 60));
    const ombak = (Math.sin(x * 0.031 + z * 0.017) + Math.sin(z * 0.043 - x * 0.011)) * 0.55 * jauh;
    if (z <= TEPI) return MUKA + ombak * Math.min(1, (TEPI - z) / 20);
    const lebar = lebarLereng(x) * (1 - jauh) + (20 + goyang) * jauh;
    if (z < TEPI + lebar + 10) return MUKA - Math.min(1, (z - TEPI) / lebar) * 6 - Math.max(0, z - TEPI - lebar) * 0.3;
    if (z < SEBERANG + goyang * 2) return -10;
    return Math.min(MUKA + 0.6, -10 + (z - SEBERANG - goyang * 2) * 0.5) + ombak;
  };
  const petakTanah = () => {
    const xs: number[] = [], zs: number[] = [];
    const isi = (a: number[], b: [number, number, number][]) => b.forEach(([p, q, s]) => { for (let v = p; v < q - 1e-6; v += s) a.push(v); });
    isi(xs, [[-1300, -300, 50], [-300, -70, 11.5], [-70, 70, 10], [70, 300, 11.5], [300, 1301, 50]]);
    isi(zs, [[-1300, -300, 50], [-300, -64.8, 11.76], [-64.8, 25.2, 90], [25.2, 60, 2.9], [60, 270, 35], [270, 330, 4], [330, 1301, 60]]);
    const pos: number[] = [], idx: number[] = [];
    zs.forEach((z) => xs.forEach((x) => {
      const dlm = Math.abs(x) <= 70 && z > TEPI && z < 48;
      pos.push(x, profil(x, z) - (dlm ? 0.5 : 0), z);
    }));
    const n = xs.length;
    for (let j = 0; j < zs.length - 1; j++) for (let i = 0; i < n - 1; i++) {
      if (Math.abs(xs[i] + 5) < 70 && xs[i] >= -70 && xs[i] < 70 && Math.abs(zs[j] + 64.8) < 0.01) continue; // tapak: dari IFC
      const a = j * n + i;
      idx.push(a, a + n, a + 1, a + 1, a + n, a + n + 1);
    }
    const g = simpan(new BufferGeometry());
    g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const m = new Mesh(g, luar('rumput'));
    m.receiveShadow = true;
    return m;
  };
  const lembar = (w: number, d: number, x: number, y: number, z: number, m: Material) => {
    const g = simpan(new PlaneGeometry(w, d));
    g.rotateX(-Math.PI / 2);
    const o = new Mesh(g, m);
    o.position.set(x, y, z);
    o.receiveShadow = true;
    lingkungan.add(o);
    return o;
  };
  lingkungan.add(petakTanah());
  // jalan umum di utara tapak, trotoar, dan marka
  lembar(2600, 9, 0, MUKA + 0.05, -72.5, luar('aspal'));
  const trotoar = luar('beton', '#c4c1b8', 0.9);
  lembar(2600, 1.8, 0, MUKA + 0.11, -66.9, trotoar);
  lembar(2600, 1.8, 0, MUKA + 0.11, -78.1, trotoar);
  const cat = simpan(new MeshStandardMaterial({ color: '#e9e7df', roughness: 0.8 }));
  const garis = new InstancedMesh(simpan(new PlaneGeometry(3, 0.14).rotateX(-Math.PI / 2)), cat, 130);
  for (let i = 0; i < 130; i++) garis.setMatrixAt(i, new Matrix4().makeTranslation((i - 65) * 8, MUKA + 0.065, -72.5));
  lingkungan.add(garis);

  // tepi batu di garis air
  const tepi = new BufferGeometry(), tp: number[] = [], ti: number[] = [];
  for (let i = 0; i <= 200; i++) {
    const x = -700 + i * 7, z0 = garisAir(x) - 3.4 + Math.sin(x * 0.21) * 0.35;
    [[0, 0.05], [1.2, 0.42], [4.2, 0.4], [8, 0.1]].forEach(([d, y]) => tp.push(x, profil(x, z0 + d) + y + (Math.abs(x) < 78 ? 0.15 : 0), z0 + d));
    if (i) for (let k = 0; k < 3; k++) { const a = (i - 1) * 4 + k, b = i * 4 + k; ti.push(a, a + 1, b, b, a + 1, b + 1); }
  }
  tepi.setAttribute('position', new BufferAttribute(new Float32Array(tp), 3));
  tepi.setIndex(ti);
  tepi.computeVertexNormals();
  const batu = new Mesh(simpan(tepi), luar('batu'));
  batu.receiveShadow = true;
  lingkungan.add(batu);

  // sungai: pantulan cermin pada mutu tinggi, pantulan langit saja pada mutu hemat
  let air: Water | null = null;
  const riak = (() => {
    const n = 256, d = new Uint8Array(n * n * 4);
    const h = (x: number, y: number) => {
      let v = 0;
      for (const [a, b, k, f] of [[1, 3, 1, 0], [4, 2, 0.6, 1], [7, 9, 0.36, 2], [13, 5, 0.25, 4], [11, 19, 0.16, 3], [29, 23, 0.09, 5]]) {
        v += Math.sin(((x * a + y * b) / n) * Math.PI * 2 + f) * k + Math.sin(((x * b - y * a) / n) * Math.PI * 2 + f * 2) * k * 0.8;
      }
      return v;
    };
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const v = new Vector3((h(x - 1, y) - h(x + 1, y)) * 2.2, (h(x, y - 1) - h(x, y + 1)) * 2.2, 1).normalize();
      d.set([(v.x * 0.5 + 0.5) * 255, (v.y * 0.5 + 0.5) * 255, (v.z * 0.5 + 0.5) * 255, 255], (y * n + x) * 4);
    }
    const t = simpan(new DataTexture(d, n, n, RGBAFormat));
    t.wrapS = t.wrapT = RepeatWrapping;
    t.magFilter = LinearFilter;
    t.minFilter = LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.needsUpdate = true;
    return t;
  })();
  const bidangAir = simpan(new PlaneGeometry(2600, 262));
  let segar = true;
  if (tinggi) {
    air = new Water(bidangAir, { textureWidth: 1024, textureHeight: 1024, waterNormals: riak, sunDirection: new Vector3(0, 1, 0), sunColor: 0x000000, waterColor: 0x2c3a30, distortionScale: 0.9, fog: true });
    (air.material as unknown as { uniforms: { size: { value: number } } }).uniforms.size.value = 5;
    const asli = air.onBeforeRender;
    air.onBeforeRender = (...a) => { if (segar) { segar = false; asli.apply(air!, a); } };
    simpan(air.material as Material);
    air.rotation.x = -Math.PI / 2;
    air.position.set(0, AIR, 40 + 128);
    lingkungan.add(air);
  } else {
    riak.repeat.set(90, 9);
    const m = new Mesh(bidangAir, simpan(new MeshStandardMaterial({ color: '#33453f', roughness: 0.12, metalness: 0.1, normalMap: riak, normalScale: new Vector2(0.35, 0.35) })));
    m.rotation.x = -Math.PI / 2;
    m.position.set(0, AIR, 168);
    lingkungan.add(m);
  }

  // pohon: kartu daun dengan normal tajuk; dekat rinci, jauh ringkas
  const cetak: Record<string, BufferGeometry> = {};
  const daun = ['a', 'b'].map((k) => {
    const m = simpan(new MeshStandardMaterial({ alphaTest: 0.42, side: DoubleSide, roughness: 0.75, color: '#ffffff' }));
    m.onBeforeCompile = (sh) => { // normal tajuk tidak dibalik di sisi belakang kartu
      sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);');
    };
    tunggu.push(tekstur(`daun-${k}`).then((t) => { m.map = t; m.needsUpdate = true; }));
    return m;
  });
  const kulit = simpan(new MeshStandardMaterial({ color: '#5d4a38', roughness: 1 }));
  let benih = 11;
  const acak = () => ((benih = (benih * 16807) % 2147483647) - 1) / 2147483646;
  const tanam = (induk: Group, titik: Pohon[], dekat: boolean, bayanganPohon: boolean) => {
    for (const [k, nama] of ['a', 'b'].entries()) {
      const milik = titik.filter((_, i) => (i * 7 + (i >> 2)) % 5 < 3 === (k === 1));
      if (!milik.length) continue;
      const q = new Quaternion(), s = new Vector3(), p = new Vector3(), m4 = new Matrix4(), c = new Color();
      const daunI = new InstancedMesh(cetak[`daun${dekat ? '' : 'jauh'}_${nama}`], daun[k], milik.length);
      const batangI = new InstancedMesh(cetak[`batang${dekat ? '' : 'jauh'}_${nama}`], kulit, milik.length);
      milik.forEach(([x, y, z, h], i) => {
        q.setFromAxisAngle(new Vector3(0, 1, 0), acak() * 6.283);
        const f = (h / 6) * (0.9 + acak() * 0.3);
        m4.compose(p.set(x, y, z), q, s.set(f * (0.95 + acak() * 0.25), f, f * (0.95 + acak() * 0.25)));
        daunI.setMatrixAt(i, m4);
        batangI.setMatrixAt(i, m4);
        const t = 0.72 + acak() * 0.4;
        daunI.setColorAt(i, c.setRGB(t * (0.9 + acak() * 0.25), t, t * 0.82));
      });
      for (const o of [daunI, batangI]) {
        o.castShadow = bayanganPohon;
        o.receiveShadow = bayanganPohon;
        induk.add(o);
      }
    }
  };
  const muatPohon = Promise.all(['a', 'b'].map((k) => new GLTFLoader().loadAsync(url(`pohon-${k}.glb`)))).then((g) => g.forEach((x) => x.scene.traverse((o) => {
    if (o instanceof Mesh) cetak[o.name] = simpan(o.geometry);
  }))).then(() => {
    const dekat: Pohon[] = [], jauh: Pohon[] = [];
    const n = tinggi ? 1050 : 420;
    for (let i = 0; i < n * 3 && jauh.length < n; i++) {
      const sisi = acak();
      const x = (acak() * 2 - 1) * (sisi < 0.4 ? 520 : 700);
      // hutan kebun di utara jalan, sabuk seberang sungai, dan kedua sisi tapak
      const z = sisi < 0.52 ? -92 - acak() ** 1.5 * 420 : sisi < 0.8 ? 292 + acak() * 60 : -60 + acak() * 78;
      if (sisi >= 0.8 && Math.abs(x) < 84) continue;
      const y = profil(x, z) - 0.15, h = 6 + acak() * 6;
      if (tinggi && z > -140 && z < 60 && Math.abs(x) < 170 && dekat.length < 46) dekat.push([x, y, z, h]);
      else jauh.push([x, y, z, h * 1.15]);
    }
    tanam(lingkungan, dekat, true, true);
    tanam(lingkungan, jauh, false, false);
  });
  tunggu.push(muatPohon);

  // ------------------------------------------------------------ model
  const meshes: Mesh[] = [];
  let ids: string[] = [];
  let data = new Float32Array(4);
  const muatModel = Promise.all([new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url('model.glb')), fetch(url('model.json')).then((r) => r.json()) as Promise<{ pohon: Pohon[] }>, muatPohon]).then(([gltf, info]) => {
    daftarkan(gltf.scene, false);
    tanam(pohonTapak, info.pohon, tinggi, true);
  });
  /** Pasang bahan studio dan nomor elemen (untuk 4D) pada semua mesh sebuah glb. */
  function daftarkan(akar: Object3D, mep: boolean) {
    const urut = new Map(ids.map((id, i) => [id, i]));
    akar.updateMatrixWorld(true);
    const baru: Mesh[] = [];
    akar.traverse((o) => { if (o instanceof Mesh) baru.push(o); });
    meshes.push(...baru);
    const lama = ids.length;
    const batas: number[][] = ids.map(() => []);
    const bahan = new Map<string, MeshStandardMaterial>();
    const p = new Vector3();
    for (const m of baru) {
      simpan(m.geometry);
      const kunci = String(m.userData.bahan), n = mep ? 'mep' : kunci;
      const idx = m.geometry.index!.array, pos = m.geometry.getAttribute('position');
      const el = new Float32Array(pos.count);
      for (const [id, a, k] of m.userData.elemen as RentangEl[]) {
        let u = urut.get(id);
        if (u === undefined) { u = urut.size; urut.set(id, u); batas.push([Infinity, -Infinity]); }
        const b = batas[u];
        for (let i = a * 3; i < (a + k) * 3; i++) {
          el[idx[i]] = u;
          const y = p.fromBufferAttribute(pos, idx[i]).applyMatrix4(m.matrixWorld).y;
          if (y < b[0]) b[0] = y;
          if (y > b[1]) b[1] = y;
        }
      }
      m.geometry.setAttribute('aEl', new BufferAttribute(el, 1));
      let mat = bahan.get(kunci);
      if (!mat) {
        mat = simpan((m.material as MeshStandardMaterial).clone());
        mat.side = DoubleSide;
        mat.clippingPlanes = planes;
        mat.envMapIntensity = n.startsWith('kaca') ? 1.15 : 1;
        if (n === 'kaca_pita' || n === 'kaca_tirai') mat.color.multiplyScalar(0.35);
        tambal(mat, n);
        bahan.set(kunci, mat);
      }
      (m.material as Material).dispose();
      m.material = mat;
      m.customDepthMaterial = bahanBayang(n);
      m.castShadow = !mep && !['air', 'rumput', 'lereng', 'marka_putih', 'marka_kuning', 'aspal'].includes(n);
      m.receiveShadow = true;
      if (n === 'air') m.userData.sembunyi = true; // digantikan sungai penuh
    }
    ids = [...urut.keys()];
    const baris = Math.ceil(ids.length / N_EL);
    const sebelum = data;
    data = new Float32Array(N_EL * baris * 4);
    if (lama) data.set(sebelum.subarray(0, lama * 4));
    batas.forEach(([a, b], i) => { if (i >= lama) data.set([0, 1, a, b], i * 4); });
    const t = simpan(new DataTexture(data, N_EL, baris, RGBAFormat, FloatType));
    t.magFilter = t.minFilter = NearestFilter;
    t.needsUpdate = true;
    seragam.uEl.value = t;
    scene.add(akar);
    return baru;
  }
  let bayangLalu = 0;
  const siap = Promise.all([muatModel, suasana('siang'), ...tunggu]).then(() => { renderer.shadowMap.needsUpdate = true; });

  // ------------------------------------------------------------ gambar akhir: oklusi ambien, pendar lampu, tone mapping
  let sasaran: WebGLRenderTarget | null = null, kerja: WebGLRenderTarget | null = null, gtao: GTAOPass | null = null, pendar: UnrealBloomPass | null = null;
  const keluar = tinggi ? new OutputPass() : null;
  if (keluar) keluar.renderToScreen = true;
  const ukuran = (w: number, h: number) => {
    if (!tinggi) return;
    const r = renderer.getPixelRatio(), W = Math.max(1, Math.round(w * r)), H = Math.max(1, Math.round(h * r));
    if (!sasaran) {
      sasaran = simpan(new WebGLRenderTarget(W, H, { type: HalfFloatType, samples: 4 }));
      sasaran.depthTexture = new DepthTexture(W, H, UnsignedIntType);
      kerja = simpan(new WebGLRenderTarget(W, H, { type: HalfFloatType }));
      gtao = simpan(new GTAOPass(scene, new PerspectiveCamera(), W, H));
      gtao.setGBuffer(sasaran.depthTexture);
      gtao.updateGtaoMaterial({ radius: 1.6, distanceExponent: 1.4, thickness: 1.2, scale: 1.25, samples: 12 });
      gtao.blendIntensity = 0.85;
      pendar = simpan(new UnrealBloomPass(new Vector2(W / 2, H / 2), 0.34, 0.5, 1.0));
    } else {
      sasaran.setSize(W, H);
      kerja!.setSize(W, H);
      gtao!.setSize(W, H);
      pendar!.setSize(W / 2, H / 2);
    }
  };
  const render = (camera: PerspectiveCamera, cepat = false) => {
    segar = !cepat;
    if (!sasaran || !kerja || !gtao || !keluar) { renderer.render(scene, camera); return; }
    renderer.setRenderTarget(sasaran);
    renderer.clear();
    renderer.render(scene, camera);
    if (cepat) {
      renderer.setRenderTarget(null);
      keluar.render(renderer, null as never, sasaran, 0, false);
      return;
    }
    gtao.camera = camera;
    const u = gtao.gtaoMaterial.uniforms, d = gtao.pdMaterial.uniforms;
    u.cameraNear.value = camera.near;
    u.cameraFar.value = camera.far;
    d.cameraProjectionMatrixInverse.value.copy(camera.projectionMatrixInverse);
    gtao.render(renderer, kerja, sasaran, 0, false);
    if (seragam.uMalam.value > 0.3) pendar!.render(renderer, null as never, kerja, 0, false);
    renderer.setRenderTarget(null);
    keluar.render(renderer, null as never, kerja, 0, false);
  };

  return {
    scene, meshes, pohonTapak, lingkungan, siap, suasana, ukuran, render,
    tambah: async (nama) => daftarkan((await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url(nama))).scene, true),
    jadwal(r) {
      seragam.u4d.value = r ? 1 : 0;
      if (r) {
        ids.forEach((id, i) => { const x = r.get(id) ?? [1e6, 1e6 + 1]; data[i * 4] = x[0]; data[i * 4 + 1] = x[1]; });
        seragam.uEl.value.needsUpdate = true;
      }
      renderer.shadowMap.needsUpdate = true;
    },
    minggu(w) {
      seragam.uMinggu.value = w;
      const t = performance.now(); // bayangan paling sering 6x per detik saat animasi berjalan
      if (t - bayangLalu > 160) { bayangLalu = t; renderer.shadowMap.needsUpdate = true; }
    },
    polos(w) {
      if (w === warnaPolos) return;
      warnaPolos = w;
      lingkungan.visible = !w;
      if (w) terapPolos();
      else void suasana(kini);
    },
    bahan: (n, w) => luar(n, w),
    potong(a) { seragam.uPotong.value = a ? 1 : 0; },
    waktu(t) {
      if (air) (air.material as unknown as { uniforms: { time: { value: number } } }).uniforms.time.value = t * 0.35;
      else riak.offset.set(t * 0.01, t * 0.004);
    },
    bayangan() { renderer.shadowMap.needsUpdate = true; },
    dispose() {
      keluar?.dispose();
      scene.traverse((o: Object3D) => { if (o instanceof InstancedMesh) o.dispose(); });
      buang.forEach((x) => x.dispose());
    },
  };
}
