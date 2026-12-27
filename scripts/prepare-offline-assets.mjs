import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const publicDir = path.join(root, 'public');

function copyFileEnsured(src, dest) {
  if (!fs.existsSync(src)) {
    throw new Error(`Missing required offline asset source: ${src}`);
  }
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
}

// 1. Copy pdfjs-dist worker for 100% offline digital PDF extraction
copyFileEnsured(
  path.join(root, 'node_modules/pdfjs-dist/build/pdf.worker.min.mjs'),
  path.join(publicDir, 'pdf/pdf.worker.min.mjs')
);

// 2. Copy Tesseract.js worker, LSTM .wasm.js cores (SIMD + non-SIMD fallback), and English traineddata
copyFileEnsured(
  path.join(root, 'node_modules/tesseract.js/dist/worker.min.js'),
  path.join(publicDir, 'ocr/worker.min.js')
);

const ocrCoreDir = path.join(publicDir, 'ocr/core');
fs.rmSync(ocrCoreDir, { recursive: true, force: true });

// tesseract.js@5.1.1 with OEM.LSTM_ONLY loads only the self-contained .wasm.js bundles
const coreFiles = [
  'tesseract-core-lstm.wasm.js',
  'tesseract-core-simd-lstm.wasm.js',
];
for (const file of coreFiles) {
  copyFileEnsured(
    path.join(root, 'node_modules/tesseract.js-core', file),
    path.join(ocrCoreDir, file)
  );
}

copyFileEnsured(
  path.join(root, 'node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz'),
  path.join(publicDir, 'ocr/lang/eng.traineddata.gz')
);

// 3. Verify static PWA & favicon PNG icons generated from assets/Flight Log App Icon.jpeg exist
const iconsDir = path.join(publicDir, 'icons');
const requiredIcons = [
  'favicon-32.png',
  'apple-touch-icon.png',
  'icon-192.png',
  'icon-512.png',
  'icon-maskable-512.png',
];
for (const iconFile of requiredIcons) {
  const iconPath = path.join(iconsDir, iconFile);
  if (!fs.existsSync(iconPath)) {
    throw new Error(`Missing required PWA icon asset: ${iconPath}`);
  }
}

console.log('Prepared offline PDF worker, Tesseract OCR assets, and verified PWA icons in public/.');
