// Isi kartu samping: rincian elemen dan isu koordinasi. Data kosong tampil "—".
import { getLang, t, type Key } from './i18n';
import { adaTb, tb } from './i18n/bim';
import { lembarElemen, tugasElemen, type Data, type Elemen, type Isu, type ItemRab } from './data';
import { levelName } from './pages';

export const kecil = import.meta.glob<string>('../../data/gambar/kecil/*.webp', { eager: true, query: '?url', import: 'default' });
export const besar = import.meta.glob<string>('../../data/gambar/*.webp', { eager: true, query: '?url', import: 'default' });

const esc = (s: unknown) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const locale = () => (getLang() === 'id' ? 'id-ID' : 'en-GB');
const num = (n: number | null | undefined, unit = '') =>
  n == null ? '—' : `${n.toLocaleString(locale(), { maximumFractionDigits: 3 })}${unit && ` ${unit}`}`;
const rp = (n: number) => `Rp ${n.toLocaleString(locale(), { maximumFractionDigits: 0 })}`;
const date = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric' });

const rows = (list: [string, string][]) =>
  `<dl class="rows">${list.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`;
const section = (title: Key, body: string, badge = '') =>
  `<section><h3>${t(title)}${badge && ` <span class="badge">${badge}</span>`}</h3>${body || '<p class="muted">—</p>'}</section>`;
const head = (eyebrow: string, title: string, chips: string[]) => `
  <header class="panel-head">
    <p class="eyebrow">${esc(eyebrow)}</p>
    <h2 tabindex="-1">${esc(title)}</h2>
    <button type="button" class="close" data-close aria-label="${t('panel.close')}">×</button>
    <ul class="facts">${chips.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>
  </header>`;

const DIMENSI = ['length_m', 'width_m', 'height_m', 'perimeter_m', 'crossSectionArea_m2', 'netSideArea_m2', 'netArea_m2', 'grossArea_m2'] as const;

export function elemenCard(data: Data, e: Elemen) {
  const dimensi = DIMENSI.filter((k) => e.dimensi?.[k] != null)
    .map((k): [string, string] => [t(`dim.${k}`), num(e.dimensi![k], k.endsWith('_m2') ? 'm²' : 'm')]);
  const rab = (e.rab ?? []).map((kode) => [kode, data.rab.get(kode)] as const)
    .filter((x): x is readonly [string, ItemRab] => !!x[1])
    .map(([kode, i]) => `<li><p><strong>${esc(kode)}</strong> ${esc(i.uraian)}</p>${rows([
      [t('rab.price'), `${rp(i.harga_satuan)} / ${i.satuan}`],
      [t('rab.qty'), num(i.volume, i.satuan)],
      [t('rab.total'), rp(i.jumlah)],
    ])}</li>`).join('');
  const tugas = tugasElemen(data.tugas, e)
    .map((x) => `<li><p><strong>${esc(x.kode)}</strong> ${esc(x.nama)}</p><p class="muted">${date(x.mulai)} – ${date(x.selesai)}</p></li>`).join('');
  const lembar = lembarElemen(e).flatMap((no) => data.lembar.get(no) ?? [])
    .map((l) => `<li><a href="${besar[`../../data/${l.berkas}`]}" target="_blank" rel="noopener">
      <img src="${kecil[`../../data/${l.kecil}`]}" alt="" loading="lazy" /><span><strong>${esc(l.no)}</strong> ${esc(l.judul)}</span></a></li>`).join('');

  return `
    ${head(e.tipe, e.kelompok, [t(`cat.${e.kategori}` as Key), levelName(e.level)])}
    ${section('el.data', rows([
      ...(e.sistem ? [[tb('namaUnsur'), e.nama ?? '—'] as [string, string], ...Object.entries(e.data ?? {}).map(([k, v]): [string, string] => [adaTb(`d_${k}`) ? tb(`d_${k}` as 'd_DN_mm') : k, typeof v === 'number' ? num(v) : v])]
        : [[t('el.volume'), num(e.volume_m3, 'm³')], [t('el.grade'), e.mutu ?? '—']] as [string, string][]),
      ...(e.sistem ? [] : dimensi.length ? dimensi : [[t('el.dim'), '—'] as [string, string]]),
      [t('el.design'), e.sumber_desain ?? '—'],
    ]))}
    ${section('el.rab', rab && `<ul class="list">${rab}</ul><p class="note">${t('rab.note')}</p>`)}
    ${section('el.schedule', tugas && `<ul class="list">${tugas}</ul>`, tugas && t('asumsi'))}
    ${section('el.drawings', lembar && `<ul class="sheets">${lembar}</ul>`, lembar && t('asumsi'))}
    <p class="note">${esc(e.kelas)} · GlobalId ${esc(e.id)}. ${t('panel.source')}</p>`;
}

export function isuCard(isu: Isu, nomor: number) {
  return `
    ${head(`${t('pin.title')} ${nomor} · ${isu.kode}`, isu.uraian, [isu.status, t(isu.kritis ? 'pin.critical' : 'pin.noncritical')])}
    ${section('pin.data', rows([
      [t('pin.before'), num(isu.awal)],
      [t('pin.after'), num(isu.akhir)],
      [t('pin.owner'), isu.pemilik],
    ]))}
    ${section('pin.action', `<p>${esc(isu.tindakan)}</p>`)}
    <p class="note">${isu.titik_contoh.length ? '' : `${t('pin.nopoint')} `}${t('panel.source')}</p>`;
}
