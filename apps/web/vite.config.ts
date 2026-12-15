import path from 'node:path';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
  server: {
    host: '127.0.0.1',
    port: 3000,
    strictPort: true,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:4000',
        changeOrigin: true,
      },
      '/health': {
        target: 'http://127.0.0.1:4000',
        changeOrigin: true,
      },
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (id.includes('/katex/')) return 'vendor-katex';
          if (id.includes('/lowlight/') || id.includes('/highlight.js/')) {
            return 'vendor-highlight';
          }
          if (id.includes('/@tiptap/')) return 'vendor-tiptap';
          if (id.includes('/prosemirror-')) return 'vendor-prosemirror';
          if (id.includes('/@radix-ui/')) return 'vendor-radix';
          if (
            id.includes('/react/') ||
            id.includes('/react-dom/') ||
            id.includes('/@tanstack/')
          ) {
            return 'vendor-core';
          }
          return undefined;
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
  },
});
