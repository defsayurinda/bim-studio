import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { keGltf, ringkas, saringContoh, type Clash } from '../src/koordinasi-data.ts';

const data = (nama: string) => new URL(`../../data/${nama}`, import.meta.url);
const clash = JSON.parse(readFileSync(data('clash.json'), 'utf8')) as Clash;
const gambar = JSON.parse(readFileSync(data('gambar.json'), 'utf8')) as {
  dokumen: Record<string, { disiplin: string; halaman: number }>; lembar: { no: string; disiplin: string; berkas: string; kecil: string }[];
};

test('KPI koordinasi sama dengan ringkasan di sumber', () => {
  const r = ringkas(clash);
  const sumber = Object.fromEntries(clash.ringkasan.map((x) => [x.no, x.nilai]));
  assert.equal(`${r.awal} → ${r.akhir}`, sumber[3]);
  assert.equal(r.kritisTerbuka, sumber[4]);
  assert.equal(`${r.ifcLolos}/${r.ifcTotal}`, sumber[6]);
});

test('kritis yang belum ditangani terhitung (uji kenari)', () => {
  const rusak = structuredClone(clash);
  rusak.kelompok[0].status = 'terbuka';
  assert.equal(ringkas(rusak).kritisTerbuka, 1);
});

test('saringan contoh clash', () => {
  assert.equal(saringContoh(clash.contoh, '', '').length, clash.contoh.length);
  const k11 = saringContoh(clash.contoh, 'K-11', '');
  assert.ok(k11.length > 0 && k11.every((x) => x.kode === 'K-11'));
  assert.equal(saringContoh(clash.contoh, '', 'tidak-ada-unsur-ini').length, 0);
});

test('titik IFC ke glTF', () => assert.deepEqual(keGltf([10, 20, 5], [1, 2, 3]), [9, 2, -18]));

test('tiap lembar punya berkas dan jumlahnya cocok per dokumen', () => {
  for (const l of gambar.lembar) assert.ok(existsSync(data(l.berkas)) && existsSync(data(l.kecil)), l.no);
  assert.equal(new Set(gambar.lembar.map((l) => l.no)).size, gambar.lembar.length);
  for (const d of Object.values(gambar.dokumen)) assert.equal(gambar.lembar.filter((l) => l.disiplin === d.disiplin).length, d.halaman);
});
