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
  server: {
    port: 5173,
    open: false, // Electron opens the URL itself in desktop mode
  },
  build: {
    outDir: 'dist',
    sourcemap: true,
    // Use relative paths so assets work with Electron's file:// protocol
    base: './',
  },
});
