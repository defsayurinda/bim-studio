import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { bcf, crc32, csv, guidDari, sandi, urai, zip } from '../src/bim-data.ts';

const baca = (n: string) => JSON.parse(readFileSync(new URL(`../../data/${n}`, import.meta.url), 'utf8'));

test('sudut pandang bolak-balik lewat alamat', () => {
  const s = { p: [1.26, -20, 3.333], t: [0, 10, 0], l: 3, m: ['SPR'], b: [[0, 0.5], [0, 1], [0, 1]] as [number, number][] };
  const k = sandi(s);
  assert.match(k, /^[\w-]+$/);
  assert.deepEqual(urai(k), { ...s, p: [1.3, -20, 3.3] });
  assert.equal(urai('bukan-sandi'), null);
  assert.equal(urai(btoa('{"p":[1],"t":[0,0,0]}')), null);
});

test('csv mengamankan pemisah, kutip, dan rumus', () => {
  assert.equal(csv(['a', 'b'], [['x;y', 'p"q'], ['=1+1', null]]), '\ufeffa;b\r\n"x;y";"p""q"\r\n"=1+1";');
});

test('zip BCF terbaca alat lain', () => {
  assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926); // nilai uji baku CRC-32
  const isi = bcf([{ guid: guidDari('K-01'), judul: 'Uji & <coba>', uraian: 'é', status: 'Open', prioritas: 'Normal', petugas: '', titik: [1, 2, 3], komponen: ['3kYO9C6b91996eHA7TXOYs'] }], '2026-12-26T00:00:00Z');
  const f = join(mkdtempSync(join(tmpdir(), 'bcf-')), 'a.bcfzip');
  writeFileSync(f, zip(isi));
  let py = 'python3';
  try { execFileSync(py, ['--version']); } catch { py = 'python'; }
  const out = execFileSync(py, ['-c', 'import sys,zipfile,xml.dom.minidom as d;z=zipfile.ZipFile(sys.argv[1]);assert z.testzip() is None;[d.parseString(z.read(n)) for n in z.namelist()];print(len(z.namelist()))', f]).toString().trim();
  assert.equal(out, '3');
});

test('data MEP utuh: jumlah, sistem, RAB, dan clash menunjuk unsur yang ada', () => {
  const m = baca('mep.json'), rab = baca('rab.json'), el = baca('elemen.json');
  assert.equal(m.unsur.length, m.jumlah);
  const id = new Set(m.unsur.map((u: unknown[]) => u[0]));
  assert.equal(id.size, m.jumlah);
  assert.ok(el.elemen.every((e: { id: string }) => !id.has(e.id)));
  const kode = new Set(rab.divisi.flatMap((d: { kode: string; item: { kode: string }[] }) => d.item.map((i) => `${d.kode}/${i.kode}`)));
  for (const s of m.sistem) assert.ok(kode.has(s.rab), s.rab);
  const pasangan = m.clash.flatMap((k: { pasangan: unknown[][] }) => k.pasangan);
  assert.equal(pasangan.length, m.ringkas.clash_mep_mep);
  assert.ok(pasangan.every((p: unknown[]) => id.has(p[0]) && id.has(p[1])));
});

test('daftar ruang wajar', () => {
  const r = baca('ruang.json').ruang;
  assert.equal(r.length, 292);
  assert.ok(r.every((x: { kotak_m: number[] }) => x.kotak_m[3] > x.kotak_m[0] && x.kotak_m[5] - x.kotak_m[2] > 1));
});
