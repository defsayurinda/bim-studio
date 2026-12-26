// Hitungan murni tab Biaya (tanpa DOM, tanpa impor) supaya bisa diuji dengan `npm test`.
export type Lang = 'id' | 'en';

export interface ItemRab { kode: string; uraian: string; satuan: string; volume: number; harga_satuan: number; jumlah: number }
export interface Divisi { kode: string; uraian: string; jumlah: number; item: ItemRab[] }
export interface Rab {
  catatan: string;
  rekap: { jumlah: number; ppn: number; total: number; per_m2?: number; luas_kotor_m2?: number; pagu?: number; pagu_luas_m2?: number; pagu_per_m2?: number; setelah_ve?: number };
  divisi: Divisi[];
}
export interface Minggu { minggu: number; mulai: string; bobot: number; kumulatif: number; realisasi: number | null }
export interface BoqStruktur {
  kelompok: string; jumlah_unsur: number; beton_bersih_m3: number; bekisting_vertikal_m2: number;
  bekisting_horizontal_m2: number; besi_kg: number;
}
export interface BoqArsitektur { kode: string; uraian: string; satuan: string; jumlah_unsur: number; volume: number }
export interface Boq { struktur: BoqStruktur[]; arsitektur: BoqArsitektur[] }
export interface ElemenBiaya { id: string; kelompok: string; rab?: string[] }

const locale = (lang: Lang) => (lang === 'id' ? 'id-ID' : 'en-GB');

export const angka = (n: number, lang: Lang, digit = 0) => n.toLocaleString(locale(lang), { maximumFractionDigits: digit });

export const rupiah = (n: number, lang: Lang) => `${lang === 'id' ? 'Rp' : 'IDR'} ${angka(n, lang)}`;

/** Bentuk pendek untuk sumbu dan label grafik: Rp 48,4 M / IDR 48.4 bn. */
export function rupiahPendek(n: number, lang: Lang) {
  const [bagi, id, en] = n >= 1e12 ? [1e12, 'T', 'tn'] : n >= 1e9 ? [1e9, 'M', 'bn'] : n >= 1e6 ? [1e6, 'jt', 'm'] : [1, '', ''];
  return `${lang === 'id' ? 'Rp' : 'IDR'} ${angka(n / bagi, lang, 1)}${id && ` ${lang === 'id' ? id : en}`}`;
}

export interface Periode { kunci: string; mulai: string; minggu: number; nilai: number; bobot: number; kumulatif: number }

/**
 * Cashflow rencana = bobot minggu x jumlah RAB sebelum PPN.
 * Mode bulan: minggu digolongkan ke bulan tanggal mulainya [Asumsi].
 */
export function cashflow(minggu: Minggu[], jumlah: number, mode: 'bulan' | 'minggu'): Periode[] {
  const hasil: Periode[] = [];
  for (const m of minggu) {
    const kunci = mode === 'bulan' ? m.mulai.slice(0, 7) : String(m.minggu);
    let p = hasil.at(-1);
    if (!p || p.kunci !== kunci) {
      p = { kunci, mulai: m.mulai, minggu: m.minggu, nilai: 0, bobot: 0, kumulatif: 0 };
      hasil.push(p);
    }
    p.bobot += m.bobot;
    p.nilai += m.bobot * jumlah;
    p.kumulatif = m.kumulatif;
  }
  return hasil;
}

/** Kunci baris BOQ: "s:<kelompok>" (struktur) atau "a:<kode RAB>" (arsitektur). */
export function elemenBoq(elemen: Iterable<ElemenBiaya>, boq: Boq): Map<string, string[]> {
  const peta = new Map<string, string[]>([
    ...boq.struktur.map((b): [string, string[]] => [`s:${b.kelompok}`, []]),
    ...boq.arsitektur.map((b): [string, string[]] => [`a:${b.kode}`, []]),
  ]);
  for (const e of elemen) {
    peta.get(`s:${e.kelompok}`)?.push(e.id);
    for (const r of e.rab ?? []) peta.get(`a:${r.slice(r.indexOf('/') + 1)}`)?.push(e.id);
  }
  return peta;
}

/** Selisih RAB terhadap pagu, dipecah: karena luas lebih besar dan karena harga per m² lebih tinggi. */
export function uraiPagu({ total, luas_kotor_m2: luas, pagu, pagu_luas_m2: luasP, pagu_per_m2: hargaP }: Rab['rekap']) {
  if (!pagu || !luas || !luasP || !hargaP) return null;
  const karenaLuas = (luas - luasP) * hargaP;
  return { pagu, total, selisih: total - pagu, karenaLuas, karenaHarga: total - pagu - karenaLuas, kali: total / pagu };
}

/** CSV RAB lengkap; ID memakai ";" dan desimal koma supaya langsung terbaca Excel berlokal Indonesia. */
export function csvRab(rab: Rab, lang: Lang, kepala: string[], rekap: [string, string, string]) {
  const [pisah, desimal] = lang === 'id' ? [';', ','] : [',', '.'];
  const sel = (v: string | number) => {
    const s = typeof v === 'number' ? String(Math.round(v * 100) / 100).replace('.', desimal) : v;
    return s.includes(pisah) || /["\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
  };
  const baris: (string | number)[][] = [
    kepala,
    ...rab.divisi.flatMap((d) => d.item.map((i) => [d.kode, d.uraian, i.kode, i.uraian, i.satuan, i.volume, i.harga_satuan, i.jumlah])),
    ...[rab.rekap.jumlah, rab.rekap.ppn, rab.rekap.total].map((n, k) => ['', '', '', rekap[k], '', '', '', n]),
  ];
  return baris.map((b) => b.map(sel).join(pisah)).join('\r\n');
}
