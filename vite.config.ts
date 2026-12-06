import { defineConfig } from 'vite';

// Relative base so the build works from a GitHub Pages sub-path (/DH_2026-2/).
export default defineConfig({
  base: './',
  server: { host: '0.0.0.0', port: 3000, strictPort: true },
});
