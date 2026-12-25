// Fungsi murni tab Koordinasi (tanpa DOM), diuji di test/koordinasi.test.ts.
export type Titik = [number, number, number];
export interface Kelompok {
  kode: string; uraian: string; kritis: boolean; awal: number; akhir: number; penetrasi_maks_m: number;
  status: string; tindakan: string; pemilik: string; titik_contoh: Titik[];
}
export interface Contoh {
  kode: string; set: string; unsur_a: string; unsur_b: string; penetrasi_m: number; luas_m2: number; titik: Titik;
}
export interface Aturan {
  kode: string; cek: string; nilai: number | null; batas: string; kritis: boolean; status: string; tindakan: string;
  pemilik: string; keterangan: string;
}
export interface Validasi { kode: string; butir: string; hasil: string; keterangan: string }
export interface Clash {
  status: string; sumber: string; ringkasan: { no: number; butir: string; nilai: string | number; keterangan: string }[];
  kelompok: Kelompok[]; contoh: Contoh[]; cek_aturan: Aturan[]; validasi_ifc: Validasi[];
}

const TERTUTUP = new Set(['diperbaiki', 'diterima', 'lolos']);

/** K-04b (pit di luar telapak cap) bukan pasangan clash geometri, jadi tidak masuk jumlah pasangan. */
const BUKAN_PASANGAN = new Set(['K-04b']);

export function ringkas(c: Clash) {
  const pasangan = c.kelompok.filter((k) => !BUKAN_PASANGAN.has(k.kode));
  const jumlah = (f: (k: Kelompok) => number) => pasangan.reduce((n, k) => n + f(k), 0);
  return {
    kelompok: c.kelompok.length,
    kritisTerbuka: c.kelompok.filter((k) => k.kritis && !TERTUTUP.has(k.status)).length,
    awal: jumlah((k) => k.awal),
    akhir: jumlah((k) => k.akhir),
    ifcLolos: c.validasi_ifc.filter((v) => v.hasil === 'lolos').length,
    ifcTotal: c.validasi_ifc.length,
  };
}

export function saringContoh(contoh: Contoh[], kode: string, cari: string) {
  const q = cari.trim().toLowerCase();
  return contoh.filter((x) => (!kode || x.kode === kode) && (!q || `${x.unsur_a} ${x.unsur_b} ${x.set}`.toLowerCase().includes(q)));
}

/** Rumus koordinat model.json: gltf = (x - ox, z - oz, -(y - oy)). */
export const keGltf = ([x, y, z]: Titik, [ox, oy, oz]: Titik): Titik => [x - ox, z - oz, -(y - oy)];
