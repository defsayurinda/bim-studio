// Tur 2 menit: kartu di bawah layar yang membuka tab satu per satu. Berada di luar #app supaya tetap ada saat halaman diganti.
import './styles/dimensi.css';
import { td, type KunciDimensi } from './i18n/dimensi';

const LANGKAH = ['proyek/model', 'proyek/jadwal', 'proyek/biaya', 'proyek/gambar', 'proyek/koordinasi', 'proyek/dimensi', 'cara-kerja', ''];
const DETIK = 15; // 8 langkah = 2 menit

let kartu: HTMLElement | undefined;
let i = 0;
let sisa = DETIK;
let jalan = false;
let jam = 0;

const isi = () => {
  if (!kartu) return;
  kartu.setAttribute('aria-label', td('turLabel'));
  kartu.innerHTML = `
    <div class="tur-bar"><span></span></div>
    <p class="muted">${td('langkah', { i: i + 1, n: LANGKAH.length })}</p>
    <p aria-live="polite">${td(`t${i + 1}` as KunciDimensi)}</p>
    <div class="tur-aksi">
      <button type="button" data-tur="mundur"${i === 0 ? ' disabled' : ''}>${td('mundur')}</button>
      <button type="button" data-tur="jeda">${td(jalan ? 'jeda' : 'lanjut')}</button>
      ${i < LANGKAH.length - 1 ? `<button type="button" data-tur="maju">${td('maju')}</button>` : ''}
      <button type="button" data-tur="selesai">${td('selesai')}</button>
    </div>`;
  bar();
};
const bar = () => {
  const s = kartu?.querySelector<HTMLElement>('.tur-bar span');
  if (s) s.style.transform = `scaleX(${(i + 1 - sisa / DETIK) / LANGKAH.length})`;
};
const ke = (n: number) => {
  i = n;
  sisa = DETIK;
  location.hash = `#/${LANGKAH[i]}`;
  isi();
};

export function tutupTur() {
  clearInterval(jam);
  kartu?.remove();
  kartu = undefined;
}

/** Tulis ulang teks setelah bahasa diganti. */
export const segarkanTur = isi;

export function mulaiTur() {
  tutupTur();
  jalan = !matchMedia('(prefers-reduced-motion: reduce)').matches; // gerak dikurangi: pengguna maju sendiri
  kartu = document.createElement('aside');
  kartu.className = 'tur';
  kartu.addEventListener('click', (e) => {
    const aksi = (e.target as HTMLElement).closest<HTMLElement>('[data-tur]')?.dataset.tur;
    if (!aksi) return;
    if (aksi === 'selesai') return tutupTur();
    if (aksi === 'jeda') {
      jalan = !jalan;
      isi();
    } else ke(i + (aksi === 'maju' ? 1 : -1));
    kartu?.querySelector<HTMLElement>(`[data-tur="${aksi}"]:not([disabled]), [data-tur="jeda"]`)?.focus();
  });
  kartu.addEventListener('keydown', (e) => { if (e.key === 'Escape') tutupTur(); });
  document.body.append(kartu);
  ke(0);
  kartu.querySelector<HTMLElement>('[data-tur="jeda"]')?.focus();
  jam = window.setInterval(() => {
    if (!jalan || document.hidden) return;
    sisa--;
    if (sisa > 0) return bar();
    if (i < LANGKAH.length - 1) ke(i + 1);
    else tutupTur();
  }, 1000);
}
