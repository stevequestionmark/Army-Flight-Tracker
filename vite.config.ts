import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

const basePath = process.env.VITE_BASE_PATH || './';

const packageJson = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, 'package.json'), 'utf8')
) as { version?: string };
const appVersion = typeof packageJson.version === 'string' ? packageJson.version : '0.0.0';
const appBuildDate = new Date().toISOString().slice(0, 10);

export default defineConfig({
  base: basePath,
  define: {
    __APP_VERSION__: JSON.stringify(appVersion),
    __APP_BUILD_DATE__: JSON.stringify(appBuildDate),
  },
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
      // All public/ assets (icons, pdf worker, OCR worker/cores/lang) are already precached
      // via workbox.globPatterns below; disabling includeManifestIcons avoids duplicate entries.
      includeManifestIcons: false,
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
