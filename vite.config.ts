import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// `--mode artifact`: claude.ai bağlantısı için göreli yollarla ayrı klasöre derler
// `--mode pages`: GitHub Pages (/my-little-finance/) için derler
export default defineConfig(({ mode }) => ({
  plugins: [react()],
  base: mode === 'artifact' ? './' : mode === 'pages' ? '/my-little-finance/' : '/',
  build: mode === 'artifact' ? { outDir: 'dist-artifact', emptyOutDir: true } : mode === 'pages' ? { outDir: 'dist-pages', emptyOutDir: true } : {},
  server: { port: 5173 },
}));
