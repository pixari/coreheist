import { defineConfig } from 'vite';

export default defineConfig({
  // Relative asset paths, so the build works from any folder or static host.
  base: './',
  build: { target: 'es2023', chunkSizeWarningLimit: 2000 },
});
