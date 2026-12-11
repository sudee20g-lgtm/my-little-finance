import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// `--mode artifact`: claude.ai bağlantısı için göreli yollarla ayrı klasöre derler
export default defineConfig(({ mode }) => ({
  plugins: [react()],
  base: mode === 'artifact' ? './' : '/',
  build: mode === 'artifact' ? { outDir: 'dist-artifact', emptyOutDir: true } : {},
  server: { port: 5173 },
}));
