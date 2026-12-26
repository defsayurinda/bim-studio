// Tab Dimensi BIM: 1D-10D, tiap kartu memakai angka studi kasus dan menautkan ke tab terkait.
import { FAKTA } from './fakta';
import './styles/dimensi.css';
import boqUrl from '../../data/boq.json?url';
import rabUrl from '../../data/rab.json?url';
import jadwalUrl from '../../data/jadwal.json?url';
import { angka, rupiahPendek } from './biaya-data';
import { loadData } from './data';
import { hitungDimensi, type Dimensi, type SumberDimensi } from './dimensi-data';
import { getLang, t, type Key } from './i18n';
import { namaKelompok, td, type KunciDimensi } from './i18n/dimensi';

const get = async <T>(url: string): Promise<T> => {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return r.json() as Promise<T>;
};
type Status = 'berisi' | 'sebagian' | 'penjelasan';
const KARTU: [status: Status, tab: string | null][] = [
  ['berisi', 'gambar'], ['berisi', 'gambar'], ['berisi', 'model'], ['berisi', 'jadwal'], ['berisi', 'biaya'],
  ['sebagian', 'biaya'], ['sebagian', 'model'], ['sebagian', 'jadwal'], ['penjelasan', 'koordinasi'], ['sebagian', 'model'],
];

export async function mountDimensi(root: HTMLElement) {
  root.innerHTML = `<p class="muted">${td('loading')}</p>`;
  let d: Dimensi;
  try {
    const [data, boq, rab, jadwal] = await Promise.all([
      loadData(), get<SumberDimensi['boq']>(boqUrl), get<SumberDimensi['rab']>(rabUrl), get<SumberDimensi['jadwal']>(jadwalUrl),
    ]);
    d = hitungDimensi({ // MEP yang sudah dimuat di tab Model dihitung terpisah
      elemen: [...data.elemen.values()].filter((e) => !e.sistem), boq, rab, jadwal, lembar: data.lembar.size });
  } catch (err) {
    console.error(err);
    root.innerHTML = `<p class="stage-error">${td('error')}</p>`;
    return;
  }
  const lang = getLang();
  const n = (x: number, digit = 0) => angka(x, lang, digit);
  const isi = {
    lembar: n(d.lembar), elemen: n(d.elemen), mep: n(FAKTA.mep), kelompok: n(d.kelompok), kegiatan: n(d.kegiatan), minggu: n(d.minggu), kritis: n(d.kritis),
    itemRab: n(d.itemRab), total: rupiahPendek(d.total, lang), beton: n(d.beton_m3), besi: n(d.besi_t),
    smkk: rupiahPendek(d.smkk, lang), smkkPersen: n(d.smkkPersen, 2),
  };
  const tabel = (judul: KunciDimensi, baris: Dimensi['aset'], tipe: boolean) => `
    <table class="d-tabel"><caption>${td(judul)}</caption>
      <thead><tr><th scope="col">${td('kelompok')}</th><th scope="col">${td('jumlah')}</th>${tipe ? `<th scope="col">${td('tipe')}</th>` : ''}</tr></thead>
      <tbody>${baris.map((b) => `<tr><th scope="row">${namaKelompok(b.nama)}</th><td>${n(b.n)}</td>${tipe ? `<td>${n(b.tipe)}</td>` : ''}</tr>`).join('')}</tbody>
    </table>`;

  root.innerHTML = `
    <p>${td('lead')}</p>
    <ol class="d-list">${KARTU.map(([status, tab], i) => {
      const no = i + 1;
      return `<li class="card" data-status="${status}">
        <header><span class="d-no">${no}D</span><h2>${td(`n${no}` as KunciDimensi)}</h2><span class="d-status">${td(status)}</span></header>
        <p class="muted">${td(`d${no}` as KunciDimensi)}</p>
        <p>${td(`a${no}` as KunciDimensi, isi)}</p>
        ${no === 7 ? tabel('aset', d.aset, false) : no === 10 ? tabel('berulang', d.berulang, true) : ''}
        ${tab ? `<a href="#/proyek/${tab}">${td('bukaTab', { tab: t(`tab.${tab}` as Key) })}</a>` : ''}
      </li>`;
    }).join('')}</ol>
    <p class="muted">${td('catatan')}</p>`;
}
