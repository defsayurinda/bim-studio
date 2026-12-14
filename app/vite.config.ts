import { defineConfig } from 'vite';

// base = nama repo, karena situs terbit di defsayurinda.github.io/bim-studio/
export default defineConfig({
  base: '/bim-studio/',
  build: { chunkSizeWarningLimit: 700 },
});
