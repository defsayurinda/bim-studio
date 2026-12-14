// Grafik SVG satu seri (batang atau garis) dengan tooltip + garis bidik; digambar ulang sesuai lebar wadah.
export interface Titik { nilai: number; sumbu: string; tip: [string, string][] }
export interface OpsiGrafik {
  jenis: 'batang' | 'garis';
  maks: number;
  format: (n: number) => string; // label sumbu y
  label: string; // aria-label
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Batas atas sumbu yang bulat: kelipatan 1, 2, 2,5, atau 5 x 10^n. */
function skala(maks: number, langkah = 4) {
  const kasar = maks / langkah;
  const p = 10 ** Math.floor(Math.log10(kasar));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * p).find((s) => s >= kasar)!;
  const n = Math.ceil(maks / step - 1e-9);
  return { atas: step * n, ticks: Array.from({ length: n + 1 }, (_, i) => i * step) };
}

export function grafik(host: HTMLElement, data: () => { titik: Titik[]; opsi: OpsiGrafik }) {
  host.classList.add('chart');
  let lebarLama = 0;

  const gambar = () => {
    const w = host.clientWidth;
    if (!w) return;
    lebarLama = w;
    let aktif = -1;
    const { titik, opsi } = data();
    const h = 240;
    const [kiri, kanan, atas, bawah] = [76, 12, 12, 28];
    const { atas: maks, ticks } = skala(opsi.maks);
    const slot = (w - kiri - kanan) / titik.length;
    const x = (i: number) => kiri + slot * (i + 0.5);
    const y = (v: number) => atas + (h - atas - bawah) * (1 - v / maks);
    const lebar = Math.min(24, slot - Math.min(2, slot * 0.25));
    const r = Math.min(4, lebar / 2);
    const marks = opsi.jenis === 'batang'
      ? titik.map((t, i) => {
          const tinggi = y(0) - y(t.nilai);
          const rr = Math.min(r, tinggi);
          const x0 = x(i) - lebar / 2;
          return `<path class="c-bar" data-i="${i}" d="M${x0},${y(0)}v${-(tinggi - rr)}q0,${-rr} ${rr},${-rr}h${lebar - 2 * rr}q${rr},0 ${rr},${rr}v${tinggi - rr}z"/>`;
        }).join('')
      : `<polyline class="c-line" points="${titik.map((t, i) => `${x(i)},${y(t.nilai)}`).join(' ')}"/>`;
    // label sumbu x: berjarak >= 72 px supaya tidak bertumpuk
    const tiap = Math.max(1, Math.ceil(72 / slot));
    const sumbu = titik.map((t, i) => (i % tiap === 0 && x(i) < w - 24
      ? `<text class="c-tick" x="${x(i)}" y="${h - 8}" text-anchor="middle">${esc(t.sumbu)}</text>` : '')).join('');
    host.innerHTML = `
      <svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" tabindex="0" role="img" aria-label="${esc(opsi.label)}">
        ${ticks.map((v) => `<line class="${v ? 'c-grid' : 'c-base'}" x1="${kiri}" x2="${w - kanan}" y1="${y(v)}" y2="${y(v)}"/>
          <text class="c-tick" x="${kiri - 8}" y="${y(v) + 4}" text-anchor="end">${esc(opsi.format(v))}</text>`).join('')}
        ${marks}${sumbu}
        <line class="c-cross" y1="${atas}" y2="${h - bawah}" visibility="hidden"/>
        <circle class="c-dot" r="5" visibility="hidden"/>
      </svg>
      <div class="tip" role="status" hidden></div>`;
    const svg = host.querySelector('svg')!;
    const cross = svg.querySelector<SVGLineElement>('.c-cross')!;
    const dot = svg.querySelector<SVGCircleElement>('.c-dot')!;
    const tip = host.querySelector<HTMLElement>('.tip')!;
    const lihat = (el: Element, on: boolean) => el.setAttribute('visibility', on ? 'visible' : 'hidden');

    const tunjuk = (i: number) => {
      aktif = i;
      const ada = i >= 0;
      tip.hidden = !ada;
      lihat(cross, ada);
      lihat(dot, ada && opsi.jenis === 'garis');
      svg.querySelectorAll<SVGElement>('.c-bar').forEach((b) => b.classList.toggle('on', Number(b.dataset.i) === i));
      if (!ada) return;
      cross.setAttribute('x1', String(x(i)));
      cross.setAttribute('x2', String(x(i)));
      dot.setAttribute('cx', String(x(i)));
      dot.setAttribute('cy', String(y(titik[i].nilai)));
      tip.innerHTML = titik[i].tip.map(([k, v]) => `<span>${esc(k)}</span><strong>${esc(v)}</strong>`).join('');
      tip.style.left = `${Math.max(Math.min(x(i) - tip.offsetWidth / 2, w - tip.offsetWidth), 0)}px`;
    };
    const jepit = (i: number) => Math.min(Math.max(i, 0), titik.length - 1);
    const dari = (e: PointerEvent) => tunjuk(jepit(Math.floor((e.clientX - svg.getBoundingClientRect().left - kiri) / slot)));
    svg.addEventListener('pointermove', dari);
    svg.addEventListener('pointerdown', dari);
    svg.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') tunjuk(-1); });
    svg.addEventListener('blur', () => tunjuk(-1));
    svg.addEventListener('keydown', (e) => {
      const geser = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (!geser) return;
      e.preventDefault();
      tunjuk(jepit(aktif + geser));
    });
  };

  new ResizeObserver(() => { if (host.clientWidth !== lebarLama) gambar(); }).observe(host);
  gambar();
  return gambar;
}
