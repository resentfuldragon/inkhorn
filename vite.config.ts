import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './',
  plugins: [react()],
  build: { outDir: 'dist', target: 'chrome140', chunkSizeWarningLimit: 4000, assetsInlineLimit: 2048 },
  server: { port: 5179, strictPort: true },
  test: { environment: 'jsdom', include: ['tests/**/*.test.ts'] },
});
