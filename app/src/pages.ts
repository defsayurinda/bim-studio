import './styles/dimensi.css';
import { angka, rupiahPendek } from './biaya-data';
import { FAKTA } from './fakta';
import { getLang, t, type Key } from './i18n';
import { td, type KunciDimensi } from './i18n/dimensi';
import { jadwalTab } from './tab-jadwal';

export const TABS = ['model', 'jadwal', 'biaya', 'gambar', 'koordinasi', 'dimensi'] as const;
export type Tab = (typeof TABS)[number];

export const LEVELS = [-1, 1, 2, 3, 4, 5, 6, 7]; // -1 = basement, 7 = atap

export function levelName(level: number) {
  if (level === -1) return t('level.basement');
  if (level === 7) return t('level.roof');
  return t('level.floor').replace('{n}', String(level));
}

const stage = (interactive: boolean) => `
  <div class="stage" data-viewer="${interactive ? 'interactive' : 'static'}">
    <span class="stage-note">${t('viewer.note')}</span>
  </div>`;

const card = (title: string, text: Key, extra = '') =>
  `<article class="card"><h3>${title}</h3><p class="muted">${t(text)}</p>${extra}</article>`;

const linkCard = (title: string, text: KunciDimensi, href: string, label: string) =>
  `<article class="card"><h3>${title}</h3><p class="muted">${td(text)}</p><a href="${href}">${label}</a></article>`;


export const home = () => `
  <section class="hero">
    <div class="hero-text">
      <h1>${t('home.title')}</h1>
      <p class="muted">${t('home.lead')}</p>
      <div class="aksi"><a class="btn" href="#/proyek/model">${t('home.cta')}</a>
        <button type="button" class="btn tepi" data-mulai-tur>${td('tur')}</button></div>
    </div>
    ${stage(false)}
  </section>
  <dl class="angka-kunci">${([['fElemen', angka(FAKTA.elemen, getLang())], ['fLuas', angka(FAKTA.luas_m2, getLang())], ['fLembar', angka(FAKTA.lembar, getLang())],
    ['fTotal', rupiahPendek(FAKTA.total, getLang())], ['fMinggu', angka(FAKTA.minggu, getLang())]] as [KunciDimensi, string][])
    .map(([k, v]) => `<div><dt>${td(k)}</dt><dd>${v}</dd></div>`).join('')}</dl>
  <section class="block">
    <h2>${t('home.projects')}</h2>
    <article class="card project">
      <h3><a href="#/proyek/model">${t('home.rs.title')}</a></h3>
      <p>${t('home.rs.text')}</p>
      <ul class="facts">${(['home.rs.fact1', 'home.rs.fact2', 'home.rs.fact3'] as const).map((k) => `<li>${t(k)}</li>`).join('')}</ul>
    </article>
  </section>
  <section class="block">
    <h2>${t('home.tools')}</h2>
    <div class="cards">
      ${card('GeoFEM 3D', 'home.tool.geofem', `<a href="https://github.com/geosr-lab/geofem3d">${t('home.tool.geofem.link')}</a>`)}
      ${linkCard('GeoSR', 'geosr', 'https://geosr-lab.github.io/', td('bukaGeosr'))}
      ${card(t('home.tool.script.title'), 'home.tool.script')}
    </div>
  </section>
  <section class="block">
    <h2>${t('home.about')}</h2>
    <p class="muted">${td('profil')}</p>
    <div class="aksi">
      <a class="btn" href="https://geosr-lab.github.io/portofolio/cv/">${td('cv')}</a>
      <a class="btn tepi" href="https://geosr-lab.github.io/portofolio/">${td('porto')}</a>
      <a class="btn tepi" href="https://github.com/defsayurinda">${td('github')}</a>
    </div>
  </section>`;

const toggle = (attr: string, text: string, pressed?: boolean) =>
  `<button type="button" ${attr}${pressed === undefined ? '' : ` aria-pressed="${pressed}"`}>${text}</button>`;

const group = (title: Key, body: string) =>
  `<div class="group" role="group" aria-label="${t(title)}"><h2>${t(title)}</h2>${body}</div>`;

const modelTab = () => `
  <div class="model" data-model>
    <div class="tools">
      ${group('level.title', toggle('data-level="all"', t('level.all'), true) +
        [...LEVELS].reverse().map((n) => toggle(`data-level="${n}"`, levelName(n), false)).join(''))}
      ${group('filter.title', (['struktur', 'arsitektur', 'mep'] as const).map((g) => toggle(`data-group="${g}"`, t(`filter.${g}`), true)).join('') +
        toggle('data-site', t('filter.site'), true))}
      ${group('view.title', (['iso', 'top', 'front'] as const).map((v) => toggle(`data-view="${v}"`, t(`view.${v}`))).join('') +
        toggle('data-reset', t('view.reset')))}
      ${group('cut.title', toggle('data-cut="none"', t('cut.none'), true) +
        (['y', 'x', 'z'] as const).map((a) => toggle(`data-cut="${a}"`, t(`cut.${a}`), false)).join('') +
        `<input type="range" data-cut-pos min="0" max="100" value="60" disabled aria-label="${t('cut.pos')}" />`)}
      ${group('pin.group', toggle('data-pins', t('pin.show'), true) + '<div class="issues" data-issues></div>')}
    </div>
    <div class="view">
      ${stage(true)}
      <aside class="panel" data-panel aria-live="polite" aria-label="${t('panel.label')}" hidden></aside>
    </div>
    <p class="hint muted">${t('level.hint')}</p>
  </div>`;

export const project = (tab: Tab) => `
  <div class="project-head">
    <h1>${t('project.name')}</h1>
    <p class="muted">${t('project.sub')}</p>
  </div>
  <nav class="tabs" aria-label="${t('tab.label')}">
    ${TABS.map((x) => `<a href="#/proyek/${x}"${x === tab ? ' aria-current="page"' : ''}>${t(`tab.${x}`)}</a>`).join('')}
  </nav>
  ${tab === 'model' ? modelTab() : tab === 'jadwal' ? jadwalTab() : tab === 'biaya' ? '<div class="biaya" data-biaya></div>'
    : tab === 'gambar' ? '<div class="gambar" data-gambar-tab></div>' : tab === 'koordinasi' ? '<div class="koordinasi" data-koordinasi></div>' : '<div class="dimensi" data-dimensi></div>'}`;

const fakta = () => {
  const n = (x: number) => angka(x, getLang());
  return {
    elemen: n(FAKTA.elemen), lembar: n(FAKTA.lembar), tiang: n(FAKTA.tiang), minggu: n(FAKTA.minggu), kegiatan: n(FAKTA.kegiatan),
    awal: n(FAKTA.clashAwal), akhir: n(FAKTA.clashAkhir), total: rupiahPendek(FAKTA.total, getLang()),
  };
};
// langkah -> tab yang menampilkan hasilnya
const ALUR: (Tab | null)[] = [null, 'model', 'koordinasi', 'gambar', 'biaya', 'jadwal'];

export const work = () => `
  <div class="page-head">
    <h1>${t('nav.work')}</h1>
    <p class="muted">${td('kerjaLead')}</p>
  </div>
  <ol class="alur">${ALUR.map((tab, i) => {
    const k = (akhir: string) => `k${i + 1}${akhir}` as KunciDimensi;
    return `<li class="card"><h2>${td(k(''))}</h2><p>${td(k('t'), fakta())}</p><p class="muted">${td('alat')}: ${td(k('a'))}</p>
      ${tab ? `<a href="#/proyek/${tab}">${td('lihat')}: ${t(`tab.${tab}`)}</a>` : ''}</li>`;
  }).join('')}</ol>
  <section class="block">
    <h2>${td('prinsip')}</h2>
    <ul class="prinsip">${(['p1', 'p2', 'p3'] as const).map((k) => `<li>${td(k)}</li>`).join('')}</ul>
  </section>`;

const VIDEO = `${import.meta.env.BASE_URL}video/`;
export const video = () => `
  <div class="page-head"><h1>${t('video.title')}</h1><p class="muted">${t('video.lead')}</p></div>
  <video class="video" controls playsinline preload="none" width="1920" height="1080" poster="${VIDEO}konstruksi.webp" aria-label="${t('video.title')}">
    <source src="${VIDEO}konstruksi.mp4" type="video/mp4" />
  </video>
  <p class="muted">${t('video.note')}</p>
  <p class="aksi"><a class="btn" href="#/proyek/jadwal">${t('video.open')}</a> <a class="btn tepi" href="${VIDEO}konstruksi.mp4" download>${t('video.save')}</a></p>`;
