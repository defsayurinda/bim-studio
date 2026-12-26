import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { cashflow, csvRab, elemenBoq, rupiah, uraiPagu, type Boq, type ElemenBiaya, type Minggu, type Rab } from '../src/biaya-data.ts';

const baca = <T>(nama: string): T => JSON.parse(readFileSync(new URL(`../../data/${nama}`, import.meta.url), 'utf8'));
const rab = baca<Rab>('rab.json');
const { minggu } = baca<{ minggu: Minggu[] }>('kurva_s.json');
const boq = baca<Boq>('boq.json');
const { elemen } = baca<{ elemen: ElemenBiaya[] }>('elemen.json');
const dekat = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1, `${a} != ${b}`);
const jumlahkan = (l: number[]) => l.reduce((a, b) => a + b, 0);

test('total di layar sama persis dengan rab.json', () => {
  assert.equal(rupiah(rab.rekap.total, 'id'), 'Rp 286.222.282.143');
  assert.equal(rupiah(rab.rekap.total, 'en'), 'IDR 286,222,282,143');
});

test('item, divisi, dan rekap saling cocok', () => {
  assert.equal(rab.divisi.length, 7);
  for (const d of rab.divisi) dekat(jumlahkan(d.item.map((i) => i.jumlah)), d.jumlah);
  dekat(jumlahkan(rab.divisi.map((d) => d.jumlah)), rab.rekap.jumlah);
  dekat(rab.rekap.jumlah + rab.rekap.ppn, rab.rekap.total);
});

test('cashflow bulanan dan mingguan berjumlah sama dengan RAB sebelum PPN', () => {
  for (const mode of ['bulan', 'minggu'] as const) {
    const p = cashflow(minggu, rab.rekap.jumlah, mode);
    dekat(jumlahkan(p.map((x) => x.nilai)), rab.rekap.jumlah);
    assert.ok(Math.abs(p.at(-1)!.kumulatif - 1) < 1e-9);
  }
  assert.ok(minggu.every((m) => m.realisasi === null)); // bila realisasi ada, grafik harus diubah
});

test('CSV memuat semua item dan total', () => {
  const baris = csvRab(rab, 'id', ['a'], ['J', 'P', 'T']).split('\r\n');
  assert.equal(baris.length, 1 + jumlahkan(rab.divisi.map((d) => d.item.length)) + 3);
  assert.equal(baris.at(-1), ';;;T;;;;286222282142,92');
});

test('setiap baris BOQ tertaut ke elemen model', () => {
  const peta = elemenBoq(elemen, boq);
  for (const b of boq.struktur) assert.equal(peta.get(`s:${b.kelompok}`)!.length, b.jumlah_unsur, b.kelompok);
  // jumlah_unsur 0 = volume turunan (plesteran, cat): elemennya dinding induk
  for (const b of boq.arsitektur) {
    const n = peta.get(`a:${b.kode}`)!.length;
    if (b.jumlah_unsur) assert.equal(n, b.jumlah_unsur, b.kode);
    else assert.ok(n > 0, b.kode);
  }
});

test('selisih pagu terurai habis menjadi luas dan harga', () => {
  const p = uraiPagu(JSON.parse(readFileSync(new URL('../../data/rab.json', import.meta.url), 'utf8')).rekap)!;
  assert.ok(Math.abs(p.karenaLuas - 102.592e9) < 1e6); // (19.328 - 12.000) m² x Rp 14 juta
  assert.ok(Math.abs(p.karenaLuas + p.karenaHarga - p.selisih) < 1);
  assert.ok(Math.abs(p.selisih - 118.222e9) < 1e6);
});
