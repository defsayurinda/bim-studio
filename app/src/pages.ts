import { t, type Key } from './i18n';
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

const soon = (key: Key) => `<div class="empty"><span class="badge">${t('soon')}</span><p>${t(key)}</p></div>`;

export const home = () => `
  <section class="hero">
    <div class="hero-text">
      <h1>${t('home.title')}</h1>
      <p class="muted">${t('home.lead')}</p>
      <a class="btn" href="#/proyek/model">${t('home.cta')}</a>
    </div>
    ${stage(false)}
  </section>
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
      ${card(t('home.tool.plugin.title'), 'home.tool.plugin')}
      ${card(t('home.tool.script.title'), 'home.tool.script')}
    </div>
  </section>
  <section class="block">
    <h2>${t('home.about')}</h2>
    <p class="muted">${t('home.about.text')}</p>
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
    : tab === 'gambar' ? '<div class="gambar" data-gambar-tab></div>' : tab === 'koordinasi' ? '<div class="koordinasi" data-koordinasi></div>' : soon(`soon.${tab}`)}`;

export const work = () => `
  <div class="page-head">
    <h1>${t('nav.work')}</h1>
    <p class="muted">${t('work.lead')}</p>
  </div>
  <div class="card">
    <ol class="steps">${([1, 2, 3, 4, 5] as const).map((n) => `<li>${t(`work.step${n}`)}</li>`).join('')}</ol>
    <p class="muted">${t('work.tools')}</p>
  </div>`;

export const video = () => `
  <div class="page-head"><h1>${t('nav.video')}</h1></div>
  ${soon('soon.video')}`;
