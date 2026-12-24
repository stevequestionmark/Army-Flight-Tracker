import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

const basePath = process.env.VITE_BASE_PATH || './';

export default defineConfig({
  base: basePath,
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/react/') || id.includes('node_modules/react-dom/')) {
            return 'vendor-react';
          }
          if (id.includes('node_modules/dexie')) {
            return 'vendor-db';
          }
          return undefined;
        },
      },
    },
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      // Prompt user before applying updates so active flight entry/editing is never interrupted
      registerType: 'prompt',
      includeAssets: [
        'icons/favicon.svg',
        'icons/icon-192.png',
        'icons/icon-512.png',
        'icons/icon-maskable-512.png',
        'pdf/pdf.worker.min.mjs',
        'ocr/worker.min.js',
        'ocr/core/tesseract-core-lstm.js',
        'ocr/core/tesseract-core-lstm.wasm.js',
        'ocr/core/tesseract-core-lstm.wasm',
        'ocr/core/tesseract-core-simd-lstm.js',
        'ocr/core/tesseract-core-simd-lstm.wasm.js',
        'ocr/core/tesseract-core-simd-lstm.wasm',
        'ocr/lang/eng.traineddata.gz',
      ],
      manifest: {
        name: 'Army Aviation Flight Tracker',
        short_name: 'Flight Tracker',
        description: 'Local-first offline Army Aviation Flight Log, Currency Tracker, and Requirements PWA',
        display: 'standalone',
        start_url: '.',
        scope: '.',
        theme_color: '#2C3E2D',
        background_color: '#121413',
        orientation: 'portrait-primary',
        icons: [
          {
            src: 'icons/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: 'icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
          },
          {
            src: 'icons/icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,mjs,css,html,ico,png,svg,woff2,wasm,gz}'],
        maximumFileSizeToCacheInBytes: 15 * 1024 * 1024, // Accommodates bundled WASM & OCR traineddata
        cleanupOutdatedCaches: true,
        navigateFallback: 'index.html',
      },
    }),
  ],
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
  },
});
