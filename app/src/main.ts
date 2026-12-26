import '@fontsource-variable/archivo/wdth.css';
import '@fontsource/plus-jakarta-sans/400.css';
import '@fontsource/plus-jakarta-sans/600.css';
import '@fontsource/plus-jakarta-sans/700.css';
import './styles/tokens.css';
import './styles/app.css';
import './styles/bim.css';
import { getLang, setLang, t, type Lang } from './i18n';
import { home, project, work, video, TABS, type Tab } from './pages';
import type { Viewer } from './viewer';
import { mountJadwal } from './tab-jadwal';
import { mulaiTur, segarkanTur } from './tur';

const app = document.querySelector<HTMLDivElement>('#app')!;
let viewer: Viewer | undefined;
let renderId = 0;

function parseRoute() {
  const [page = '', sub = '', rinci = ''] = location.hash.replace(/^#\/?/, '').split('/');
  if (page === 'proyek') {
    const tab: Tab = (TABS as readonly string[]).includes(sub) ? (sub as Tab) : 'model';
    return { nav: 'proyek', html: () => project(tab), rinci: decodeURIComponent(rinci) };
  }
  if (page === 'cara-kerja') return { nav: page, html: work };
  if (page === 'video') return { nav: page, html: video };
  return { nav: '', html: home };
}

function shell(nav: string, body: string) {
  const link = (path: string, key: 'nav.home' | 'nav.project' | 'nav.work' | 'nav.video') =>
    `<a href="#/${path}"${path.split('/')[0] === nav ? ' aria-current="page"' : ''}>${t(key)}</a>`;
  const langBtn = (l: Lang) =>
    `<button type="button" data-lang="${l}" lang="${l}" aria-pressed="${getLang() === l}">${l.toUpperCase()}</button>`;
  return `
    <a class="skip" href="#isi">${t('skip')}</a>
    <header class="top"><div class="wrap">
      <a class="brand" href="#/"><img src="${import.meta.env.BASE_URL}favicon.svg" alt="" />BIM Studio</a>
      <nav class="nav" aria-label="${t('nav.label')}">
        ${link('', 'nav.home')}${link('proyek/model', 'nav.project')}${link('cara-kerja', 'nav.work')}${link('video', 'nav.video')}
      </nav>
      <div class="lang" role="group" aria-label="${t('lang.label')}">${langBtn('id')}${langBtn('en')}</div>
    </div></header>
    <main class="wrap" id="isi" tabindex="-1">${body}</main>
    <footer class="foot"><div class="wrap">
      <strong>${t('foot.disclaimer')}</strong>
      <span>${t('foot.license')}. <a href="https://github.com/defsayurinda/bim-studio">${t('foot.source')}</a></span>
    </div></footer>`;
}

async function render() {
  const id = ++renderId;
  const route = parseRoute();
  viewer?.dispose();
  viewer = undefined;
  document.documentElement.lang = getLang();
  app.innerHTML = shell(route.nav, route.html());

  // tab Biaya dan Koordinasi mengisi dirinya sendiri dulu (tabel tetap tampil bila WebGL gagal)
  let pasang: ((v: Viewer) => void) | undefined;
  const biaya = app.querySelector<HTMLElement>('[data-biaya]');
  if (biaya) {
    const { mountBiaya } = await import('./tab-biaya');
    if (id !== renderId) return;
    pasang = await mountBiaya(biaya);
    if (id !== renderId) return;
  }

  const gambar = app.querySelector<HTMLElement>('[data-gambar-tab]');
  if (gambar) {
    const { mountGambar } = await import('./tab-gambar');
    if (id === renderId) await mountGambar(gambar, route.rinci ?? '');
    return;
  }
  const dimensi = app.querySelector<HTMLElement>('[data-dimensi]');
  if (dimensi) {
    const { mountDimensi } = await import('./tab-dimensi');
    if (id === renderId) await mountDimensi(dimensi);
    return;
  }
  const koordinasi = app.querySelector<HTMLElement>('[data-koordinasi]');
  if (koordinasi) {
    const { mountKoordinasi } = await import('./tab-koordinasi');
    if (id !== renderId) return;
    pasang = await mountKoordinasi(koordinasi);
    if (id !== renderId) return;
  }

  const host = app.querySelector<HTMLElement>('[data-viewer]');
  if (!host) return;
  try {
    const { createViewer } = await import('./viewer'); // Three.js dimuat hanya bila perlu
    if (id !== renderId) return;
    viewer = createViewer(host, host.dataset.viewer === 'interactive', t('viewer.label'));
    pasang?.(viewer);
    const model = app.querySelector<HTMLElement>('[data-model]');
    if (model) {
      const { mountModel } = await import('./model-ui');
      if (id === renderId) mountModel(model, viewer, route.rinci);
    }
    const jadwal = app.querySelector<HTMLElement>('[data-jadwal]');
    if (jadwal) mountJadwal(jadwal, viewer);
  } catch (err) {
    console.error(err);
    host.innerHTML = `<p class="stage-error">${t('viewer.error')}</p>`;
  }
}

app.addEventListener('click', (e) => {
  const target = e.target as HTMLElement;
  if (target.closest('.skip')) {
    e.preventDefault(); // hash dipakai router
    app.querySelector<HTMLElement>('#isi')!.focus();
    return;
  }
  if (target.closest('[data-mulai-tur]')) return mulaiTur();
  const lang = target.closest<HTMLElement>('[data-lang]')?.dataset.lang as Lang | undefined;
  if (lang) {
    setLang(lang);
    void render();
    segarkanTur();
    app.querySelector<HTMLElement>(`[data-lang="${lang}"]`)?.focus();
    return;
  }
});

window.addEventListener('hashchange', () => {
  void render();
  window.scrollTo(0, 0);
});

void render();
