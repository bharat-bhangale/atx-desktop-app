import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
      '@shared': path.resolve(__dirname, '../../packages/shared/src'),
      '@utils': path.resolve(__dirname, '../../packages/utils/src'),
    },
  },
  // base: './' is required for Electron packaged builds.
  // When loaded via file://, all asset URLs must be relative.
  // In development (Vite dev server) this has no negative effect.
  base: './',
  server: {
    port: 5173,
    strictPort: true, // Always use 5173 — Electron connects to this fixed address
    open: false,      // Don't open browser; Electron window is the renderer
  },
  build: {
    outDir: 'dist',
    sourcemap: true,
  },
});
