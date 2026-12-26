// Alat BIM di tab Model: sistem MEP, pohon model, pencarian, ruang, ukur, kotak potong, jalan, urai, warna, sudut pandang, unduhan.
import { Box3, Vector3 } from 'three';
import { csv, sandi, unduh, urai, type Sudut } from './bim-data';
import { loadData, loadMep, loadRuang, tugasElemen, type Data, type Elemen, type Mep, type Ruang } from './data';
import { getLang, t, type Key } from './i18n';
import { tb, type KunciBim } from './i18n/bim';
import { LEVELS, levelName } from './pages';
import type { Axis, Group, Viewer } from './viewer';

const esc = (s: unknown) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const num = (n: number, d = 0) => n.toLocaleString(getLang() === 'id' ? 'id-ID' : 'en-GB', { maximumFractionDigits: d, minimumFractionDigits: d });
const KATEGORI_GRUP: Record<string, Group> = { struktur: 'struktur', pondasi: 'struktur', arsitektur: 'arsitektur', fasad: 'arsitektur', mep: 'mep' };
const URUT = ['pondasi', 'struktur', 'arsitektur', 'fasad', 'mep', 'tapak', 'konteks'];
const SIMPANAN = 'bim-studio-sudut';
const css = (n: string) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
type Warna = 'asli' | 'disiplin' | 'lantai' | 'rab' | 'jadwal';

export interface AlatBim {
  /** Dipanggil saat tombol lantai atau kategori di panel Atur berubah. */
  lantai(l: number | null): void;
  grup(g: Group, on: boolean): void;
  situs(on: boolean): void;
  reset(): void;
  /** Buka sudut pandang dari alamat; false bila bukan sandi sudut. */
  dariAlamat(teks: string): boolean;
}

export function mountBim(root: HTMLElement, viewer: Viewer, pilih: (e: Elemen) => void): AlatBim {
  const $ = <T extends HTMLElement = HTMLElement>(s: string) => root.querySelector<T>(s)!;
  const tekan = (b: Element, on: boolean) => b.setAttribute('aria-pressed', String(on));
  const st = { level: null as number | null, off: new Set<Group>(), site: true, mati: new Set<string>(), sistemMati: new Set<string>(), mep: false, xray: false, urai: 0, warna: 'asli' as Warna, kotak: null as Record<Axis, [number, number]> | null };
  let data: Data | undefined, mep: Mep | undefined, ruang: Ruang[] = [];
  let alat = '';
  const siap = loadData().then((d) => { data = d; pohon(); hitung(); });
  siap.catch((e) => console.error(e));

  // --- keadaan tampil ---
  const kel = (e: Elemen) => e.sistem ?? e.kelompok;
  const kunci = (e: Elemen) => `${e.level}|${e.kategori}|${kel(e)}`;
  const namaKel = (k: string) => { const s = mep?.sistem.find((x) => x.kode === k); return s ? (getLang() === 'id' ? s.nama : s.en) : k; };
  const tampil = (e: Elemen) => (st.level === null || e.level === st.level) && !st.off.has(KATEGORI_GRUP[e.kategori]) && (st.site || e.kategori !== 'konteks') && !(e.sistem && st.sistemMati.has(e.sistem)) && !st.mati.has(kunci(e));
  const hitung = () => {
    if (!data) return;
    let n = 0;
    for (const e of data.elemen.values()) if (tampil(e)) n++;
    $('.stage-note').textContent = tb('terlihat', { n: num(n), total: num(data.elemen.size) });
  };
  const saring = () => {
    viewer.saring(st.mati.size ? (id) => { const e = data?.elemen.get(id); return !e || !st.mati.has(kunci(e)); } : null);
    hitung();
  };

  // --- MEP ---
  const isiMep = () => {
    const w = $('[data-mep]');
    if (!mep) return;
    w.innerHTML = `<button type="button" data-sis="*" aria-pressed="${st.sistemMati.size === 0}">${tb('mepSemua')}</button>${mep.sistem.map((s) => `
      <button type="button" class="sis" data-sis="${s.kode}" aria-pressed="${!st.sistemMati.has(s.kode)}" style="--w:${s.warna}"><i></i><span>${esc(namaKel(s.kode))}</span><small>${num(s.unsur)}</small></button>`).join('')}
      <p class="muted kecil">${tb('mepCatatan')}</p>`;
  };
  const muatMep = async () => {
    const w = $('[data-mep]');
    if (st.mep) return;
    w.innerHTML = `<p class="muted kecil" role="status">${tb('mepProses')}</p>`;
    try {
      [mep] = await Promise.all([loadMep(), viewer.muatMep()]);
    } catch (e) {
      console.error(e);
      w.innerHTML = `<p class="kecil" role="alert">${tb('mepGagal')}</p><button type="button" data-muat-mep>${tb('mepMuat')}</button>`;
      return;
    }
    st.mep = true;
    tembus(true);
    isiMep();
    pohon();
    if (st.warna !== 'asli') warnai(st.warna);
    saring();
  };
  const sistem = (kode: string, on: boolean) => { if (on) st.sistemMati.delete(kode); else st.sistemMati.add(kode); viewer.showSystem(kode, on); };
  const tembus = (on: boolean) => { st.xray = on; viewer.tembus(on); tekan($('[data-alat="tembus"]'), on); };

  // --- warna ---
  const warnai = (m: Warna) => {
    st.warna = m;
    root.querySelectorAll<HTMLElement>('[data-warna]').forEach((b) => tekan(b, b.dataset.warna === m));
    const leg = $('[data-legenda]');
    if (m === 'asli' || !data) { viewer.warnai(null); leg.innerHTML = ''; return; }
    const d = data, abu = css('--c-netral'), k = Array.from({ length: 8 }, (_, i) => css(`--c-kat-${i + 1}`));
    const lgd = (l: [string, string][]) => { leg.innerHTML = l.map(([w, s]) => `<li><i style="background:${w}"></i>${esc(s)}</li>`).join(''); };
    const cache = new Map<string, string>();
    const oleh = (f: (e: Elemen) => string) => viewer.warnai((id) => { const e = d.elemen.get(id); if (!e) return abu; const q = `${kunci(e)}|${e.rab?.[0] ?? ''}`; let w = cache.get(q); if (!w) cache.set(q, (w = f(e))); return w; });
    if (m === 'disiplin') {
      oleh((e) => (e.sistem ? mep!.sistem.find((s) => s.kode === e.sistem)!.warna : k[URUT.indexOf(e.kategori)] ?? abu));
      lgd(URUT.filter((x) => x !== 'konteks').map((x) => [k[URUT.indexOf(x)], t(`cat.${x}` as Key)]));
    } else if (m === 'lantai') {
      oleh((e) => k[LEVELS.indexOf(e.level)] ?? abu);
      lgd(LEVELS.map((l, i) => [k[i], levelName(l)]));
    } else if (m === 'rab') {
      const divisi = ['II', 'III', 'IV', 'V', 'VI'];
      oleh((e) => { const i = divisi.indexOf(e.rab?.[0]?.split('/')[0] ?? ''); return i < 0 ? abu : k[i]; });
      lgd([...divisi.map((x, i): [string, string] => [k[i], x]), [abu, tb('tanpaRab')]]);
    } else {
      const minggu = (e: Elemen) => { const x = tugasElemen(d.tugas, e).map((q) => (q as unknown as { mulai_minggu: number }).mulai_minggu); return x.length ? Math.max(...x) : null; };
      const a = css('--c-ramp-a'), b = css('--c-ramp-b'), c = css('--c-ramp-c');
      const campur = (p: string, q: string, r: number) => `#${[1, 3, 5].map((i) => Math.round(parseInt(p.slice(i, i + 2), 16) * (1 - r) + parseInt(q.slice(i, i + 2), 16) * r).toString(16).padStart(2, '0')).join('')}`;
      const ramp = (r: number) => (r < 0.5 ? campur(a, b, r * 2) : campur(b, c, r * 2 - 1));
      oleh((e) => { const w = minggu(e); return w === null ? abu : ramp(Math.min(1, w / 90)); });
      lgd([...[0, 30, 60, 90].map((w): [string, string] => [ramp(w / 90), tb('minggu', { n: w })]), [abu, tb('tanpaJadwal')]]);
    }
  };

  // --- pohon model ---
  const pohon = () => {
    if (!data) return;
    const p = new Map<number, Map<string, Map<string, number>>>();
    for (const e of data.elemen.values()) {
      const l = p.get(e.level) ?? p.set(e.level, new Map()).get(e.level)!;
      const g = l.get(e.kategori) ?? l.set(e.kategori, new Map()).get(e.kategori)!;
      g.set(kel(e), (g.get(kel(e)) ?? 0) + 1);
    }
    const buka = new Set([...root.querySelectorAll<HTMLElement>('[data-pohon] details[open]')].map((x) => x.dataset.k));
    // di cabang, klik nama membuka cabang; di daun, klik nama mengubah centang
    const baris = (k: string, nama: string, n: number) => `${k.endsWith('|') ? `<input type="checkbox" data-simpul="${esc(k)}" aria-label="${esc(nama)}" /><span>${esc(nama)}</span><small>${num(n)}</small>` : `<label><input type="checkbox" data-simpul="${esc(k)}" /><span>${esc(nama)}</span><small>${num(n)}</small></label>`}<button type="button" data-hanya="${esc(k)}" title="${esc(tb('hanya', { x: nama }))}" aria-label="${esc(tb('hanya', { x: nama }))}">◎</button>`;
    $('[data-pohon]').innerHTML = [...LEVELS].reverse().filter((l) => p.has(l)).map((l) => {
      const kat = p.get(l)!, jml = [...kat.values()].flatMap((g) => [...g.values()]).reduce((a, b) => a + b, 0);
      return `<details data-k="${l}"${buka.has(String(l)) ? ' open' : ''}><summary>${baris(`${l}|`, levelName(l), jml)}</summary>${URUT.filter((c) => kat.has(c)).map((c) => {
        const g = kat.get(c)!;
        return `<details data-k="${l}|${c}"${buka.has(`${l}|${c}`) ? ' open' : ''}><summary>${baris(`${l}|${c}|`, t(`cat.${c}` as Key), [...g.values()].reduce((a, b) => a + b, 0))}</summary><ul>${
          [...g].sort((a, b) => b[1] - a[1]).map(([x, n]) => `<li>${baris(`${l}|${c}|${x}`, namaKel(x), n)}</li>`).join('')}</ul></details>`;
      }).join('')}</details>`;
    }).join('');
    centang();
  };
  const daun = () => [...root.querySelectorAll<HTMLInputElement>('[data-pohon] li [data-simpul]')].map((x) => x.dataset.simpul!);
  const centang = () => {
    const semua = daun();
    root.querySelectorAll<HTMLInputElement>('[data-simpul]').forEach((c) => {
      const k = c.dataset.simpul!, anak = k.endsWith('|') ? semua.filter((x) => x.startsWith(k)) : [k];
      const mati = anak.filter((x) => st.mati.has(x)).length;
      c.checked = mati < anak.length;
      c.indeterminate = mati > 0 && mati < anak.length;
    });
    $('[data-pulih]').hidden = !st.mati.size;
  };

  // --- cari ---
  const cari = (): Elemen[] => {
    const q = $<HTMLInputElement>('[data-cari]').value.trim().toLowerCase();
    if (q.length < 2 || !data) return [];
    const kata = q.split(/\s+/);
    return [...data.elemen.values()].filter((e) => { const s = `${e.nama ?? ''} ${e.tipe} ${e.kelas} ${e.kelompok} ${e.sistem ? namaKel(e.sistem) : ''} ${e.id}`.toLowerCase(); return kata.every((w) => s.includes(w)); });
  };
  const isiCari = () => {
    const l = cari(), m = 60, kosong = $<HTMLInputElement>('[data-cari]').value.trim().length < 2;
    $('[data-hasil-cari]').innerHTML = kosong ? `<p class="muted kecil">${tb('cariNote')}</p>` : `<p class="kecil" role="status">${l.length > m ? tb('hasilBatas', { n: num(l.length), m }) : tb('hasil', { n: num(l.length) })}</p>
      ${l.length ? `<button type="button" data-sorot-semua>${tb('sorotSemua')}</button>` : ''}<ul class="daftar">${l.slice(0, m).map((e) => `<li><button type="button" data-unsur="${esc(e.id)}"><strong>${esc(e.nama ?? e.tipe)}</strong><small>${esc(e.nama ? e.tipe : e.kelompok)} · ${levelName(e.level)}</small></button></li>`).join('')}</ul>`;
  };

  // --- ruang ---
  const keKotak = (r: Ruang) => {
    const [ox, oy, oz] = data!.offset, [a, b, c, d, e, f] = r.kotak_m, y = st.urai * Math.max(0, r.level);
    return new Box3(new Vector3(a - ox, c - oz + y, -(e - oy)), new Vector3(d - ox, f - oz + y, -(b - oy)));
  };
  const isiRuang = () => {
    const q = $<HTMLInputElement>('[data-cari-ruang]').value.trim().toLowerCase();
    const l = ruang.filter((r) => `${r.no} ${r.nama}`.toLowerCase().includes(q));
    $('[data-hasil-ruang]').innerHTML = `<p class="kecil" role="status">${tb('luasJumlah', { n: num(l.length), a: num(l.reduce((a, r) => a + (r.luas_m2 ?? 0), 0)) })}</p><ul class="daftar">${l.map((r) => `
      <li><button type="button" data-ruang="${r.id}"><strong>${esc(r.nama || r.no)}</strong><small>${esc(r.no)} · ${levelName(r.level)}${r.luas_m2 ? ` · ${num(r.luas_m2, 1)} m²` : ''}</small></button>
      <button type="button" class="masuk" data-masuk="${r.id}" aria-label="${esc(tb('masukKe', { x: r.nama || r.no }))}">${tb('masuk')}</button></li>`).join('')}</ul>`;
  };
  const pilihLantai = (l: number | null) => root.querySelector<HTMLButtonElement>(`[data-level="${l ?? 'all'}"]`)?.click();

  // --- jalan ---
  let penghalang: { b: number[]; pintu: boolean }[] = [];
  const jalan = (r?: Ruang) => {
    if (!data || !ruang.length) return;
    r ??= ruang.find((x) => x.nama.startsWith('Lobi')) ?? ruang[0];
    const [ox, oy, oz] = data.offset;
    if (!penghalang.length) for (const e of data.elemen.values()) if (['IfcWall', 'IfcColumn', 'IfcDoor'].includes(e.kelas) && e.kotak_m) penghalang.push({ b: e.kotak_m, pintu: e.kelas === 'IfcDoor' });
    const lt = data.elevasi.find((x) => x.level === r.level)!.elevasi_m, R = 0.22;
    const halang = (gx: number, gz: number, gy: number) => {
      const x = gx + ox, y = oy - gz, z = gy + oz + 1;
      const di = (b: number[], j: number) => x > b[0] - j && x < b[3] + j && y > b[1] - j && y < b[4] + j && z > b[2] && z < b[5];
      return penghalang.some((p) => !p.pintu && di(p.b, R)) && !penghalang.some((p) => p.pintu && di(p.b, 0.3));
    };
    if (st.urai) atur('urai', 0);
    if (st.xray) tembus(false);
    pilihLantai(null);
    // mulai dari titik bebas terdekat ke tengah ruang
    const c = keKotak(r).getCenter(new Vector3()), y = lt - oz + 0.05;
    let mulai: [number, number, number] = [c.x, y, c.z];
    for (let i = 0; i < 60 && halang(mulai[0], mulai[2], y); i++) mulai = [c.x + Math.cos(i * 2.4) * i * 0.12, y, c.z + Math.sin(i * 2.4) * i * 0.12];
    viewer.tandaRuang(null);
    let lalu = '';
    const b = r.kotak_m;
    opsi('jalan', r.level);
    viewer.jalan({ mulai, arah: b[3] - b[0] > b[4] - b[1] ? Math.PI / 2 : 0, halang, gerak: (x, _y, z) => {
      const X = x + ox, Y = oy - z;
      const di = ruang.find((q) => q.level === r!.level && X > q.kotak_m[0] && X < q.kotak_m[3] && Y > q.kotak_m[1] && Y < q.kotak_m[4]);
      const s = di ? tb('diRuang', { x: di.nama || di.no }) : tb('diLuar');
      if (s !== lalu) { lalu = s; const o = root.querySelector('[data-di]'); if (o) o.textContent = s; }
    } });
  };

  // --- bilah alat ---
  const opsi = (a: string, lv = 1) => {
    alat = a;
    root.querySelectorAll<HTMLElement>('[data-alat]').forEach((b) => { if (['ukur', 'kotak', 'jalan', 'urai'].includes(b.dataset.alat!)) tekan(b, b.dataset.alat === a || (b.dataset.alat === 'kotak' && !!st.kotak) || (b.dataset.alat === 'urai' && st.urai > 0)); });
    const o = $('[data-opsi]');
    o.hidden = !a;
    const geser = (s: Axis, k: KunciBim) => `<fieldset><legend>${tb(k)}</legend>${([0, 1] as const).map((i) => `<input type="range" min="0" max="100" value="${Math.round((st.kotak?.[s][i] ?? i) * 100)}" data-batas="${s}${i}" aria-label="${tb(i ? 'sampai' : 'dari', { x: tb(k) })}" />`).join('')}</fieldset>`;
    o.innerHTML = a === 'ukur' ? `<p role="status" data-ukuran>${tb('ukurNote')}</p>`
      : a === 'kotak' ? `<p class="muted">${tb('kotakNote')}</p><div class="batas">${geser('x', 'kotakX')}${geser('y', 'kotakY')}${geser('z', 'kotakZ')}</div>`
      : a === 'urai' ? `<label>${tb('uraiNote')} <output>${st.urai} m</output><input type="range" min="0" max="14" step="1" value="${st.urai}" data-urai /></label>`
      : a === 'jalan' ? `<p><strong data-di role="status"></strong> <span class="muted">${tb('jalanNote')}</span></p><label>${tb('jalanLantai')} <select data-jalan-lantai>${LEVELS.filter((l) => ruang.some((r) => r.level === l)).map((l) => `<option value="${l}"${l === lv ? ' selected' : ''}>${levelName(l)}</option>`).join('')}</select></label>
        <div class="arah">${(['maju', 'kiri', 'mundur', 'kanan'] as const).map((k, i) => `<button type="button" data-arah="${k}" aria-label="${tb(k)}">${'↑←↓→'[i]}</button>`).join('')}</div><button type="button" data-tutup-alat>${tb('keluar')}</button>` : '';
  };
  const atur = (nama: 'urai', v: number) => { if (nama === 'urai') { st.urai = v; viewer.tandaRuang(null); viewer.urai(v); } };
  const tutupAlat = () => {
    if (alat === 'ukur') viewer.ukur(false);
    if (alat === 'jalan') viewer.jalan(null);
    if (alat === 'kotak') { st.kotak = null; viewer.setBox(null); }
    if (alat === 'urai') atur('urai', 0);
    opsi('');
  };
  const bukaAlat = (a: string) => {
    const sama = alat === a;
    // urai dan kotak boleh tetap aktif saat alat lain dibuka; ukur dan jalan saling meniadakan
    if (sama) return tutupAlat();
    if (alat === 'ukur' || alat === 'jalan') tutupAlat();
    if (a === 'ukur') viewer.ukur(true, (u) => { $('[data-ukuran]').textContent = u ? tb('ukurHasil', { j: num(u.jarak, 3), d: num(u.datar, 3), t: num(u.tegak, 3) }) : tb('ukurDua'); });
    if (a === 'kotak') { st.kotak ??= { x: [0, 1], y: [0, 0.62], z: [0, 1] }; viewer.setBox(st.kotak); }
    if (a === 'urai' && !st.urai) atur('urai', 6);
    if (a === 'jalan') { void siap.then(muatRuang).then(() => jalan()); return; }
    opsi(a);
  };
  const muatRuang = async () => { if (!ruang.length) ruang = await loadRuang(); };

  // --- sudut pandang ---
  const kini = (): Sudut => {
    const { pos, target } = viewer.posisi();
    return { p: pos, t: target, l: st.level, ...(st.off.size && { o: [...st.off] }), ...(st.mep && { m: [...st.sistemMati] }), ...(st.xray && { x: 1 as const }), ...(st.urai && { u: st.urai }), ...(st.warna !== 'asli' && { w: st.warna }), ...(st.kotak && { b: [st.kotak.x, st.kotak.y, st.kotak.z] }) };
  };
  const terap = async (s: Sudut) => {
    if (alat) tutupAlat();
    await Promise.all([viewer.ready, siap]);
    if (s.m) { await muatMep(); for (const x of mep?.sistem ?? []) sistem(x.kode, !s.m.includes(x.kode)); isiMep(); }
    pilihLantai(s.l ?? null);
    root.querySelectorAll<HTMLButtonElement>('[data-group]').forEach((b) => { if ((b.getAttribute('aria-pressed') === 'true') === !!s.o?.includes(b.dataset.group!)) b.click(); });
    tembus(!!s.x);
    atur('urai', Math.min(14, Math.max(0, Number(s.u) || 0)));
    st.kotak = s.b?.length === 3 ? { x: s.b[0], y: s.b[1], z: s.b[2] } : null;
    viewer.setBox(st.kotak);
    warnai((['disiplin', 'lantai', 'rab', 'jadwal'] as const).find((w) => w === s.w) ?? 'asli');
    opsi('');
    viewer.kamera(s.p as [number, number, number], s.t as [number, number, number]);
    viewer.redraw();
  };
  const simpanan = (): { n: string; s: string }[] => { try { return JSON.parse(localStorage.getItem(SIMPANAN) ?? '[]'); } catch { return []; } };
  const isiSudut = () => {
    $('[data-sudut]').innerHTML = simpanan().map((x, i) => `<li><button type="button" data-ke="${i}"><strong>${esc(x.n)}</strong></button><button type="button" class="masuk" data-buang="${i}" aria-label="${esc(tb('sudutHapus', { x: x.n }))}">×</button></li>`).join('');
  };
  isiSudut();

  // --- peristiwa ---
  let tunda = 0;
  root.addEventListener('input', (ev) => {
    const el = ev.target as HTMLInputElement, d = el.dataset;
    if (d.cari !== undefined) { clearTimeout(tunda); tunda = window.setTimeout(isiCari, 140); }
    else if (d.cariRuang !== undefined) isiRuang();
    else if (d.batas && st.kotak) {
      const s = d.batas[0] as Axis, i = Number(d.batas[1]) as 0 | 1, r = st.kotak[s];
      r[i] = i ? Math.max(Number(el.value) / 100, r[0] + 0.02) : Math.min(Number(el.value) / 100, r[1] - 0.02);
      viewer.setBox(st.kotak);
    } else if (d.urai !== undefined) { atur('urai', Number(el.value)); el.parentElement!.querySelector('output')!.textContent = `${el.value} m`; }
  });
  root.addEventListener('change', (ev) => {
    const el = ev.target as HTMLInputElement, d = el.dataset;
    if (d.simpul) {
      const k = d.simpul;
      for (const x of k.endsWith('|') ? daun().filter((q) => q.startsWith(k)) : [k]) if (el.checked) st.mati.delete(x); else st.mati.add(x);
      centang();
      saring();
    } else if (d.jalanLantai !== undefined) {
      const l = Number(el.value), r = ruang.filter((x) => x.level === l).sort((a, b) => (b.luas_m2 ?? 0) - (a.luas_m2 ?? 0));
      jalan(r.find((x) => /koridor|selasar|lobi|sirkulasi/i.test(x.nama)) ?? r[0]);
    }
  });
  for (const [ev, on] of [['pointerdown', true], ['pointerup', false], ['pointerleave', false], ['pointercancel', false]] as const) {
    root.addEventListener(ev, (e) => { const a = (e.target as HTMLElement).closest?.<HTMLElement>('[data-arah]')?.dataset.arah; if (a) viewer.langkah(a as 'maju', on); }, true);
  }
  root.addEventListener('click', (ev) => {
    const b = (ev.target as HTMLElement).closest<HTMLButtonElement>('button');
    if (!b) return;
    const d = b.dataset;
    if (d.lajur) {
      root.querySelectorAll<HTMLElement>('[data-lajur]').forEach((x) => x.setAttribute('aria-selected', String(x === b)));
      root.querySelectorAll<HTMLElement>('[data-isi]').forEach((x) => { x.hidden = x.dataset.isi !== d.lajur; });
      if (d.lajur === 'ruang') void siap.then(muatRuang).then(isiRuang);
      if (d.lajur === 'cari') { isiCari(); $('[data-cari]').focus({ preventScroll: true }); }
    } else if (d.muatMep !== undefined) void muatMep();
    else if (d.sis) {
      const on = b.getAttribute('aria-pressed') !== 'true';
      for (const s of d.sis === '*' ? mep!.sistem.map((x) => x.kode) : [d.sis]) sistem(s, on);
      isiMep();
      root.querySelector<HTMLElement>(`[data-sis="${d.sis}"]`)?.focus({ preventScroll: true });
      hitung();
    } else if (d.warna) void siap.then(() => warnai(d.warna as Warna));
    else if (d.hanya) {
      ev.preventDefault();
      const k = d.hanya;
      st.mati = new Set(daun().filter((x) => !(k.endsWith('|') ? x.startsWith(k) : x === k)));
      centang();
      saring();
    } else if (d.pulih !== undefined) { st.mati.clear(); viewer.highlight(null); centang(); saring(); }
    else if (d.unsur) {
      const e = data!.elemen.get(d.unsur)!;
      viewer.highlight(null);
      if (!st.xray) tembus(true); // unsur di dalam gedung tetap terlihat
      pilih(e);
      const p = $('[data-panel]');
      if (!viewer.pilih(e.id, getComputedStyle(p).position === 'absolute' ? p.offsetWidth / 2 : 0)) $('[data-hasil-cari] p').textContent = tb('taAda');
    } else if (d.sorotSemua !== undefined) viewer.highlight(cari().map((e) => e.id));
    else if (d.ruang) {
      const r = ruang.find((x) => x.id === d.ruang)!;
      pilihLantai(r.level);
      const k = keKotak(r), c = k.getCenter(new Vector3());
      viewer.tandaRuang(k);
      viewer.view('top');
      viewer.focus([c.x, k.min.y, c.z], 3.2);
    } else if (d.masuk) { if (alat) tutupAlat(); jalan(ruang.find((x) => x.id === d.masuk)); $('.stage').scrollIntoView({ block: 'nearest' }); }
    else if (d.tutupAlat !== undefined) tutupAlat();
    else if (d.alat === 'tembus') tembus(!st.xray);
    else if (d.alat === 'foto') void viewer.foto().then((f) => unduh('bim-studio-rstb.png', f, 'image/png'));
    else if (d.alat === 'penuh') { if (document.fullscreenElement) void document.exitFullscreen(); else void $('.view').requestFullscreen?.(); }
    else if (d.alat) bukaAlat(d.alat);
    else if (d.simpanSudut !== undefined) {
      const i = $<HTMLInputElement>('[data-nama-sudut]'), l = simpanan();
      localStorage.setItem(SIMPANAN, JSON.stringify([...l, { n: i.value.trim().slice(0, 60) || tb('sudutKe', { n: l.length + 1 }), s: sandi(kini()) }].slice(-30)));
      i.value = '';
      isiSudut();
    } else if (d.ke) { const s = urai(simpanan()[Number(d.ke)].s); if (s) void terap(s); }
    else if (d.buang) { localStorage.setItem(SIMPANAN, JSON.stringify(simpanan().filter((_, i) => i !== Number(d.buang)))); isiSudut(); }
    else if (d.tautan !== undefined) {
      const u = `${location.origin}${location.pathname}#/proyek/model/v=${sandi(kini())}`;
      void navigator.clipboard.writeText(u).then(() => { b.textContent = tb('tersalin'); setTimeout(() => { b.textContent = tb('sudutTautan'); }, 1800); }, () => { prompt(tb('sudutTautan'), u); });
    } else if (d.csv !== undefined && data) {
      const l = [...data.elemen.values()].filter(tampil), des = (n?: number) => (n == null ? '' : getLang() === 'id' ? String(n).replace('.', ',') : n);
      unduh('bim-studio-unsur.csv', csv(['GlobalId', t('level.title'), tb('namaUnsur'), 'IfcClass', t('filter.title'), tb('sistem'), t('el.volume'), t('dim.length_m'), t('el.grade'), 'RAB'],
        l.map((e) => [e.id, levelName(e.level), e.nama ?? e.tipe, e.kelas, t(`cat.${e.kategori}` as Key), kel(e), des(e.volume_m3), des(e.dimensi?.length_m), e.mutu, e.rab?.join(', ')])), 'text/csv;charset=utf-8');
    }
  });

  return {
    lantai(l) { st.level = l; viewer.tandaRuang(null); hitung() },
    grup(g, on) { if (on) st.off.delete(g); else st.off.add(g); hitung(); },
    situs(on) { st.site = on; hitung(); },
    reset() {
      if (alat) tutupAlat();
      Object.assign(st, { level: null, site: true, xray: false, urai: 0, warna: 'asli', kotak: null });
      st.off.clear(); st.mati.clear(); st.sistemMati.clear();
      opsi('');
      warnai('asli');
      tekan($('[data-alat="tembus"]'), false);
      isiMep(); centang(); hitung();
    },
    dariAlamat(teks) {
      const s = teks.startsWith('v=') ? urai(teks.slice(2)) : null;
      if (s) void terap(s);
      return !!s;
    },
  };
}
