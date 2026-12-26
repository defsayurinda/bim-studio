// Tab Biaya 5D: KPI, komposisi divisi, kurva S + cashflow, RAB bertingkat, BOQ tertaut model.
import './styles/biaya.css';
import rabUrl from '../../data/rab.json?url';
import boqUrl from '../../data/boq.json?url';
import kurvaUrl from '../../data/kurva_s.json?url';
import jadwalUrl from '../../data/jadwal.json?url';
import { angka, cashflow, csvRab, uraiPagu, elemenBoq, rupiah, rupiahPendek, type Boq, type ItemRab, type Minggu, type Periode, type Rab } from './biaya-data';
import { grafik } from './biaya-chart';
import { loadData, type Data } from './data';
import { getLang, t } from './i18n';
import { tb } from './i18n/biaya';
import type { Viewer } from './viewer';

const esc = (s: unknown) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const get = async <T>(url: string): Promise<T> => {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return r.json() as Promise<T>;
};

type Urut = 'no' | 'uraian' | 'volume' | 'harga_satuan' | 'jumlah';
type Mode = 'bulan' | 'minggu';
interface Kurva { minggu: Minggu[]; sumber: string }
interface Jadwal { durasi_minggu: number; mulai: string; selesai: string }

/** Mengisi tab, lalu mengembalikan fungsi untuk menyambungkan penampil 3D. */
export async function mountBiaya(root: HTMLElement): Promise<((v: Viewer) => void) | undefined> {
  root.innerHTML = `<p class="muted">${tb('loading')}</p>`;
  let rab: Rab, boq: Boq, kurva: Kurva, jadwal: Jadwal, data: Data;
  try {
    [rab, boq, kurva, jadwal, data] = await Promise.all([
      get<Rab>(rabUrl), get<Boq>(boqUrl), get<Kurva>(kurvaUrl), get<Jadwal>(jadwalUrl), loadData(),
    ]);
  } catch (err) {
    console.error(err);
    root.innerHTML = `<p class="stage-error">${tb('error')}</p>`;
    return;
  }

  const lang = getLang();
  const rp = (n: number) => rupiah(n, lang);
  const num = (n: number, d = 2) => angka(n, lang, d);
  const persen = (n: number, d = 1) => `${angka(n * 100, lang, d)} %`;
  const tgl = (iso: string, o: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }) =>
    new Date(`${iso}T00:00:00`).toLocaleDateString(lang === 'id' ? 'id-ID' : 'en-GB', o);
  const { rekap, divisi } = rab;
  const nItem = divisi.reduce((n, d) => n + d.item.length, 0);

  const kpi = (label: string, nilai: string, ket = '', kelas = '') =>
    `<div class="kpi ${kelas}"><dt>${esc(label)}</dt><dd>${esc(nilai)}</dd>${ket && `<dd class="ket">${esc(ket)}</dd>`}</div>`;

  const komposisi = [...divisi].sort((a, b) => b.jumlah - a.jumlah);

  const boqBaris = (kunci: string, nama: string, sel: string[]) => `
    <tr data-boq="${esc(kunci)}"><th scope="row"><button type="button" aria-pressed="false">${esc(nama)}</button></th>${sel.map((s) => `<td>${esc(s)}</td>`).join('')}</tr>`;
  const boqTabel = (judul: string, kepala: string[], baris: string) => `
    <h3>${esc(judul)}</h3>
    <div class="scroll"><table class="tabel boq">
      <thead><tr>${kepala.map((k) => `<th scope="col">${esc(k)}</th>`).join('')}</tr></thead>
      <tbody>${baris}</tbody>
    </table></div>`;

  const paguCard = () => {
    const p = uraiPagu(rekap);
    if (!p) return '';
    const juta = (n: number) => num(n / 1e6, 2), bagian = (n: number) => `${((n / p.total) * 100).toFixed(2)}%`;
    return `<section class="card pagu">
      <h2>${tb('paguJudul')}</h2>
      <p>${tb('paguLead', { r: rupiahPendek(p.total, lang), p: rupiahPendek(p.pagu, lang), s: rupiahPendek(p.selisih, lang) })}</p>
      <div class="pagu-bar" role="img" aria-label="${tb('paguAria', { p: rupiahPendek(p.pagu, lang), l: rupiahPendek(p.karenaLuas, lang), h: rupiahPendek(p.karenaHarga, lang) })}">
        <span data-b="pagu" style="width:${bagian(p.pagu)}"></span><span data-b="luas" style="width:${bagian(p.karenaLuas)}"></span><span data-b="harga" style="width:${bagian(p.karenaHarga)}"></span>
      </div>
      <dl class="pagu-rinci">
        <div data-b="pagu"><dt>${tb('paguPagu')}</dt><dd>${rupiahPendek(p.pagu, lang)}</dd><dd class="ket">${tb('paguPaguKet', { l: num(rekap.pagu_luas_m2!, 0), h: juta(rekap.pagu_per_m2!) })}</dd></div>
        <div data-b="luas"><dt>${tb('paguLuas')}</dt><dd>+${rupiahPendek(p.karenaLuas, lang)}</dd><dd class="ket">${tb('paguLuasKet', { a: num(rekap.luas_kotor_m2!, 0), b: num(rekap.pagu_luas_m2!, 0) })}</dd></div>
        <div data-b="harga"><dt>${tb('paguHarga')}</dt><dd>+${rupiahPendek(p.karenaHarga, lang)}</dd><dd class="ket">${tb('paguHargaKet', { a: juta(rekap.total / rekap.luas_kotor_m2!), b: juta(rekap.pagu_per_m2!) })}</dd></div>
      </dl>
      <p class="muted">${tb('paguSolusi', { v: rupiahPendek(rekap.setelah_ve ?? 0, lang) })}</p>
    </section>`;
  };

  root.innerHTML = `
    <dl class="kpis">
      ${kpi(tb('kpiTotal'), rp(rekap.total), '', 'utama')}
      ${kpi(tb('kpiJumlah'), rp(rekap.jumlah), `${tb('kpiPpn', { p: num((rekap.ppn / rekap.jumlah) * 100, 0) })}: ${rp(rekap.ppn)}`)}
      ${kpi(tb('kpiDivisi'), String(divisi.length), tb('kpiItem', { n: nItem }))}
      ${kpi(tb('kpiDurasi'), tb('minggu', { n: jadwal.durasi_minggu }), `${tgl(jadwal.mulai)} – ${tgl(jadwal.selesai)}`)}
      ${rekap.per_m2 && rekap.luas_kotor_m2 ? kpi(tb('kpiPerM2'), rp(rekap.per_m2), tb('kpiLuas', { n: num(rekap.luas_kotor_m2, 0) })) : ''}
    </dl>
    <p class="muted kecil">${esc(rab.catatan)}</p>
    ${paguCard()}

    <section class="card">
      <h2>${tb('komposisi')}</h2>
      <p class="muted kecil">${tb('komposisiNote')}</p>
      <ul class="komposisi">${komposisi.map((d) => `
        <li title="${esc(`${d.uraian}: ${rp(d.jumlah)}`)}">
          <span>${esc(d.kode)}. ${esc(d.uraian)}</span>
          <span class="angka"><strong>${esc(rupiahPendek(d.jumlah, lang))}</strong> · ${persen(d.jumlah / rekap.jumlah)}</span>
          <span class="bar" style="width:${(d.jumlah / komposisi[0].jumlah) * 100}%"></span>
        </li>`).join('')}</ul>
    </section>

    <section class="card">
      <h2>${tb('kurva')}</h2>
      <p class="muted kecil">${tb('kurvaNote')}</p>
      <div data-kurva></div>
      <p><span class="badge">${tb('realisasi')}</span></p>
      <div class="kepala">
        <h3>${tb('cashflow')}</h3>
        <div class="pilih" role="group" aria-label="${tb('periode')}">
          <button type="button" data-mode="bulan" aria-pressed="true">${tb('perBulan')}</button>
          <button type="button" data-mode="minggu" aria-pressed="false">${tb('perMinggu')}</button>
        </div>
      </div>
      <p class="muted kecil" data-asumsi>${tb('bulanAsumsi')}</p>
      <div data-cash></div>
      <details><summary>${tb('tabel')}</summary><div class="scroll tinggi" data-cash-tabel></div></details>
      <p class="muted kecil">${tb('sumber')}: ${esc(kurva.sumber)}</p>
    </section>

    <section class="card">
      <h2>${tb('rab')}</h2>
      <div class="alat">
        <input type="search" data-cari placeholder="${tb('cari')}" aria-label="${tb('cari')}" />
        <label>${tb('urut')}
          <select data-urut>
            <option value="no">${tb('kode')}</option>
            <option value="uraian">${tb('uraian')}</option>
            <option value="volume">${tb('volume')}</option>
            <option value="harga_satuan">${tb('harga')}</option>
            <option value="jumlah">${tb('jumlah')}</option>
          </select>
        </label>
        <button type="button" data-semua="buka">${tb('buka')}</button>
        <button type="button" data-semua="tutup">${tb('tutup')}</button>
        <button type="button" class="btn" data-csv>${tb('csv')}</button>
      </div>
      <div class="scroll"><table class="tabel rab">
        <thead><tr><th scope="col">${tb('uraian')}</th><th scope="col" class="lebar">${tb('volume')}</th><th scope="col" class="lebar">${tb('harga')}</th><th scope="col">${tb('jumlah')}</th></tr></thead>
        <tbody data-rab></tbody>
        <tfoot>
          ${([['totalJumlah', rekap.jumlah], ['totalPpn', rekap.ppn], ['totalAkhir', rekap.total]] as const)
            .map(([k, v]) => `<tr><th scope="row">${tb(k)}</th><td class="lebar"></td><td class="lebar"></td><td data-${k}>${rp(v)}</td></tr>`).join('')}
        </tfoot>
      </table></div>
      <p class="muted kecil" data-hasil aria-live="polite"></p>
    </section>

    <section class="card">
      <h2>${tb('boq')}</h2>
      <p class="muted kecil">${tb('boqHint')}</p>
      <div class="takeoff">
        <div class="takeoff-model">
          <div class="stage" data-viewer="interactive"><span class="stage-note">${t('viewer.note')}</span></div>
          <p class="status"><span data-status aria-live="polite"></span> <button type="button" data-lepas hidden>${tb('semua')}</button></p>
        </div>
        <div class="takeoff-tabel">
          ${boqTabel(tb('struktur'), [tb('uraian'), tb('unsur'), `${tb('beton')} (m³)`, `${tb('bekisting')} (m²)`, `${tb('besi')} (kg)`],
            boq.struktur.map((b) => boqBaris(`s:${b.kelompok}`, b.kelompok, [num(b.jumlah_unsur), num(b.beton_bersih_m3), num(b.bekisting_vertikal_m2 + b.bekisting_horizontal_m2, 1), num(b.besi_kg, 0)])).join(''))}
          ${boqTabel(tb('arsitektur'), [tb('uraian'), tb('unsur'), tb('volume')],
            boq.arsitektur.map((b) => boqBaris(`a:${b.kode}`, b.uraian, [b.jumlah_unsur ? num(b.jumlah_unsur) : tb('turunan'), `${num(b.volume)} ${b.satuan}`])).join(''))}
        </div>
      </div>
    </section>`;

  // ---- kurva S dan cashflow ----
  let mode: Mode = 'bulan';
  const mingguan = cashflow(kurva.minggu, rekap.jumlah, 'minggu');
  const namaPeriode = (p: Periode, m: Mode) =>
    m === 'bulan' ? tgl(p.mulai, { month: 'short', year: 'numeric' }) : `${tb('mingguKe', { n: p.minggu })} (${tgl(p.mulai)})`;
  const titik = (p: Periode, m: Mode, nilai: number) => ({
    nilai,
    sumbu: tgl(p.mulai, { month: 'short', year: '2-digit' }),
    tip: [
      [tb('periode'), namaPeriode(p, m)], [tb('nilai'), rp(p.nilai)], [tb('bobot'), persen(p.bobot, 2)],
      [tb('kumulatif'), `${persen(p.kumulatif)} · ${rupiahPendek(p.kumulatif * rekap.jumlah, lang)}`],
    ] as [string, string][],
  });

  grafik(root.querySelector('[data-kurva]')!, () => ({
    titik: mingguan.map((p) => titik(p, 'minggu', p.kumulatif)),
    opsi: { jenis: 'garis', maks: 1, format: (v) => persen(v, 0), label: tb('grafikKurva') },
  }));
  const tabelCash = () => {
    root.querySelector('[data-cash-tabel]')!.innerHTML = `<table class="tabel">
      <thead><tr><th scope="col">${tb('periode')}</th><th scope="col">${tb('nilai')}</th><th scope="col">${tb('kumulatif')}</th></tr></thead>
      <tbody>${cashflow(kurva.minggu, rekap.jumlah, mode)
        .map((p) => `<tr><th scope="row">${esc(namaPeriode(p, mode))}</th><td>${rp(p.nilai)}</td><td>${persen(p.kumulatif)}</td></tr>`).join('')}</tbody></table>`;
  };
  const gambarCash = grafik(root.querySelector('[data-cash]')!, () => {
    const periode = cashflow(kurva.minggu, rekap.jumlah, mode);
    return {
      titik: periode.map((p) => titik(p, mode, p.nilai)),
      opsi: { jenis: 'batang', maks: Math.max(...periode.map((p) => p.nilai)), format: (v) => rupiahPendek(v, lang), label: tb('grafikCash') },
    };
  });
  tabelCash();

  // ---- RAB bertingkat ----
  const buka = new Set<string>();
  let cari = '';
  let urut: Urut = 'no';
  const tbody = root.querySelector<HTMLElement>('[data-rab]')!;
  const urutkan = (list: ItemRab[]) => {
    const u = urut;
    if (u === 'no') return list;
    return [...list].sort((a, b) => (u === 'uraian' ? a.uraian.localeCompare(b.uraian, 'id') : b[u] - a[u]));
  };
  const tabelRab = () => {
    const q = cari.trim().toLowerCase();
    let n = 0;
    let total = 0;
    const html = divisi.map((d) => {
      const cocok = q ? d.item.filter((i) => `${d.kode} ${d.uraian} ${i.kode} ${i.uraian} ${i.satuan}`.toLowerCase().includes(q)) : d.item;
      if (!cocok.length) return '';
      n += cocok.length;
      cocok.forEach((i) => (total += i.jumlah));
      const terbuka = !!q || buka.has(d.kode);
      return `
        <tr class="divisi"><th scope="row"><button type="button" data-divisi="${d.kode}" aria-expanded="${terbuka}">${d.kode}. ${esc(d.uraian)}</button></th>
          <td class="lebar"></td><td class="lebar">${persen(d.jumlah / rekap.jumlah)}</td><td>${rp(d.jumlah)}</td></tr>
        ${terbuka ? urutkan(cocok).map((i) => `
          <tr class="item"><th scope="row"><span class="kode">${esc(i.kode)}</span> ${esc(i.uraian)}
              <span class="rinci">${num(i.volume)} ${esc(i.satuan)} × ${rp(i.harga_satuan)}</span></th>
            <td class="lebar">${num(i.volume)} ${esc(i.satuan)}</td><td class="lebar">${rp(i.harga_satuan)}</td><td>${rp(i.jumlah)}</td></tr>`).join('') : ''}`;
    }).join('');
    tbody.innerHTML = html || `<tr><td colspan="4">${tb('kosong')}</td></tr>`;
    root.querySelector('[data-hasil]')!.textContent = q ? `${tb('hasil', { n })} ${rp(total)}` : `${tb('sumber')}: 08 RAB/8b RAB SMKK VE.xlsx`;
  };
  tabelRab();

  root.querySelector<HTMLInputElement>('[data-cari]')!.addEventListener('input', (e) => {
    cari = (e.target as HTMLInputElement).value;
    tabelRab();
  });
  root.querySelector<HTMLSelectElement>('[data-urut]')!.addEventListener('change', (e) => {
    urut = (e.target as HTMLSelectElement).value as Urut;
    if (urut !== 'no') divisi.forEach((d) => buka.add(d.kode)); // urutan item baru terlihat bila divisinya terbuka
    tabelRab();
  });

  const unduh = () => {
    const isi = csvRab(rab, lang,
      [tb('divisi'), `${tb('uraian')} ${tb('divisi').toLowerCase()}`, tb('kode'), tb('uraian'), tb('satuan'), tb('volume'), tb('harga'), tb('jumlah')],
      [tb('totalJumlah'), tb('totalPpn'), tb('totalAkhir')]);
    // BOM supaya Excel membaca UTF-8
    const url = URL.createObjectURL(new Blob(['﻿', isi], { type: 'text/csv;charset=utf-8' }));
    Object.assign(document.createElement('a'), { href: url, download: `rab-rs-tepian-batanghari-${lang}.csv` }).click();
    URL.revokeObjectURL(url);
  };

  // ---- BOQ <-> model ----
  const peta = elemenBoq(data.elemen.values(), boq);
  const nama = new Map<string, string>([
    ...boq.struktur.map((b): [string, string] => [`s:${b.kelompok}`, b.kelompok]),
    ...boq.arsitektur.map((b): [string, string] => [`a:${b.kode}`, b.uraian]),
  ]);
  const status = root.querySelector<HTMLElement>('[data-status]')!;
  const lepas = root.querySelector<HTMLButtonElement>('[data-lepas]')!;
  let viewer: Viewer | undefined;

  const tandai = (kunci: string[]) =>
    root.querySelectorAll<HTMLElement>('[data-boq]').forEach((tr) => {
      const on = kunci.includes(tr.dataset.boq!);
      tr.classList.toggle('on', on);
      tr.querySelector('button')!.setAttribute('aria-pressed', String(on));
    });
  const sorot = (kunci: string | null) => {
    viewer?.highlight(kunci ? peta.get(kunci)! : null);
    tandai(kunci ? [kunci] : []);
    lepas.hidden = !kunci;
    status.textContent = kunci ? tb('disorot', { n: num(peta.get(kunci)!.length), nama: nama.get(kunci)! }) : '';
  };

  const pilihElemen = (id: string | null) => {
    const e = id ? data.elemen.get(id) : undefined;
    if (!e) return sorot(null);
    const kunci = [...peta].filter(([, ids]) => ids.includes(e.id)).map(([k]) => k);
    if (!kunci.length) {
      sorot(null);
      status.textContent = tb('diluar', { nama: e.kelompok });
      return;
    }
    sorot(kunci[0]);
    tandai(kunci);
    status.textContent = `${tb('diklik', { nama: `${e.kelompok} (${e.lantai})` })}. ${status.textContent}`;
    // gulir hanya di dalam daftar, bukan halaman
    const tr = root.querySelector<HTMLElement>(`[data-boq="${CSS.escape(kunci[0])}"]`)!;
    const kotak = root.querySelector<HTMLElement>('.takeoff-tabel')!;
    if (kotak.scrollHeight > kotak.clientHeight) {
      kotak.scrollTop += tr.getBoundingClientRect().top - kotak.getBoundingClientRect().top - kotak.clientHeight / 3;
    }
  };

  root.addEventListener('click', (ev) => {
    const el = ev.target as HTMLElement;
    const tr = el.closest<HTMLElement>('tr[data-boq]');
    if (tr) {
      sorot(tr.classList.contains('on') ? null : tr.dataset.boq!);
      // HP: model di atas daftar, bawa ke layar
      if (tr.classList.contains('on') && matchMedia('(max-width: 59.99rem)').matches) {
        root.querySelector('.takeoff-model')!.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }
      return;
    }
    const b = el.closest<HTMLButtonElement>('button');
    if (!b) return;
    const d = b.dataset;
    if (d.divisi) {
      if (!buka.delete(d.divisi)) buka.add(d.divisi);
      tabelRab();
      tbody.querySelector<HTMLElement>(`[data-divisi="${d.divisi}"]`)?.focus();
    } else if (d.semua) {
      buka.clear();
      if (d.semua === 'buka') divisi.forEach((x) => buka.add(x.kode));
      tabelRab();
    } else if (d.csv !== undefined) {
      unduh();
    } else if (d.mode) {
      mode = d.mode as Mode;
      root.querySelectorAll('[data-mode]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      root.querySelector<HTMLElement>('[data-asumsi]')!.hidden = mode !== 'bulan';
      gambarCash();
      tabelCash();
    } else if (d.lepas !== undefined) {
      viewer?.clearSelection();
      sorot(null);
    }
  });

  return (v) => {
    viewer = v;
    v.onPick = pilihElemen;
  };
}
