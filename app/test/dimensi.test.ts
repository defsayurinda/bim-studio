import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { hitungDimensi, type SumberDimensi } from '../src/dimensi-data.ts';
import { FAKTA } from '../src/fakta.ts';
import { ringkas, type Clash } from '../src/koordinasi-data.ts';

const baca = <T>(nama: string): T => JSON.parse(readFileSync(new URL(`../../data/${nama}`, import.meta.url), 'utf8'));
const rab = baca<SumberDimensi['rab'] & { rekap: { luas_kotor_m2: number } }>('rab.json');
const lembar = baca<{ lembar: unknown[] }>('gambar.json').lembar.length;
const d = hitungDimensi({
  elemen: baca<{ elemen: SumberDimensi['elemen'] }>('elemen.json').elemen, boq: baca('boq.json'), rab, jadwal: baca('jadwal.json'), lembar,
});

test('angka beranda dan cara kerja sama dengan data', () => {
  const c = ringkas(baca<Clash>('clash.json'));
  assert.deepEqual({ ...FAKTA }, {
    elemen: d.elemen, mep: baca<{ jumlah: number }>('mep.json').jumlah, lembar: d.lembar, tiang: d.berulang.find((b) => b.nama === 'Tiang bor Ø800')!.n, minggu: d.minggu,
    kegiatan: d.kegiatan, luas_m2: rab.rekap.luas_kotor_m2, total: d.total, clashAwal: c.awal, clashAkhir: c.akhir,
  });
});

test('SMKK dan material wajar', () => {
  assert.ok(Math.abs(d.smkk - 2757100811) < 1);
  assert.ok(d.smkkPersen > 1 && d.smkkPersen < 1.2);
  const rasio = (d.besi_t * 1000) / d.beton_m3; // kg besi per m3 beton, orde besaran struktur gedung
  assert.ok(rasio > 60 && rasio < 260, String(rasio));
});

test('semua kelompok di tabel ada di model', () => {
  for (const b of [...d.aset, ...d.berulang]) assert.ok(b.n > 0 && b.tipe > 0, b.nama);
});
