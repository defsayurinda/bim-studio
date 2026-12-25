"""Rekam video konstruksi dari adegan 3D halaman pusat (model, jadwal, dan alat yang sama dengan BIM Studio).

  1. di `../12 Pusat/app`: npx.cmd vite build, lalu npx.cmd vite preview --port 5197
  2. python skrip/rekam_video.py     (Playwright, Pillow, dan ffmpeg; +-6 menit, tanpa layanan luar)

Hasil: app/public/video/konstruksi.mp4 dan sampul konstruksi.webp. Tanpa suara.
"""
import io
import subprocess
from pathlib import Path

from PIL import Image
from playwright.sync_api import sync_playwright

KELUAR = Path(__file__).resolve().parents[1] / "app/public/video"
FPS, W, H = 30, 1920, 1080
# (detik, p awal, p akhir, judul, keterangan); p = posisi cerita di adegan.js halaman pusat
BABAK = [
    (4.0, 0.0, 0.08, "RS Tepian Batanghari", "Studi kasus rumah sakit 6 lantai, data simulasi"),
    (4.0, 1.0, 1.35, "Persiapan lahan", "Pagar proyek, jalan kerja, urugan"),
    (8.0, 1.35, 2.4, "Pondasi dan galian", "321 tiang bor, pile cap, turap"),
    (9.0, 2.4, 3.45, "Struktur", "Tulangan, bekisting, dan cor per lantai"),
    (9.0, 3.45, 4.75, "Fasad dan MEP", "Panel, kaca, dan utilitas"),
    (6.0, 4.75, 5.75, "Finishing dan tapak", "Lanskap, jalan, parkir"),
    (5.0, 5.75, 6.3, "Uji dan serah terima", "Minggu ke-98"),
    (5.0, 6.45, 7.0, "RS Tepian Batanghari", "Model, jadwal, dan biaya: defsayurinda.github.io/bim-studio"),
]
CSS = """body>*:not(main),main>*:not(.panggung){display:none!important}.panggung::after{background:linear-gradient(0deg,rgb(12 26 51/.72),transparent 30%)!important}
.panggung canvas{animation:none!important;opacity:1!important}
#kap{position:fixed;z-index:9;left:80px;bottom:64px;color:#fff;font-family:Jakarta}#kap b{display:block;font:800 60px/1.1 Archivo;font-stretch:110%}#kap span{font-size:28px;color:#d9e1f0}
#mg{position:fixed;z-index:9;right:80px;bottom:64px;color:#f6a821;font:800 46px/1 Archivo;font-variant-numeric:tabular-nums}#tutup{position:fixed;z-index:10;inset:0;background:#0c1a33;opacity:0}"""

with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"])
    g = b.new_page(viewport={"width": W, "height": H})
    g.goto("http://localhost:5197/defsa-pusat/?uji")
    g.wait_for_function("!!window.adegan", timeout=60000)
    g.add_style_tag(content=CSS)
    g.evaluate("""() => { adegan.jeda(true); adegan.tampak(false); window.T = 1000; performance.now = () => window.T;
      document.body.insertAdjacentHTML('beforeend', '<div id="kap"><b></b><span></span></div><div id="mg"></div><div id="tutup"></div>');
      for (const s of ['#kap', '#mg', '#tutup']) document.querySelector(s).style.setProperty('display', 'block', 'important'); }""")
    ff = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", str(FPS), "-c:v", "mjpeg", "-i", "-",
                           "-c:v", "libx264", "-vf", "hqdn3d=1.5:1.5:4:4", "-preset", "medium", "-crf", "29", "-maxrate", "4500k", "-bufsize", "9000k", "-pix_fmt", "yuv420p", "-movflags", "+faststart",
                           str(KELUAR / "konstruksi.mp4")], stdin=subprocess.PIPE)
    n = 0
    for i, (dtk, a, z, judul, ket) in enumerate(BABAK):
        jumlah = round(dtk * FPS)
        g.evaluate("p => adegan.langsung(p, false)", a)
        g.wait_for_timeout(700)   # langit berganti
        for f in range(jumlah):
            u = f / (jumlah - 1)
            # gelap hanya di pergantian adegan pembuka dan penutup
            tutup = max(0, 1 - f / 12) if i in (0, 1, len(BABAK) - 1) else 0
            if i in (0, len(BABAK) - 2, len(BABAK) - 1):
                tutup = max(tutup, 1 - (jumlah - 1 - f) / 12)
            teks = min(1, f / 10, (jumlah - 1 - f) / 10)
            g.evaluate("""([p, t, j, k, o, c]) => { window.T = 1000 + t * 1000; const m = adegan.langsung(p, false);
              document.querySelector('#kap').style.opacity = o; document.querySelector('#kap b').textContent = j; document.querySelector('#kap span').textContent = k;
              document.querySelector('#mg').textContent = p > 0.9 && p < 6.4 ? 'Minggu ' + Math.round(m) : ''; document.querySelector('#tutup').style.opacity = c; }""",
                       [a + (z - a) * u, n / FPS, judul, ket, teks, tutup])
            jpg = g.screenshot(type="jpeg", quality=93)
            ff.stdin.write(jpg)
            if i == 3 and f == jumlah * 2 // 3:
                Image.open(io.BytesIO(jpg)).resize((1280, 720)).save(KELUAR / "konstruksi.webp", quality=80, method=6)
            n += 1
        print(judul, n, flush=True)
    ff.stdin.close()
    ff.wait()
    b.close()
print("selesai", (KELUAR / "konstruksi.mp4").stat().st_size)
