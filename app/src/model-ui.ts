// Menghubungkan kontrol tab Model dengan penampil 3D dan kartu samping.
import { mountBim } from './bim-ui';
import { lembarElemen, loadData, type Data } from './data';
import { tg } from './i18n/gambar';
import { elemenCard, isuCard } from './panel';
import { t } from './i18n';
import type { Axis, Group, Pin, Viewer, ViewName } from './viewer';

/** lembar = nomor gambar dari tab Gambar; elemennya disorot. */
export function mountModel(root: HTMLElement, viewer: Viewer, lembar = '') {
  const panel = root.querySelector<HTMLElement>('[data-panel]')!;
  const range = root.querySelector<HTMLInputElement>('[data-cut-pos]')!;
  const press = (el: Element, on: boolean) => el.setAttribute('aria-pressed', String(on));
  let data: Data | undefined;
  let axis: Axis | null = null;

  const lepas = () => {
    viewer.highlight(null);
    root.parentElement?.querySelector('.sorot')?.remove();
  };
  const close = () => {
    panel.hidden = true;
    panel.replaceChildren();
  };
  const open = (html: string) => {
    panel.innerHTML = html;
    panel.hidden = false;
    panel.scrollTop = 0;
  };

  const bim = mountBim(root, viewer, (e) => { if (data) open(elemenCard(data, e)); });
  if (lembar.startsWith('v=') && bim.dariAlamat(lembar)) lembar = '';

  const ready = loadData().then((d) => {
    data = d;
    const [ox, oy, oz] = d.offset;
    viewer.setPins(d.isu.map((isu, i): Pin | null => {
      const p = isu.titik_contoh[0];
      if (!p) return null;
      const [x, y, z] = p;
      const level = d.elevasi.filter((l) => l.elevasi_m <= z + 0.05).pop()?.level ?? -1;
      // rumus koordinat model.json: gltf = (x - ox, z - oz, -(y - oy))
      return { label: String(i + 1), title: `${isu.kode}: ${isu.uraian}`, point: [x - ox, z - oz, -(y - oy)], level };
    }));
    const terkait = lembar ? [...d.elemen.values()].filter((e) => lembarElemen(e).includes(lembar)).map((e) => e.id) : [];
    if (terkait.length) {
      const pita = document.createElement('p');
      pita.className = 'sorot';
      pita.innerHTML = `<span>${tg('disorot', { no: lembar, n: terkait.length })} <span class="badge">${t('asumsi')}</span></span>
        <button type="button">${tg('lepas')}</button>`;
      pita.querySelector('button')!.addEventListener('click', lepas);
      root.before(pita);
      void viewer.ready.then(() => viewer.highlight(terkait));
    }
    // daftar semua kelompok, termasuk yang tidak punya titik di model
    root.querySelector<HTMLElement>('[data-issues]')!.replaceChildren(...d.isu.map((isu, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.pin = String(i);
      b.textContent = `${i + 1} · ${isu.kode}`;
      b.title = isu.uraian;
      return b;
    }));
  }).catch((err) => {
    console.error(err);
    open(`<p>${t('panel.error')}</p>`);
  });

  viewer.onPick = (id) => {
    if (!id) return close();
    void ready.then(() => {
      const e = data?.elemen.get(id);
      if (e) open(elemenCard(data!, e));
    });
  };

  const setAxis = (next: Axis | null) => {
    axis = next;
    range.disabled = !next;
    root.querySelectorAll<HTMLElement>('[data-cut]').forEach((b) => press(b, b.dataset.cut === (next ?? 'none')));
    viewer.setCut(next, Number(range.value) / 100);
  };
  range.addEventListener('input', () => viewer.setCut(axis, Number(range.value) / 100));

  root.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !panel.hidden) {
      viewer.clearSelection();
      close();
    }
  });

  root.addEventListener('click', (ev) => {
    const b = (ev.target as HTMLElement).closest<HTMLButtonElement>('button');
    if (!b) return;
    const d = b.dataset;
    const flip = () => {
      const on = b.getAttribute('aria-pressed') !== 'true';
      press(b, on);
      return on;
    };
    if (d.level) {
      viewer.showLevel(d.level === 'all' ? null : Number(d.level));
      bim.lantai(d.level === 'all' ? null : Number(d.level));
      root.querySelectorAll('[data-level]').forEach((x) => press(x, x === b));
    } else if (d.group) {
      const on = flip();
      viewer.showGroup(d.group as Group, on);
      bim.grup(d.group as Group, on);
    } else if (d.site !== undefined) {
      const on = flip();
      viewer.showSite(on);
      bim.situs(on);
    } else if (d.pins !== undefined) {
      viewer.showPins(flip());
    } else if (d.view) {
      viewer.view(d.view as ViewName);
    } else if (d.cut) {
      setAxis(d.cut === 'none' ? null : (d.cut as Axis));
    } else if (d.reset !== undefined) {
      lepas();
      range.value = '60';
      setAxis(null);
      viewer.reset();
      bim.reset();
      close();
      root.querySelectorAll<HTMLElement>('[data-level]').forEach((x) => press(x, x.dataset.level === 'all'));
      root.querySelectorAll('[data-group], [data-site], [data-pins]').forEach((x) => press(x, true));
    } else if (d.pin && data) {
      const i = Number(d.pin);
      viewer.clearSelection();
      open(isuCard(data.isu[i], i + 1));
      panel.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true });
    } else if (d.close !== undefined) {
      viewer.clearSelection();
      close();
    }
  });
}
