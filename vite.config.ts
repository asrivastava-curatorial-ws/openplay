import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';

const isolation = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
};

export default defineConfig({
  plugins: [preact()],
  base: './',
  clearScreen: false,
  server: { port: 1420, strictPort: true, host: process.env.TAURI_DEV_HOST || false, headers: isolation },
  preview: { headers: isolation },
  build: { target: 'es2021', outDir: 'dist', chunkSizeWarningLimit: 4000, assetsInlineLimit: 0, sourcemap: false },
  worker: { format: 'es' },
  test: { environment: 'happy-dom', include: ['tests/**/*.test.ts'], setupFiles: ['tests/setup.ts'], testTimeout: 120000 },
} as any);
