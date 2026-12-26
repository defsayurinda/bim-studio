// Memadatkan data/model.glb dengan EXT_meshopt_compression tanpa mengubah urutan segitiga (rentang elemen tetap berlaku).
// Dipanggil pipa/model.py; bisa juga dijalankan sendiri: node padat.mjs ../data/model.glb
import { readFileSync, writeFileSync } from 'node:fs';
import { MeshoptEncoder } from 'meshoptimizer/encoder';
import { MeshoptDecoder } from 'meshoptimizer/decoder';

await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
const berkas = process.argv[2];
const b = readFileSync(berkas);
const n = b.readUInt32LE(12);
const j = JSON.parse(b.subarray(20, 20 + n));
if (j.extensionsUsed?.includes('EXT_meshopt_compression')) { console.log('sudah padat'); process.exit(0); }
const biner = b.subarray(28 + n);
const jenis = new Map();
for (const m of j.meshes) for (const p of m.primitives) {
  jenis.set(j.accessors[p.indices].bufferView, j.accessors[p.indices]);
}
const potong = [];
let panjang = 0, cadangan = 0;
const larik = (x, lebar) => (lebar === 4 ? new Uint32Array(x.buffer, 0, x.length >> 2) : new Uint16Array(x.buffer, 0, x.length >> 1));
// sama bila ketiga titiknya sama dan arah putarnya sama (penyandi boleh memutar titik awal)
const sama = (p, q, t) => [0, 1, 2].some((r) => p[t] === q[t + r] && p[t + 1] === q[t + (r + 1) % 3] && p[t + 2] === q[t + (r + 2) % 3]);
j.bufferViews.forEach((v, i) => {
  const a = jenis.get(i);
  const asli = new Uint8Array(biner.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength)); // salinan, rata alamat
  const lebar = a ? (a.componentType === 5125 ? 4 : 2) : v.byteStride;
  const jumlah = a ? a.count : v.byteLength / lebar;
  const mode = a ? 'TRIANGLES' : 'ATTRIBUTES';
  const isi = MeshoptEncoder.encodeGltfBuffer(asli.subarray(0, jumlah * lebar), jumlah, lebar, mode);
  const balik = new Uint8Array(jumlah * lebar);
  MeshoptDecoder.decodeGltfBuffer(balik, jumlah, lebar, isi, mode);
  if (a) { const p = larik(asli, lebar), q = larik(balik, lebar); for (let t = 0; t < jumlah; t += 3) if (!sama(p, q, t)) throw new Error(`segitiga berubah: ${i}/${t}`); }
  else if (Buffer.compare(Buffer.from(balik), Buffer.from(asli.buffer, 0, jumlah * lebar))) throw new Error(`titik berubah: ${i}`);
  v.extensions = { EXT_meshopt_compression: { buffer: 0, byteOffset: panjang, byteLength: isi.length, byteStride: lebar, mode, count: jumlah } };
  v.buffer = 1; v.byteOffset = cadangan; v.byteLength = jumlah * lebar;
  cadangan += Math.ceil(v.byteLength / 4) * 4;
  potong.push(Buffer.from(isi), Buffer.alloc(-isi.length & 3));
  panjang += isi.length + (-isi.length & 3);
});
j.buffers = [{ byteLength: panjang }, { byteLength: cadangan, extensions: { EXT_meshopt_compression: { fallback: true } } }];
for (const k of ['extensionsUsed', 'extensionsRequired']) j[k] = [...(j[k] ?? []), 'EXT_meshopt_compression'];
let t = Buffer.from(JSON.stringify(j)); t = Buffer.concat([t, Buffer.alloc(-t.length & 3, 32)]);
const kepala = Buffer.alloc(20); kepala.write('glTF'); kepala.writeUInt32LE(2, 4); kepala.writeUInt32LE(28 + t.length + panjang, 8);
kepala.writeUInt32LE(t.length, 12); kepala.writeUInt32LE(0x4e4f534a, 16);
const k2 = Buffer.alloc(8); k2.writeUInt32LE(panjang); k2.writeUInt32LE(0x004e4942, 4);
writeFileSync(berkas, Buffer.concat([kepala, t, k2, ...potong]));
console.log(`${berkas.split(/[\\/]/).pop()} ${(b.length / 1e6).toFixed(2)} -> ${((28 + t.length + panjang) / 1e6).toFixed(2)} MB`);
