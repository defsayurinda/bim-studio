// Data studi kasus dari pipa P1 (data/*.json). Dimuat saat tab Model dibuka.
import elemenUrl from '../../data/elemen.json?url';
import rabUrl from '../../data/rab.json?url';
import jadwalUrl from '../../data/jadwal.json?url';
import clashUrl from '../../data/clash.json?url';
import gambarUrl from '../../data/gambar.json?url';
import modelUrl from '../../data/model.json?url';

export interface Elemen {
  id: string; kelas: string; tipe: string; kategori: string; kelompok: string; lantai: string; level: number;
  dimensi?: Record<string, number>; volume_m3?: number; mutu?: string; sumber_desain?: string; rab?: string[];
}
export interface ItemRab { kode: string; uraian: string; satuan: string; volume: number; harga_satuan: number; jumlah: number }
export interface Tugas {
  kode: string; nama: string; mulai: string; selesai: string;
  tautan_4d: { kategori?: string[]; kelompok?: string[]; lantai?: string[] }[];
}
export interface Isu {
  kode: string; uraian: string; kritis: boolean; awal: number; akhir: number; status: string; tindakan: string;
  pemilik: string; titik_contoh: [number, number, number][];
}
export interface Lembar {
  no: string; judul: string; berkas: string; kecil: string; disiplin: string; skala: string | null; halaman: number;
  sumber: string; lebar: number; tinggi: number;
}

export interface Data {
  elemen: Map<string, Elemen>;
  rab: Map<string, ItemRab>;
  tugas: Tugas[];
  isu: Isu[];
  lembar: Map<string, Lembar>;
  offset: [number, number, number];
  elevasi: { level: number; elevasi_m: number }[];
}

const get = async <T>(url: string): Promise<T> => {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return r.json() as Promise<T>;
};

let cache: Promise<Data> | undefined;

export function loadData(): Promise<Data> {
  cache ??= Promise.all([
    get<{ elemen: Elemen[] }>(elemenUrl),
    get<{ divisi: { kode: string; item: ItemRab[] }[] }>(rabUrl),
    get<{ tugas: Tugas[] }>(jadwalUrl),
    get<{ kelompok: Isu[] }>(clashUrl),
    get<{ lembar: Lembar[] }>(gambarUrl),
    get<{ koordinat: { offset_ifc_m: [number, number, number] }; lantai: Record<string, { level: number; elevasi_m: number }> }>(modelUrl),
  ]).then(([e, r, j, c, g, m]) => ({
    elemen: new Map(e.elemen.map((x) => [x.id, x])),
    rab: new Map(r.divisi.flatMap((d) => d.item.map((i) => [`${d.kode}/${i.kode}`, i] as const))),
    tugas: j.tugas,
    isu: c.kelompok,
    lembar: new Map(g.lembar.map((l) => [l.no, l])),
    offset: m.koordinat.offset_ifc_m,
    elevasi: Object.values(m.lantai).sort((a, b) => a.elevasi_m - b.elevasi_m),
  })).catch((err) => {
    cache = undefined; // boleh dicoba lagi saat tab dibuka ulang
    throw err;
  });
  return cache;
}

/** Tugas jadwal yang filter 4D-nya cocok dengan elemen. */
export const tugasElemen = (tugas: Tugas[], e: Elemen) =>
  tugas.filter((t) => t.tautan_4d.some((f) =>
    (!f.kategori || f.kategori.includes(e.kategori)) &&
    (!f.kelompok || f.kelompok.includes(e.kelompok)) &&
    (!f.lantai || f.lantai.includes(e.lantai))));

// [Asumsi] Lembar terkait dipilih dari judul lembar DED; gambar.json tidak memuat tautan per elemen.
const DENAH_STR: Record<string, string> = { LT1: 'GS-04', LT2: 'GS-05', LT3: 'GS-06', LT4: 'GS-07', LT5: 'GS-08', LT6: 'GS-09', ATAP: 'GS-10' };
const DENAH_ARS: Record<string, string[]> = {
  LT1: ['GA-04', 'GA-05'], LT2: ['GA-06', 'GA-07'], LT3: ['GA-08', 'GA-09'],
  LT4: ['GA-10'], LT5: ['GA-10'], LT6: ['GA-10'], ATAP: ['GA-11'],
};

export function lembarElemen(e: Elemen): string[] {
  const str = DENAH_STR[e.lantai] ? [DENAH_STR[e.lantai]] : [];
  const ars = DENAH_ARS[e.lantai] ?? [];
  switch (e.kelompok) {
    case 'Balok': return [...str, 'GS-13'];
    case 'Kolom': return [...str, 'GS-14'];
    case 'Kolom baja HEB 200': case 'Pelat lantai': return str;
    case 'Dinding geser inti': return [...str, 'GS-15'];
    case 'Tangga': return ['GS-16', 'GA-18'];
    case 'Pelat lantai 1': return ['GS-22'];
    case 'Tiang bor Ø800': return ['GS-28', 'GS-31', 'GS-32'];
    case 'Pile cap': return ['GS-28', 'GS-29', 'GS-30', 'GS-32'];
    case 'Sloof dan balok pondasi': return ['GS-22', 'GS-25'];
    case 'Pit lift': return ['GS-23'];
    case 'Pintu': return [...ars, 'GA-21'];
    case 'Pintu lift': return ['GA-18', 'GA-21'];
    case 'Plafon gipsum': return ['LT1', 'LT2', 'LT3'].includes(e.lantai) ? ['GA-12', 'GA-22'] : ['GA-22'];
    case 'Lantai vinil': case 'Lantai granit/HT': case 'Lantai epoksi': return [...ars, 'GA-22'];
    default:
      if (e.kategori === 'fasad') return ['GA-13', 'GA-14', 'GA-16'];
      if (e.kategori === 'arsitektur') return ars;
      if (e.kategori === 'mep') return ['GM-03', 'GM-06'];
      if (e.kategori === 'tapak') return ['GA-02'];
      return [];
  }
}
