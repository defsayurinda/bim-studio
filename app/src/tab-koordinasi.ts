// Tab Koordinasi: isu dan clash tertaut kamera model, cek aturan, validasi IFC, register dokumen.
import './styles/biaya.css'; // .kpis dan .kpi
import './styles/gambar.css';
import clashUrl from '../../data/clash.json?url';
import gambarUrl from '../../data/gambar.json?url';
import { bcf, guidDari, unduh, zip, type IsuBcf } from './bim-data';
import { loadData, loadMep, type Data, type Mep, type PasanganMep } from './data';
import { getLang, t } from './i18n';
import { tb } from './i18n/bim';
import { tg, type KunciGambar } from './i18n/gambar';
import { keGltf, ringkas, saringContoh, type Clash, type Contoh, type Titik } from './koordinasi-data';
import { isuCard } from './panel';
import type { Pin, Viewer } from './viewer';

const esc = (s: unknown) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const get = async <T>(url: string): Promise<T> => {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return r.json() as Promise<T>;
};
interface Dokumen { sumber: string; disiplin: string; halaman: number }
const HALAMAN = 25;
const gerak = (): ScrollBehavior => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth');

export async function mountKoordinasi(root: HTMLElement): Promise<((v: Viewer) => void) | undefined> {
  root.innerHTML = `<p class="muted">${tg('loading')}</p>`;
  let clash: Clash, data: Data, dokumen: Record<string, Dokumen>, mep: Mep;
  try {
    [clash, data, { dokumen }, mep] = await Promise.all([get<Clash>(clashUrl), loadData(), get<{ dokumen: Record<string, Dokumen> }>(gambarUrl), loadMep()]);
  } catch (err) {
    console.error(err);
    root.innerHTML = `<p class="stage-error">${tg('error')}</p>`;
    return;
  }
  const num = (n: number, d = 2) => n.toLocaleString(getLang() === 'id' ? 'id-ID' : 'en-GB', { maximumFractionDigits: d });
  const r = ringkas(clash);
  const status = (s: string) => `<span class="k-status" data-status="${esc(s)}">${esc(s === 'diperbaiki' || s === 'diterima' ? tg(s) : s)}</span>`;
  const kpi = (label: string, nilai: string, ket = '') =>
    `<div class="kpi"><dt>${esc(label)}</dt><dd>${esc(nilai)}</dd>${ket && `<dd class="ket">${esc(ket)}</dd>`}</div>`;
  const tabel = (kepala: KunciGambar[], baris: string, kelas = '') => `
    <div class="scroll"><table class="tabel k-tabel ${kelas}"><thead><tr>${kepala.map((k) => `<th scope="col">${tg(k)}</th>`).join('')}</tr></thead><tbody>${baris}</tbody></table></div>`;

  root.innerHTML = `
    <dl class="kpis">
      ${kpi(tg('kpiKelompok'), String(r.kelompok))}
      ${kpi(tg('kpiKritis'), String(r.kritisTerbuka))}
      ${kpi(tg('kpiPasangan'), `${num(r.awal)} → ${num(r.akhir)}`, tg('kpiPasanganNote'))}
      ${kpi(tg('kpiIfc'), `${r.ifcLolos}/${r.ifcTotal}`, tg('kpiIfcNote', { n: r.ifcTotal - r.ifcLolos }))}
    </dl>
    <p class="muted kecil">${tg('status')}: ${esc(clash.status)}. ${tg('sumber')}: ${esc(clash.sumber)}</p>
    <div class="k-atas">
      <section class="card k-isu">
        <h2>${tg('isu')}</h2>
        <div class="g-seg" role="group" aria-label="${tg('saring')}">
          ${(['semua', 'kritis', 'diperbaiki', 'diterima'] as const).map((s) => `<button type="button" data-saring="${s}" aria-pressed="${s === 'semua'}">${tg(s)}</button>`).join('')}
        </div>
        <p class="muted kecil">${tg('isuHint')}</p>
        <ul class="k-list">${clash.kelompok.map((k, i) => `
          <li data-status="${esc(k.status)}" data-kritis="${k.kritis}"><button type="button" data-pin="${i}" aria-pressed="false">
            <span class="k-no">${i + 1}</span><span><strong>${esc(k.kode)}</strong> ${esc(k.uraian)}</span>${status(k.status)}</button></li>`).join('')}</ul>
      </section>
      <div class="view k-view">
        <div class="stage" data-viewer="interactive"><span class="stage-note">${t('viewer.note')}</span></div>
        <aside class="panel" data-panel aria-live="polite" aria-label="${t('panel.label')}" hidden></aside>
      </div>
    </div>
    <section class="card">
      <h2>${tg('contoh')}</h2>
      <p class="muted kecil">${tg('contohNote')}</p>
      <div class="k-saring">
        <select data-kode aria-label="${tg('kpiKelompok')}"><option value="">${tg('semuaKelompok')}</option>${
          [...new Set(clash.contoh.map((c) => c.kode))].sort().map((k) => `<option>${esc(k)}</option>`).join('')}</select>
        <input type="search" data-cari placeholder="${tg('cariUnsur')}" aria-label="${tg('cariUnsur')}" />
        <span class="muted kecil" data-hasil aria-live="polite"></span>
      </div>
      ${tabel(['kode', 'unsurA', 'unsurB', 'penetrasi', 'luas', 'letak'], '', 'k-contoh')}
      <button type="button" class="k-lagi" data-lagi></button>
    </section>
    <section class="card" data-clash-mep>
      <h2>${tb('cJudul')}</h2>
      <p class="muted kecil">${tb('cNote', { n: mep.ringkas.clash_mep_mep, total: num(mep.jumlah) })} ${tb('cPilih')}</p>
      <div class="k-saring"><select data-kel-mep aria-label="${tb('cSemua')}"><option value="">${tb('cSemua')}</option>${mep.clash.map((k) => `<option value="${esc(k.kode)}">${esc(k.kode)} · ${k.sistem.join(' × ')} (${k.pasangan.length})</option>`).join('')}<option value="STR">${tb('cStr')} (${mep.clash_str.length})</option></select></div>
      <div class="scroll"><table class="tabel k-tabel k-mep"><thead><tr><th scope="col">${tg('kode')}</th><th scope="col">${tb('cPasangan')}</th><th scope="col">${tb('cUraian')}</th><th scope="col">${tb('cTumpang')}</th><th scope="col">${tg('letak')}</th></tr></thead><tbody></tbody></table></div>
      <button type="button" class="k-lagi" data-lagi-mep></button>
      <p class="muted kecil">${tb('cTembus', { d: num(mep.ringkas.tembus_dinding), p: num(mep.ringkas.tembus_pelat_luar_shaft) })}</p>
      <p><button type="button" class="k-lagi" data-bcf>${tb('bcf')}</button> <span class="muted kecil">${tb('bcfNote')}</span></p>
    </section>
    <section class="card">
      <h2>${tg('aturan')}</h2>
      ${tabel(['kode', 'cek', 'nilai', 'batas', 'hasilCek', 'keterangan'], clash.cek_aturan.map((a) => `
        <tr><th scope="row">${esc(a.kode)}</th><td>${esc(a.cek)}${a.kritis ? ` <span class="badge">${tg('kritis')}</span>` : ''}</td>
        <td class="angka">${a.nilai == null ? '—' : num(a.nilai)}</td><td>${esc(a.batas)}</td><td>${status(a.status)}</td><td>${esc(a.keterangan)}</td></tr>`).join(''))}
    </section>
    <section class="card">
      <h2>${tg('ifc')}</h2>
      ${tabel(['kode', 'butir', 'hasilCek', 'keterangan'], clash.validasi_ifc.map((v) => `
        <tr><th scope="row">${esc(v.kode)}</th><td>${esc(v.butir)}</td><td>${status(v.hasil)}</td><td>${esc(v.keterangan)}</td></tr>`).join(''))}
    </section>
    <section class="card">
      <h2>${tg('register')}</h2>
      ${tabel(['kode', 'dokumen', 'disiplin', 'lembar'], Object.entries(dokumen).map(([k, d]) => {
        const awal = [...data.lembar.values()].find((l) => l.disiplin === d.disiplin);
        return `<tr><th scope="row">${esc(k)}</th><td><a href="#/proyek/gambar/${esc(awal?.no ?? '')}">${esc(d.sumber.split('/').pop())}</a></td>
          <td>${tg(d.disiplin as KunciGambar)}</td><td class="angka">${d.halaman}</td></tr>`;
      }).join(''))}
      <p><span class="badge">${tg('rfi')}</span></p>
    </section>`;

  const el = <T extends HTMLElement>(s: string) => root.querySelector<T>(s)!;
  const panel = el('[data-panel]');
  const tbody = el('.k-contoh tbody');
  let viewer: Viewer | undefined;
  let batas = HALAMAN;
  let terpilih: Contoh | undefined;

  const pin = (label: string, title: string, titik: Titik): Pin => ({ label, title, point: keGltf(titik, data.offset), level: 0 });
  const pinIsu = clash.kelompok.map((k, i) => (k.titik_contoh[0] ? pin(String(i + 1), `${k.kode}: ${k.uraian}`, k.titik_contoh[0]) : null));
  const tandai = (atribut: string, pilih: Element | null) =>
    root.querySelectorAll(atribut).forEach((b) => b.setAttribute('aria-pressed', String(b === pilih)));

  const isiContoh = () => {
    const l = saringContoh(clash.contoh, el<HTMLSelectElement>('[data-kode]').value, el<HTMLInputElement>('[data-cari]').value);
    el('[data-hasil]').textContent = tg('hasil', { n: l.length, total: clash.contoh.length });
    tbody.innerHTML = l.slice(0, batas).map((c) => `
      <tr><th scope="row"><button type="button" data-contoh="${clash.contoh.indexOf(c)}" aria-pressed="${c === terpilih}">${esc(c.kode)}</button></th>
      <td>${esc(c.unsur_a)}</td><td>${esc(c.unsur_b)}</td><td class="angka">${num(c.penetrasi_m * 1000, 0)}</td><td class="angka">${num(c.luas_m2, 3)}</td>
      <td class="angka">${c.titik.map((n) => num(n)).join('; ')}</td></tr>`).join('');
    const sisa = l.length - batas;
    const lagi = el('[data-lagi]');
    lagi.hidden = sisa <= 0;
    lagi.textContent = tg('lagi', { n: Math.min(HALAMAN, sisa) });
  };

  // --- clash model MEP 7.9 ---
  const semuaMep: { kode: string; uraian: string; p: PasanganMep }[] = [
    ...mep.clash.flatMap((k) => k.pasangan.map((p) => ({ kode: k.kode, uraian: k.uraian, p }))), ...mep.clash_str.map((p) => ({ kode: 'STR', uraian: tb('cStr'), p }))];
  let batasMep = 12;
  const isiMep = () => {
    const kode = el<HTMLSelectElement>('[data-kel-mep]').value, l = semuaMep.filter((x) => !kode || x.kode === kode);
    el('.k-mep tbody').innerHTML = l.slice(0, batasMep).map((x) => `<tr><th scope="row"><button type="button" data-contoh data-mep-ke="${semuaMep.indexOf(x)}" aria-pressed="false">${esc(x.kode)}</button></th>
      <td>${esc(x.p[2])} × ${esc(x.p[3])}</td><td>${esc(x.uraian)}</td><td class="angka">${num(x.p[4], 0)}</td><td class="angka">${esc(x.p[6])}: ${x.p[5].map((n) => num(n, 1)).join('; ')}</td></tr>`).join('');
    const sisa = l.length - batasMep, lagi = el('[data-lagi-mep]');
    lagi.hidden = sisa <= 0;
    lagi.textContent = tg('lagi', { n: Math.min(HALAMAN, sisa) });
  };
  const bukaMep = async (i: number, b: Element) => {
    if (!viewer) return;
    const { kode, p } = semuaMep[i];
    tutup();
    tandai('[data-contoh]', b);
    el('.k-view').scrollIntoView({ block: 'center', behavior: gerak() });
    const catatan = root.querySelector('.stage-note');
    if (catatan) catatan.textContent = tb('mepProses');
    try { await viewer.muatMep(); } catch { if (catatan) catatan.textContent = tb('mepGagal'); return; }
    if (catatan) catatan.textContent = `${kode}: ${p[2]} × ${p[3]}, ${num(p[4], 0)} mm`;
    viewer.tembus(true);
    const titik = pin('•', `${kode}: ${p[2]} × ${p[3]}`, p[5]);
    viewer.setPins([...pinIsu.map(() => null), titik]);
    viewer.pilih(p[0]);
    viewer.focus(titik.point, 16);
  };
  const unduhBcf = () => {
    const isu: IsuBcf[] = [
      ...clash.kelompok.map((k) => ({ guid: guidDari(k.kode), judul: `${k.kode} ${k.uraian}`, uraian: k.tindakan, status: k.status === 'diperbaiki' || k.status === 'diterima' ? 'Closed' : 'Open', prioritas: k.kritis ? 'Critical' : 'Normal', petugas: k.pemilik, titik: k.titik_contoh[0], komponen: [] })),
      ...semuaMep.map((x) => ({ guid: guidDari(`${x.p[0]}|${x.p[1]}`), judul: `${x.kode} ${x.p[2]} x ${x.p[3]}`, uraian: `${x.uraian}, ${x.p[4]} mm, ${x.p[6]}`, status: 'Open', prioritas: 'Normal', petugas: 'MEP', titik: x.p[5], komponen: [x.p[0], x.p[1]] }))];
    unduh('bim-studio-isu.bcfzip', zip(bcf(isu, `${new Date().toISOString().slice(0, 19)}Z`)), 'application/zip');
  };

  const tutup = () => {
    panel.hidden = true;
    panel.replaceChildren();
    tandai('[data-pin][aria-pressed]', null);
  };
  const bukaIsu = (i: number) => {
    panel.innerHTML = isuCard(data.isu[i], i + 1);
    panel.hidden = false;
    panel.scrollTop = 0;
    tandai('[data-pin][aria-pressed]', root.querySelector(`.k-list [data-pin="${i}"]`));
    const p = pinIsu[i];
    viewer?.setPins(pinIsu);
    // kartu melayang di kanan (layar lebar): geser titik ke tengah bagian yang masih terlihat
    const melayang = getComputedStyle(panel).position === 'absolute';
    if (p) viewer?.focus(p.point, 3, melayang ? panel.offsetWidth / 2 : 0);
    if (!melayang) el('.k-view').scrollIntoView({ block: 'start', behavior: gerak() }); // HP: kartu menutup bagian bawah layar
  };

  let tunda = 0;
  el('[data-cari]').addEventListener('input', () => {
    clearTimeout(tunda);
    tunda = window.setTimeout(() => { batas = HALAMAN; isiContoh(); }, 120);
  });
  el('[data-kode]').addEventListener('change', () => { batas = HALAMAN; isiContoh(); });
  root.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !panel.hidden) tutup(); });
  root.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button');
    if (!b) return;
    const d = b.dataset;
    if (d.pin && Number(d.pin) < clash.kelompok.length) bukaIsu(Number(d.pin));
    else if (d.close !== undefined) tutup();
    else if (d.mepKe) void bukaMep(Number(d.mepKe), b);
    else if (d.lagiMep !== undefined) { batasMep += HALAMAN; isiMep(); }
    else if (d.bcf !== undefined) unduhBcf();
    else if (d.lagi !== undefined) { batas += HALAMAN; isiContoh(); }
    else if (d.contoh) {
      terpilih = clash.contoh[Number(d.contoh)];
      tutup();
      tandai('[data-contoh]', b);
      const p = pin('•', `${terpilih.kode}: ${terpilih.unsur_a} × ${terpilih.unsur_b}`, terpilih.titik);
      viewer?.setPins([...pinIsu.map(() => null), p]);
      viewer?.focus(p.point);
      el('.k-view').scrollIntoView({ block: 'center', behavior: gerak() });
    } else if (d.saring) {
      tandai('[data-saring]', b);
      root.querySelectorAll<HTMLElement>('.k-list li').forEach((li) => {
        li.hidden = !(d.saring === 'semua' || (d.saring === 'kritis' ? li.dataset.kritis === 'true' : li.dataset.status === d.saring));
      });
    }
  });
  el('[data-kel-mep]').addEventListener('change', () => { batasMep = 12; isiMep(); });
  isiContoh();
  isiMep();

  return (v) => {
    viewer = v;
    v.setPins(pinIsu);
  };
}
