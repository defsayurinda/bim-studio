// Fungsi murni tab Dimensi BIM: semua angka dihitung dari data studi kasus.
interface El { kelompok: string; tipe: string }
interface BoqS { beton_bersih_m3?: number | null; besi_kg?: number | null }
export interface SumberDimensi {
  elemen: El[];
  boq: { struktur: BoqS[] };
  rab: { rekap: { jumlah: number; total: number }; divisi: { kode: string; jumlah: number; item: unknown[] }[] };
  jadwal: { durasi_minggu: number; jalur_kritis: string[]; tugas: { kode: string }[] };
  lembar: number;
}

export const ASET = ['Alat MEP', 'Pintu', 'Pintu lift', 'Fasad kaca', 'Fasad panel komposit'] as const;
export const BERULANG = ['Tiang bor Ø800', 'Balok', 'Kolom', 'Pile cap', 'Fasad panel komposit', 'Pintu'] as const;

export function hitungDimensi(s: SumberDimensi) {
  const per = new Map<string, { n: number; tipe: Set<string> }>();
  for (const e of s.elemen) {
    const g = per.get(e.kelompok) ?? { n: 0, tipe: new Set<string>() };
    g.n++;
    g.tipe.add(e.tipe);
    per.set(e.kelompok, g);
  }
  const hitung = (k: string) => ({ nama: k, n: per.get(k)?.n ?? 0, tipe: per.get(k)?.tipe.size ?? 0 });
  const smkk = s.rab.divisi.find((d) => d.kode === 'VII')!;
  return {
    elemen: s.elemen.length,
    kelompok: per.size,
    lembar: s.lembar,
    minggu: s.jadwal.durasi_minggu,
    kegiatan: s.jadwal.tugas.length,
    kritis: s.jadwal.jalur_kritis.length,
    total: s.rab.rekap.total,
    itemRab: s.rab.divisi.reduce((n, d) => n + d.item.length, 0),
    beton_m3: s.boq.struktur.reduce((n, b) => n + (b.beton_bersih_m3 ?? 0), 0),
    besi_t: s.boq.struktur.reduce((n, b) => n + (b.besi_kg ?? 0), 0) / 1000,
    smkk: smkk.jumlah,
    smkkPersen: (smkk.jumlah / s.rab.rekap.jumlah) * 100,
    aset: ASET.map(hitung),
    berulang: BERULANG.map(hitung),
  };
}
export type Dimensi = ReturnType<typeof hitungDimensi>;
