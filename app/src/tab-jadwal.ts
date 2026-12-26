// Tab Jadwal 4D: program lapangan (Gantt + jaringan CPM), penggeser waktu yang membangun model per kegiatan,
// alat lapangan dan site layout K3 per fase, serta kurva S rencana. Data: data/jadwal.json, kurva_s.json (P1).
import './styles/jadwal.css';
import id from './i18n/jadwal.id.json';
import en from './i18n/jadwal.en.json';
import kurvaUrl from '../../data/kurva_s.json?url';
import { getLang, t } from './i18n';
import { loadData, loadMep, type Data, type Tugas } from './data';
import type { Viewer } from './viewer';
import type { Lapangan } from './alat';

type K = keyof typeof id;
const dict: Record<'id' | 'en', Record<K, string>> = { id, en };
const tj = (k: K, v: Record<string, string | number> = {}) =>
  dict[getLang()][k].replace(/\{(\w+)\}/g, (_, x: string) => String(v[x] ?? ''));
const namaTugas = (kode: string) => (dict[getLang()] as Record<string, string>)[`task.${kode}`] ?? kode;
const esc = (s: unknown) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const locale = () => (getLang() === 'id' ? 'id-ID' : 'en-GB');

interface Pendahulu { uid: number; tipe: string; jeda_hari: number }
interface TugasJ extends Tugas {
  uid: number; kritis: boolean; mulai_minggu: number; durasi_minggu: number; selesai_minggu: number; bobot: number;
  pendahulu: Pendahulu[]; pendahulu_teks: string; catatan: string;
}
interface Minggu { minggu: number; kumulatif: number; realisasi: number | null }

const PENDUKUNG = new Set(['MP', 'SMKK']); // berjalan sepanjang proyek: tidak disebut di label fase
const MULAI = '2028-01-03'; // jadwal.json "mulai"

export const jadwalTab = () => `
  <div class="j4d" data-jadwal>
    <aside class="card j-prog" aria-label="${tj('programme')}">
      <header class="j-head">
        <div><h2>${tj('programme')}</h2><p class="muted" data-count></p></div>
        <div class="seg" role="group" aria-label="${tj('programme')}">
          <button type="button" data-mode="gantt" aria-pressed="true">${tj('view.gantt')}</button>
          <button type="button" data-mode="net" aria-pressed="false">${tj('view.net')}</button>
        </div>
      </header>
      <ul class="j-key"><li><i class="crit"></i>${tj('critical')}</li><li><i></i>${tj('noncritical')}</li></ul>
      <div class="gantt" data-gantt></div>
      <div class="net" data-net hidden></div>
      <div class="j-detail" data-detail aria-live="polite"></div>
    </aside>
    <div class="j-main">
      <div class="stage" data-viewer="interactive">
        <span class="stage-note">${t('viewer.note')}</span>
        <div class="j-chip" data-chip aria-live="off"></div>
      </div>
      <div class="j-time card">
        <button type="button" class="j-play" data-play aria-pressed="false"><span aria-hidden="true">▶</span> ${tj('play')}</button>
        <input type="range" min="0" max="98" step="0.1" value="0" data-week aria-label="${tj('slider')}" />
        <output data-week-label></output>
        <label class="j-speed">${tj('speed')}
          <select data-speed><option value="1">1×</option><option value="2" selected>2×</option><option value="4">4×</option></select>
        </label>
        <label class="j-check"><input type="checkbox" data-kamera checked /> ${tj('camera')}</label>
      </div>
      <p class="hint muted">${tj('hint')}</p>
    </div>
    <div class="j-cards">
      <section class="card">
        <h3>${tj('scurve')}</h3>
        <svg class="scurve" data-scurve viewBox="0 0 320 150" role="img" aria-label="${tj('scurve')}"></svg>
        <p class="note">${tj('scurve.real')}</p>
      </section>
      <section class="card">
        <h3>${tj('layout')}</h3>
        <label class="j-check"><input type="checkbox" data-layout /> ${tj('layout.on')}</label>
        <ul class="legend">
          ${(['active', 'equip', 'route', 'store', 'office', 'crane', 'danger', 'safe'] as const)
            .map((k) => `<li><i class="lg-${k}"></i>${tj(`leg.${k}`)}</li>`).join('')}
        </ul>
        <p class="note">${tj('layout.note')}</p>
      </section>
      <section class="card">
        <h3>${tj('assume')} <span class="badge">[${getLang() === 'id' ? 'Asumsi' : 'Assumption'}]</span></h3>
        <p class="note">${tj('assume.note')}</p>
      </section>
    </div>
  </div>`;

const tanggal = (w: number) => {
  const d = new Date(`${MULAI}T00:00:00`);
  d.setDate(d.getDate() + Math.round(w * 7));
  return d.toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric' });
};
const tglIso = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric' });

/** Rencana tampil tiap elemen: [minggu muncul, minggu selesai]. */
function rencana4d(d: Data, tugas: TugasJ[], viewer: Viewer, total: number) {
  const skor = (f: Tugas['tautan_4d'][number]) => (f.kelompok ? 2 : 0) + (f.lantai ? 1 : 0) + (f.kategori ? 0.5 : 0);
  const per = new Map<string, { id: string; c: [number, number, number]; level: number }[]>();
  const plan = new Map<string, [number, number]>();
  for (const el of viewer.elements()) {
    const e = d.elemen.get(el.id);
    let kode: string | undefined;
    let best = -1;
    if (e) {
      for (const tg of tugas) {
        for (const f of tg.tautan_4d) {
          const cocok = (!f.kategori || f.kategori.includes(e.kategori)) && (!f.kelompok || f.kelompok.includes(e.kelompok)) &&
            (!f.lantai || f.lantai.includes(e.lantai));
          if (cocok && skor(f) > best) { best = skor(f); kode = tg.kode; } // tautan paling spesifik menang
        }
      }
      // [Asumsi P3] elemen tanpa tautan: struktur basement dan pelat LT1 ikut galian (GAL)
      if (!kode && e.kategori === 'struktur' && (e.lantai === 'B1' || e.kelompok === 'Pelat lantai')) kode = 'GAL';
    }
    if (!kode) { plan.set(el.id, [total - 4, total - 3]); continue; } // konteks (mobil, pohon, papan nama): saat serah terima
    if (!per.has(kode)) per.set(kode, []);
    per.get(kode)!.push({ id: el.id, c: el.center, level: el.level });
  }
  const jumlah = new Map<string, number>();
  for (const tg of tugas) {
    const list = per.get(tg.kode) ?? [];
    jumlah.set(tg.kode, list.length);
    // urutan pasang: lantai bawah dulu, lalu dari bawah ke atas, lalu menyapu arah x
    // pondasi mengikuti arah gali (barat ke timur) supaya tidak muncul di tanah yang belum digali
    if (tg.kode === 'GAL') list.sort((a, b) => a.c[0] - b.c[0] || a.c[1] - b.c[1]);
    else list.sort((a, b) => a.level - b.level || Math.round(a.c[1]) - Math.round(b.c[1]) || a.c[0] - b.c[0]);
    const dur = tg.durasi_minggu;
    const aktif = Math.min(dur, Math.max(2, dur * 0.25)); // lama elemen tampil oranye
    list.forEach((x, i) => {
      const a = tg.mulai_minggu + (list.length > 1 ? i / (list.length - 1) : 0) * (dur - aktif);
      plan.set(x.id, [a, a + aktif]);
    });
  }
  return { plan, jumlah };
}

export function mountJadwal(root: HTMLElement, viewer: Viewer) {
  const $ = <T extends HTMLElement = HTMLElement>(s: string) => root.querySelector<T>(s)!;
  const gantt = $('[data-gantt]');
  const net = $('[data-net]');
  const detail = $('[data-detail]');
  const chip = $('[data-chip]');
  const slider = $<HTMLInputElement>('[data-week]');
  const label = $<HTMLOutputElement>('[data-week-label]');
  const play = $<HTMLButtonElement>('[data-play]');
  const kameraCek = $<HTMLInputElement>('[data-kamera]');
  const svgS = root.querySelector<SVGSVGElement>('[data-scurve]')!;

  let tugas: TugasJ[] = [];
  let total = 98;
  let week = 0;
  let playing = false;
  let speed = 2;
  let layout = false;
  let kurva: Minggu[] = [];
  let plan = new Map<string, [number, number]>();
  let jumlah = new Map<string, number>();
  let lap: Lapangan | undefined;
  let rows: HTMLElement[] = [];
  const t0 = performance.now();

  // kamera otomatis: mengitari gedung pelan-pelan, naik mengikuti lantai yang dikerjakan
  let otomatis = true;
  const KAMERA: [number, number, number, number][] = [ // minggu, sudut (derajat), tinggi kamera, jarak
    [0, 218, 62, 150], [8, 236, 34, 104], [16, 262, 40, 92], [24, 292, 32, 104], [36, 318, 40, 118], [50, 236, 46, 126], [62, 222, 26, 112], [78, 246, 30, 122], [98, 232, 24, 138],
  ];
  const gerakkan = () => {
    const i = Math.max(0, KAMERA.findIndex((k, j) => week >= k[0] && week <= (KAMERA[j + 1]?.[0] ?? Infinity)));
    const a = KAMERA[i], b = KAMERA[Math.min(i + 1, KAMERA.length - 1)];
    const u = b[0] > a[0] ? (week - a[0]) / (b[0] - a[0]) : 0, e = u * u * (3 - 2 * u);
    const [, sudut, tinggi, jarak] = a.map((v, j) => v + (b[j] - v) * e);
    const s = ((360 - sudut) * Math.PI) / 180, naik = Math.min(11, Math.max(0, (week - 14) * 0.32));
    viewer.kamera([-10 + Math.cos(s) * jarak, tinggi, -22 + Math.sin(s) * jarak], [-8, naik, -22]);
  };

  const setText = (el: HTMLElement, s: string) => { if (el.textContent !== s) el.textContent = s; };

  const kumulatif = (w: number) => {
    if (!kurva.length || w <= 0) return 0;
    const i = Math.min(kurva.length - 1, Math.floor(w));
    const prev = i > 0 ? kurva[i - 1].kumulatif : 0;
    return prev + (kurva[i].kumulatif - prev) * Math.min(1, w - i);
  };

  const render = () => {
    const now = (performance.now() - t0) / 1000;
    slider.value = String(week);
    root.style.setProperty('--x', String(week / total));
    const persen = (kumulatif(week) * 100).toLocaleString(locale(), { maximumFractionDigits: 1, minimumFractionDigits: 1 });
    setText(label, `${tj('week')} ${Math.min(total, Math.floor(week) + 1)} · ${tanggal(week)}`);
    const jalan = tugas.filter((x) => week >= x.mulai_minggu && week < x.selesai_minggu && !PENDUKUNG.has(x.kode));
    const fase = week >= total ? tj('done') : jalan.length ? jalan.map((x) => x.kode).join(' · ') : tj('idle');
    chip.innerHTML = `<strong>${esc(fase)}</strong><span>${esc(`${tj('scurve.plan')} ${persen} %`)}</span>` +
      (jalan.length && week < total ? `<span class="muted">${esc(jalan.slice(0, 2).map((x) => namaTugas(x.kode)).join('; '))}</span>` : '');
    rows.forEach((r, i) => {
      const x = tugas[i];
      r.classList.toggle('on', week >= x.mulai_minggu && week < x.selesai_minggu);
      r.classList.toggle('past', week >= x.selesai_minggu);
    });
    // kurva S
    const cur = svgS.querySelector<SVGGElement>('[data-cur]');
    if (cur) {
      const x = 34 + (week / total) * 276, y = 128 - kumulatif(week) * 116;
      cur.setAttribute('transform', `translate(${x.toFixed(1)} 0)`);
      cur.querySelector('circle')!.setAttribute('cy', y.toFixed(1));
      const tx = cur.querySelector('text')!;
      tx.setAttribute('y', String(Math.max(14, y - 8)));
      tx.setAttribute('text-anchor', x > 250 ? 'end' : 'start');
      tx.textContent = `${persen} %`;
    }
    if (plan.size) viewer.minggu(week);
    lap?.update(week, now, layout);
    if (playing && otomatis) gerakkan();
    viewer.redraw(playing);
  };

  const bar = (x: TugasJ) =>
    `<span class="g-bar${x.kritis ? ' crit' : ''}" style="left:${(x.mulai_minggu / total) * 100}%;width:${(x.durasi_minggu / total) * 100}%"></span>`;

  const buildGantt = () => {
    const tahun = [0, 52].map((w) => `<span style="left:${(w / total) * 100}%">${2028 + (w ? 1 : 0)}</span>`).join('');
    gantt.innerHTML = `<div class="g-axis"><span></span><span class="g-years">${tahun}</span></div>` + tugas.map((x) => `
      <button type="button" class="g-row" data-task="${x.kode}" title="${esc(`${namaTugas(x.kode)} · ${tglIso(x.mulai)}–${tglIso(x.selesai)}`)}">
        <span class="g-code">${x.kode}</span><span class="g-name">${esc(namaTugas(x.kode))}</span>
        <span class="g-track">${bar(x)}</span>
      </button>`).join('');
    rows = [...gantt.querySelectorAll<HTMLElement>('.g-row')];
  };

  const buildNet = () => {
    const byUid = new Map(tugas.map((x) => [x.uid, x]));
    const penerus = new Set(tugas.flatMap((x) => x.pendahulu.map((p) => p.uid)));
    const kol = new Map<number, number>();
    const depth = (x: TugasJ): number => {
      if (kol.has(x.uid)) return kol.get(x.uid)!;
      const v = x.pendahulu.length ? Math.max(...x.pendahulu.map((p) => depth(byUid.get(p.uid)!))) + 1 : 0;
      kol.set(x.uid, v);
      return v;
    };
    const utama = tugas.filter((x) => x.pendahulu.length || penerus.has(x.uid));
    const dukung = tugas.filter((x) => !utama.includes(x));
    utama.forEach(depth);
    const W = 74, H = 40, GX = 26, GY = 14;
    const pos = new Map<number, [number, number]>();
    const isi = new Map<number, number>();
    [...utama].sort((a, b) => a.mulai_minggu - b.mulai_minggu).forEach((x) => {
      const c = kol.get(x.uid)!;
      const r = isi.get(c) ?? 0;
      isi.set(c, r + 1);
      pos.set(x.uid, [8 + c * (W + GX), 8 + r * (H + GY)]);
    });
    const tinggiUtama = Math.max(...isi.values()) * (H + GY) + 8;
    dukung.forEach((x, i) => pos.set(x.uid, [8 + i * (W + GX), tinggiUtama + 30]));
    const lebar = Math.max(...[...pos.values()].map((p) => p[0])) + W + 8;
    const tinggi = tinggiUtama + 30 + H + 8;
    const panah = utama.flatMap((x) => x.pendahulu.map((p) => {
      const [ax, ay] = pos.get(p.uid)!;
      const [bx, by] = pos.get(x.uid)!;
      const kritis = x.kritis && byUid.get(p.uid)!.kritis;
      const x1 = ax + W, y1 = ay + H / 2, x2 = bx, y2 = by + H / 2, mx = (x1 + x2) / 2;
      return `<path class="${kritis ? 'crit' : ''}" d="M${x1} ${y1} C${mx} ${y1} ${mx} ${y2} ${x2 - 4} ${y2}" marker-end="url(#j-arrow${kritis ? '-c' : ''})"><title>${esc(`${byUid.get(p.uid)!.kode} → ${x.kode} ${p.tipe}${p.jeda_hari ? ` +${p.jeda_hari / 5}` : ''}`)}</title></path>`;
    })).join('');
    const kotak = tugas.map((x) => {
      const [px, py] = pos.get(x.uid)!;
      return `<g class="n${x.kritis ? ' crit' : ''}" data-task="${x.kode}" tabindex="0" role="button" transform="translate(${px} ${py})">
        <title>${esc(namaTugas(x.kode))}</title>
        <rect width="${W}" height="${H}" rx="6"/><text x="${W / 2}" y="16">${x.kode}</text>
        <text class="s" x="${W / 2}" y="31">${x.mulai_minggu}–${x.selesai_minggu}</text></g>`;
    }).join('');
    net.innerHTML = `<p class="note">${tj('net.hint')}</p>
      <div class="net-scroll"><svg width="${lebar}" height="${tinggi}" viewBox="0 0 ${lebar} ${tinggi}" role="img" aria-label="${tj('view.net')}">
        <defs>${['', '-c'].map((s) => `<marker id="j-arrow${s}" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path class="${s ? 'crit' : ''}" d="M0 0L8 4L0 8z"/></marker>`).join('')}</defs>
        ${panah}<text class="lbl" x="8" y="${tinggiUtama + 22}">${tj('net.support')}</text>${kotak}</svg></div>`;
  };

  const buildKurva = () => {
    const pts = kurva.map((m) => `${(34 + (m.minggu / total) * 276).toFixed(1)},${(128 - m.kumulatif * 116).toFixed(1)}`).join(' ');
    const grid = [0, 0.5, 1].map((v) => `<line x1="34" x2="310" y1="${128 - v * 116}" y2="${128 - v * 116}"/><text x="28" y="${132 - v * 116}" text-anchor="end">${v * 100}%</text>`).join('');
    svgS.innerHTML = `<g class="grid">${grid}<text x="34" y="146">${tj('week')} 0</text><text x="310" y="146" text-anchor="end">${total}</text></g>
      <polyline class="plan" points="34,128 ${pts}"/>
      <g data-cur><line y1="12" y2="128"/><circle r="4" cx="0" cy="128"/><text x="6" y="20"></text></g>`;
  };

  const showDetail = (kode: string) => {
    const x = tugas.find((y) => y.kode === kode);
    if (!x) return;
    const tautan = x.tautan_4d.map((f) => [f.kategori?.join(', '), f.kelompok?.join(', '), f.lantai?.join(', ')].filter(Boolean).join(' / ')).join('; ');
    const n = jumlah.get(kode) ?? 0;
    const baris: [string, string][] = [
      [tj('task.dates'), `${tglIso(x.mulai)} – ${tglIso(x.selesai)}`],
      [tj('task.dur'), tj('task.weeks', { n: x.durasi_minggu })],
      [tj('task.weight'), `${(x.bobot * 100).toLocaleString(locale(), { maximumFractionDigits: 3 })} %`],
      [tj('task.pred'), x.pendahulu_teks],
      [tj('task.link'), n ? `${n.toLocaleString(locale())} · ${tautan}` : tj('assume.none')],
      [tj('task.note'), x.catatan],
    ];
    detail.innerHTML = `<h3>${x.kode} · ${esc(namaTugas(x.kode))}${x.kritis ? ` <span class="badge">${tj('critical')}</span>` : ''}</h3>
      <dl class="rows">${baris.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
      ${n ? `<p class="note">[${getLang() === 'id' ? 'Asumsi' : 'Assumption'}] ${tj('assume')}</p>` : ''}`;
    root.querySelectorAll('[data-task]').forEach((el) => el.classList.toggle('sel', (el as HTMLElement).dataset.task === kode));
  };

  // --- putar
  let last = 0;
  const loop = (ts: number) => {
    if (!playing || !root.isConnected) return;
    const dt = last ? Math.min(0.1, (ts - last) / 1000) : 0;
    last = ts;
    week = Math.min(total, week + dt * speed * 1.25); // 1× ≈ 78 s untuk 98 minggu
    render();
    if (week >= total) setPlay(false);
    else requestAnimationFrame(loop);
  };
  const setPlay = (on: boolean) => {
    playing = on;
    play.setAttribute('aria-pressed', String(on));
    play.innerHTML = `<span aria-hidden="true">${on ? '❚❚' : '▶'}</span> ${on ? tj('pause') : tj('play')}`;
    if (on) {
      if (week >= total) week = 0;
      last = 0;
      requestAnimationFrame(loop);
    }
  };

  const seek = (w: number) => {
    week = Math.max(0, Math.min(total, w));
    render();
  };

  // --- data
  void Promise.all([
    loadData(),
    fetch(kurvaUrl).then((r) => r.json() as Promise<{ minggu: Minggu[] }>),
    import('./alat'),
    viewer.ready,
    // MEP lengkap ikut dipasang; di HP dilewati supaya tetap ringan
    matchMedia('(pointer: fine)').matches ? Promise.all([viewer.muatMep(), loadMep()]).catch((e) => console.error(e)) : undefined,
  ]).then(([d, k, alat]) => {
    if (!root.isConnected) return;
    tugas = d.tugas as TugasJ[];
    total = Math.max(...tugas.map((x) => x.selesai_minggu));
    slider.max = String(total);
    kurva = k.minggu;
    setText($('[data-count]'), tj('programme.count', { n: tugas.length, w: total }));
    buildGantt();
    buildNet();
    buildKurva();
    ({ plan, jumlah } = rencana4d(d, tugas, viewer, total));
    const lt = new Map(d.elevasi.map((e) => [e.level, e.elevasi_m - d.offset[2]]));
    const rentang = Object.fromEntries(tugas.map((x) => [x.kode, [x.mulai_minggu, x.selesai_minggu] as [number, number]]));
    lap = alat.buatLapangan(viewer.bounds(), (lt.get(1) ?? 0) - 1, lt.get(-1) ?? -3.8, rentang, viewer.bahan);
    viewer.add(lap.root);
    viewer.jadwal(plan);
    viewer.onGerak = () => { otomatis = false; kameraCek.checked = false; };
    gerakkan();
    showDetail('GAL');
    seek(16); // awal galian
  }).catch((err) => {
    console.error(err);
    detail.innerHTML = `<p>${t('panel.error')}</p>`;
  });

  slider.addEventListener('input', () => {
    setPlay(false);
    seek(Number(slider.value));
  });
  $<HTMLSelectElement>('[data-speed]').addEventListener('change', (e) => (speed = Number((e.target as HTMLSelectElement).value)));
  kameraCek.addEventListener('change', () => {
    otomatis = kameraCek.checked;
    if (otomatis) gerakkan();
    render();
  });
  $<HTMLInputElement>('[data-layout]').addEventListener('change', (e) => {
    layout = (e.target as HTMLInputElement).checked;
    render();
  });

  const pilihTugas = (kode: string) => {
    const x = tugas.find((y) => y.kode === kode);
    if (!x) return;
    setPlay(false);
    showDetail(kode);
    seek(x.mulai_minggu + Math.min(x.durasi_minggu * 0.5, 2));
  };
  root.addEventListener('click', (ev) => {
    const el = ev.target as Element;
    if (el.closest('[data-play]')) return setPlay(!playing);
    const mode = el.closest<HTMLElement>('[data-mode]')?.dataset.mode;
    if (mode) {
      net.hidden = mode !== 'net';
      gantt.hidden = mode === 'net';
      root.querySelectorAll('[data-mode]').forEach((b) => b.setAttribute('aria-pressed', String((b as HTMLElement).dataset.mode === mode)));
      return;
    }
    const kode = el.closest<HTMLElement | SVGElement>('[data-task]')?.dataset.task;
    if (kode) pilihTugas(kode);
  });
  root.addEventListener('keydown', (ev) => {
    const kode = (ev.target as SVGElement).dataset?.task;
    if (kode && (ev.key === 'Enter' || ev.key === ' ') && (ev.target as Element).tagName === 'g') {
      ev.preventDefault();
      pilihTugas(kode);
    }
  });
}
