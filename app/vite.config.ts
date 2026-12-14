import { defineConfig } from 'vite';

// base = nama repo, karena situs terbit di defsayurinda.github.io/bim-studio/
export default defineConfig({
  base: '/bim-studio/',
  build: { chunkSizeWarningLimit: 700 },
  // data/ (hasil pipa P1) berada di luar app/: izinkan server dev membacanya; build menyalin lewat import ?url
  server: { fs: { allow: ['..'] } },
});
