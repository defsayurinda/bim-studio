/* Menu bersama semua web Defsa. Sumber: repo defsa-pusat, keluarga/menu-defsa.js. Jangan diedit di repo lain; sebarkan dengan
   `python keluarga/sebar.py`. Pakai: <menu-defsa aktif="bim"></menu-defsa>. Bahasa mengikuti <html lang>. */
(() => {
  const WEB = [
    ['pusat', 'https://defsayurinda.github.io/defsa-pusat/', { id: 'Pusat', en: 'Home' }, { id: 'Semua karya, skill, dan cara kerja', en: 'All work, skills, and workflow' }],
    ['karya', 'https://geosr-lab.github.io/portofolio/', { id: 'Karya dan CV', en: 'Work and CV' }, { id: 'Laporan, perhitungan, model, CV', en: 'Reports, calculations, models, CV' }],
    ['bim', 'https://defsayurinda.github.io/bim-studio/', { id: 'BIM Studio', en: 'BIM Studio' }, { id: 'Rumah sakit 6 lantai dalam 3D, 4D, 5D', en: 'Six-storey hospital in 3D, 4D, 5D' }],
    ['geosr', 'https://geosr-lab.github.io/', { id: 'GeoSR', en: 'GeoSR' }, { id: 'Kalkulator dan praktikum mekanika tanah', en: 'Soil mechanics calculators and lab' }],
    ['geofem', 'https://geosr-lab.github.io/geofem3d/', { id: 'GeoFEM 3D', en: 'GeoFEM 3D' }, { id: 'Analisis elemen hingga geoteknik', en: 'Geotechnical finite element analysis' }],
  ];
  const GAYA = `
    :host{display:block;background:#0c1a33;color:#f7f3ea;font:600 15px/1.3 "Plus Jakarta Sans",Jakarta,system-ui,"Segoe UI",sans-serif;position:relative;z-index:60}
    @media print{:host{display:none}}
    *{box-sizing:border-box}
    .b{display:flex;align-items:center;gap:8px;max-width:1240px;margin:0 auto;padding:0 20px;min-height:48px}
    a{color:inherit;text-decoration:none}
    .n{font-weight:800;letter-spacing:-.01em;margin-right:auto;display:flex;align-items:center;min-height:44px;gap:10px}
    .n svg{width:22px;height:22px;flex:none}
    ul{display:flex;list-style:none;margin:0;padding:0;gap:2px}
    li a{display:flex;align-items:center;min-height:48px;padding:0 12px;color:#c9d3e6;box-shadow:inset 0 -3px transparent;transition:color .2s,box-shadow .2s}
    li a:hover{color:#fff}
    li a[aria-current]{color:#fff;box-shadow:inset 0 -3px #f6a821}
    li small{display:none}
    button{display:none;min-height:44px;padding:0 14px;border:1px solid #4a5f88;border-radius:8px;background:none;color:inherit;font:inherit;cursor:pointer}
    :focus-visible{outline:3px solid #f6a821;outline-offset:-3px;border-radius:6px}
    @media(max-width:760px){
      button{display:block}
      ul{display:none;position:absolute;left:0;right:0;top:100%;flex-direction:column;background:#0c1a33;padding:4px 20px 16px;box-shadow:0 18px 30px rgb(12 26 51/.35)}
      :host([buka]) ul{display:flex}
      li a{display:block;padding:10px 12px;box-shadow:none;border-radius:8px;color:#f7f3ea}
      li a[aria-current]{background:#1b3260;box-shadow:inset 3px 0 #f6a821}
      li small{display:block;font-weight:400;font-size:14px;color:#b9c5dc}
    }
    @media(prefers-reduced-motion:reduce){*{transition:none!important}}`;
  class MenuDefsa extends HTMLElement {
    connectedCallback() {
      if (this.shadowRoot) return;
      const akar = this.attachShadow({ mode: 'open' });
      const lembar = new CSSStyleSheet(); // bukan <style>: tetap jalan di halaman dengan CSP ketat
      lembar.replaceSync(GAYA);
      akar.adoptedStyleSheets = [lembar];
      const gambar = () => {
        const b = document.documentElement.lang === 'en' ? 'en' : 'id';
        const aktif = this.getAttribute('aktif');
        akar.innerHTML = `<nav class="b" aria-label="${b === 'en' ? "Defsa's websites" : 'Semua web Defsa'}">
          <a class="n" href="${WEB[0][1]}"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#f6a821" d="M3 21V8l9-5 9 5v13h-6v-7H9v7z"/></svg>Defsa Yurinda</a>
          <button type="button" aria-expanded="false" aria-controls="m">${b === 'en' ? 'All sites' : 'Semua web'}</button>
          <ul id="m">${WEB.map(([k, u, n, k2]) => `<li><a href="${u}"${k === aktif ? ' aria-current="page"' : ''}>${n[b]}<small>${k2[b]}</small></a></li>`).join('')}</ul></nav>`;
        const t = akar.querySelector('button');
        const atur = (on) => { this.toggleAttribute('buka', on); t.setAttribute('aria-expanded', String(on)); };
        t.addEventListener('click', () => atur(!this.hasAttribute('buka')));
        akar.addEventListener('keydown', (e) => { if (e.key === 'Escape' && this.hasAttribute('buka')) { atur(false); t.focus(); } });
        atur(false);
      };
      gambar();
      new MutationObserver(gambar).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
      document.addEventListener('click', (e) => { if (!e.composedPath().includes(this) && this.hasAttribute('buka')) { this.removeAttribute('buka'); akar.querySelector('button').setAttribute('aria-expanded', 'false'); } });
    }
  }
  if (!customElements.get('menu-defsa')) customElements.define('menu-defsa', MenuDefsa);
})();
