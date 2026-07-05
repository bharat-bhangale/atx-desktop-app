/**
 * Vite config for the Electron desktop app.
 *
 * Uses vite-plugin-electron to build:
 *   - main.ts     → dist/main.js     (Electron main process)
 *   - preload.ts  → dist/preload.js  (Electron preload script)
 *
 * The renderer (apps/web) always runs on http://localhost:5173 (strictPort: true).
 * Electron connects to that fixed address in dev mode.
 */

import { defineConfig } from 'vite';
import electron from 'vite-plugin-electron';
import { resolve } from 'path';

const EXTERNAL_MODULES = [
  'electron',
  'path', 'fs', 'os', 'child_process', 'http', 'https', 'net',
  'crypto', 'events', 'stream', 'url', 'util', 'buffer',
  'module', 'assert', 'tty', 'v8', 'perf_hooks',
];

export default defineConfig({
  plugins: [
    electron([
      // ===== Main process =====
      {
        entry: resolve(__dirname, 'src/main.ts'),
        onstart: (options) => {
          // The web dev server always runs on port 5173 (strictPort: true in apps/web).
          process.env['VITE_DEV_SERVER_URL'] = 'http://localhost:5173';
          options.startup();
        },
        vite: {
          build: {
            lib: {
              entry: resolve(__dirname, 'src/main.ts'),
              formats: ['cjs'],
            },
            rollupOptions: {
              external: EXTERNAL_MODULES,
              output: { entryFileNames: 'main.js' },
            },
            outDir: 'dist',
            sourcemap: true,
            emptyOutDir: false,
          },
        },
      },

      // ===== Preload script =====
      {
        entry: resolve(__dirname, 'src/preload.ts'),
        onstart(options) {
          options.reload();
        },
        vite: {
          build: {
            lib: {
              entry: resolve(__dirname, 'src/preload.ts'),
              formats: ['cjs'],
            },
            rollupOptions: {
              external: ['electron'],
              output: { entryFileNames: 'preload.js' },
            },
            outDir: 'dist',
            sourcemap: true,
            emptyOutDir: false,
          },
        },
      },
    ]),
  ],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
});
