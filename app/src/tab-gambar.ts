// Tab Gambar: daftar lembar per disiplin di kiri, lembar dengan zoom/geser di kanan.
import './styles/gambar.css';
import { lembarElemen, loadData, type Data, type Lembar } from './data';
import { t } from './i18n';
import { tg, type KunciGambar } from './i18n/gambar';
import { besar, kecil } from './panel';

export const DISIPLIN = ['arsitektur', 'struktur', 'mep', 'rks'] as const;
const esc = (s: unknown) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const url = (l: Lembar) => besar[`../../data/${l.berkas}`];
const ZOOM_MAKS = 8;

/** GlobalId elemen yang terkait satu lembar ([Asumsi], kebalikan lembarElemen). */
export const elemenLembar = (data: Data, no: string) =>
  [...data.elemen.values()].filter((e) => lembarElemen(e).includes(no)).map((e) => e.id);

export async function mountGambar(root: HTMLElement, awal: string) {
  root.innerHTML = `<p class="muted">${tg('loading')}</p>`;
  let data: Data;
  try {
    data = await loadData();
  } catch (err) {
    console.error(err);
    root.innerHTML = `<p class="stage-error">${tg('error')}</p>`;
    return;
  }
  const semua = [...data.lembar.values()];
  const tertaut = new Set([...data.elemen.values()].flatMap(lembarElemen));
  let disiplin = '';
  let kini = data.lembar.get(awal) ?? semua[0];

  root.innerHTML = `
    <aside class="card g-daftar" aria-label="${tg('daftar')}">
      <div class="g-seg" role="group" aria-label="${tg('daftar')}">
        ${['', ...DISIPLIN].map((d) => `<button type="button" data-disiplin="${d}" aria-pressed="${d === ''}">${tg((d || 'semua') as KunciGambar)}</button>`).join('')}
      </div>
      <input type="search" data-cari placeholder="${tg('cari')}" aria-label="${tg('cari')}" />
      <p class="muted kecil" data-jumlah aria-live="polite"></p>
      <ul class="g-list" data-list></ul>
    </aside>
    <section class="g-utama">
      <header class="g-kepala"><div><h2 data-judul></h2><p class="muted kecil" data-info></p></div>
        <div class="g-aksi">
          <button type="button" data-geser="-1">‹ <span>${tg('sebelum')}</span></button>
          <button type="button" data-geser="1"><span>${tg('berikut')}</span> ›</button>
        </div></header>
      <div class="stage g-panggung" data-panggung tabindex="0" role="group">
        <img data-gambar alt="" draggable="false" />
        <div class="g-zoom">
          <button type="button" data-zoom="1.5" aria-label="${tg('perbesar')}" title="${tg('perbesar')}">+</button>
          <button type="button" data-zoom="0.667" aria-label="${tg('perkecil')}" title="${tg('perkecil')}">−</button>
          <button type="button" data-zoom="0" aria-label="${tg('pas')}" title="${tg('pas')}">⤢</button>
        </div>
      </div>
      <div class="g-kaki"><a class="btn" data-model hidden>${tg('diModel')}</a><a data-buka target="_blank" rel="noopener">${tg('buka')}</a></div>
      <p class="muted kecil" data-asumsi hidden>${tg('diModelNote')} <span class="badge">${t('asumsi')}</span></p>
      <p class="muted kecil">${tg('petunjuk')}</p>
    </section>`;

  const el = <T extends HTMLElement>(s: string) => root.querySelector<T>(s)!;
  const list = el('[data-list]');
  const cari = el<HTMLInputElement>('[data-cari]');
  const panggung = el('[data-panggung]');
  const img = el<HTMLImageElement>('[data-gambar]');

  // --- zoom dan geser: gambar selalu menutup panggung atau berada di tengahnya ---
  let z = 1, x = 0, y = 0;
  const terap = () => {
    const w = panggung.clientWidth, h = panggung.clientHeight;
    const iw = img.clientWidth * z, ih = img.clientHeight * z;
    const jepit = (v: number, ruang: number, isi: number) => (isi <= ruang ? (ruang - isi) / 2 : Math.min(0, Math.max(ruang - isi, v)));
    x = jepit(x, w, iw);
    y = jepit(y, h, ih);
    img.style.transform = `translate(${x}px, ${y}px) scale(${z})`;
  };
  const zoom = (f: number, px = panggung.clientWidth / 2, py = panggung.clientHeight / 2) => {
    const baru = f === 0 ? 1 : Math.min(ZOOM_MAKS, Math.max(1, z * f));
    x = px - ((px - x) * baru) / z;
    y = py - ((py - y) * baru) / z;
    z = baru;
    terap();
  };
  const resize = new ResizeObserver(() => (root.isConnected ? terap() : resize.disconnect()));
  resize.observe(panggung);
  img.addEventListener('load', terap);

  const tunjuk = new Map<number, { x: number; y: number }>();
  panggung.addEventListener('pointerdown', (e) => {
    if ((e.target as HTMLElement).closest('button')) return;
    tunjuk.set(e.pointerId, { x: e.clientX, y: e.clientY });
    panggung.setPointerCapture(e.pointerId);
  });
  panggung.addEventListener('pointermove', (e) => {
    const lama = tunjuk.get(e.pointerId);
    if (!lama) return;
    const lain = [...tunjuk].find(([k]) => k !== e.pointerId)?.[1];
    if (lain) {
      const r = panggung.getBoundingClientRect();
      const jarak = (p: { x: number; y: number }) => Math.hypot(p.x - lain.x, p.y - lain.y) || 1;
      zoom(jarak({ x: e.clientX, y: e.clientY }) / jarak(lama), (e.clientX + lain.x) / 2 - r.left, (e.clientY + lain.y) / 2 - r.top);
    } else {
      x += e.clientX - lama.x;
      y += e.clientY - lama.y;
      terap();
    }
    tunjuk.set(e.pointerId, { x: e.clientX, y: e.clientY });
  });
  for (const n of ['pointerup', 'pointercancel'] as const) panggung.addEventListener(n, (e) => tunjuk.delete(e.pointerId));
  panggung.addEventListener('wheel', (e) => {
    e.preventDefault();
    const r = panggung.getBoundingClientRect();
    zoom(Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top);
  }, { passive: false });

  // --- daftar dan lembar ---
  const tersaring = () => {
    const q = cari.value.trim().toLowerCase();
    return semua.filter((l) => (!disiplin || l.disiplin === disiplin) && (!q || `${l.no} ${l.judul}`.toLowerCase().includes(q)));
  };
  const daftar = () => {
    const l = tersaring();
    el('[data-jumlah]').textContent = l.length ? tg('jumlah', { n: l.length }) : tg('kosong');
    list.innerHTML = l.map((s) => `<li><button type="button" data-no="${esc(s.no)}"${s === kini ? ' aria-current="true"' : ''}>
      <img src="${kecil[`../../data/${s.kecil}`]}" alt="" loading="lazy" /><span><strong>${esc(s.no)}</strong> ${esc(s.judul)}</span></button></li>`).join('');
  };
  const tampil = (l: Lembar) => {
    kini = l;
    z = 1;
    x = y = 0;
    img.src = url(l);
    img.alt = `${l.no} ${l.judul}`;
    img.style.aspectRatio = `${l.lebar} / ${l.tinggi}`;
    panggung.setAttribute('aria-label', tg('panggung', { no: l.no, judul: l.judul }));
    el('[data-judul]').textContent = `${l.no} · ${l.judul}`;
    el('[data-info]').textContent = [
      tg(l.disiplin as KunciGambar),
      l.skala && /\d/.test(l.skala) ? tg('skala', { s: l.skala }) : '',
      tg('halaman', { n: l.halaman }), `${tg('sumber')}: ${l.sumber}`,
    ].filter(Boolean).join(' · ');
    const ada = tertaut.has(l.no);
    const m = el<HTMLAnchorElement>('[data-model]');
    m.hidden = !ada;
    m.href = `#/proyek/model/${l.no}`;
    el('[data-asumsi]').hidden = !ada;
    el<HTMLAnchorElement>('[data-buka]').href = url(l);
    list.querySelectorAll<HTMLElement>('[data-no]').forEach((b) =>
      b.dataset.no === l.no ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current'));
    const aktif = list.querySelector<HTMLElement>('[aria-current]');
    if (aktif) list.scrollTop = aktif.offsetTop - list.clientHeight / 2 + aktif.clientHeight / 2; // hanya daftar yang bergulir
    history.replaceState(null, '', `#/proyek/gambar/${l.no}`); // tautan bisa dibagikan, tanpa memicu router
    terap();
  };
  const geser = (n: number) => {
    const l = tersaring();
    if (l.length) tampil(l[(l.indexOf(kini) + n + l.length) % l.length] ?? l[0]);
  };

  cari.addEventListener('input', daftar);
  panggung.addEventListener('keydown', (e) => {
    const aksi: Record<string, () => void> = {
      ArrowLeft: () => geser(-1), ArrowRight: () => geser(1), '+': () => zoom(1.5), '=': () => zoom(1.5), '-': () => zoom(1 / 1.5), '0': () => zoom(0),
    };
    if (!aksi[e.key]) return;
    e.preventDefault();
    aksi[e.key]();
  });
  root.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button');
    if (!b) return;
    const d = b.dataset;
    if (d.no) tampil(data.lembar.get(d.no)!);
    else if (d.geser) geser(Number(d.geser));
    else if (d.zoom) zoom(Number(d.zoom));
    else if (d.disiplin !== undefined) {
      disiplin = d.disiplin;
      root.querySelectorAll('[data-disiplin]').forEach((s) => s.setAttribute('aria-pressed', String(s === b)));
      daftar();
    }
  });

  daftar();
  tampil(kini);
}
