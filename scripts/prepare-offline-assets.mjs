import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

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

// 3. Generate SVG favicon and valid PNG PWA icons (Army Green #2C3E2D + Army Gold #D4AF37 emblem)
const iconsDir = path.join(publicDir, 'icons');
fs.mkdirSync(iconsDir, { recursive: true });

const svgIcon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="96" fill="#2C3E2D"/>
  <rect x="28" y="28" width="456" height="456" rx="76" fill="none" stroke="#D4AF37" stroke-width="14"/>
  <!-- Stylized Aviation Wings & Rotor Emblem -->
  <path d="M256 128 L256 356" stroke="#D4AF37" stroke-width="20" stroke-linecap="round"/>
  <path d="M96 196 L416 196" stroke="#D4AF37" stroke-width="20" stroke-linecap="round"/>
  <path d="M126 246 L256 210 L386 246 L354 282 L256 254 L158 282 Z" fill="#D4AF37"/>
  <path d="M198 336 L256 312 L314 336 L300 364 L256 346 L212 364 Z" fill="#F3E5AB"/>
  <circle cx="256" cy="196" r="24" fill="#F3E5AB" stroke="#1B281C" stroke-width="8"/>
</svg>
`;
fs.writeFileSync(path.join(iconsDir, 'favicon.svg'), svgIcon, 'utf8');

// Pure-Node PNG encoder for crisp installable PWA icons (192x192, 512x512, maskable 512x512)
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function renderIconPng(size, maskable) {
  const raw = Buffer.alloc(size * (1 + size * 4));
  const bg = [0x2c, 0x3e, 0x2d, 0xff]; // ArmyGreen
  const dark = [0x1b, 0x28, 0x1c, 0xff];
  const gold = [0xd4, 0xaf, 0x37, 0xff]; // ArmyGold
  const goldLight = [0xf3, 0xe5, 0xab, 0xff];

  const pad = maskable ? 0.16 : 0.08;
  const cx = size / 2;
  const cy = size / 2;
  const scale = size * (1 - pad * 2);

  for (let y = 0; y < size; y++) {
    const rowStart = y * (1 + size * 4);
    raw[rowStart] = 0; // filter None
    for (let x = 0; x < size; x++) {
      let color = bg;
      const nx = (x - cx) / (scale / 2); // -1..1 inside emblem box
      const ny = (y - cy) / (scale / 2);

      // Outer subtle gold border (for non-maskable)
      const edgeDist = Math.max(Math.abs(nx), Math.abs(ny));
      if (!maskable && edgeDist >= 0.92 && edgeDist <= 1.0) {
        color = gold;
      }

      // Main rotor bar (horizontal)
      if (Math.abs(ny + 0.25) <= 0.06 && Math.abs(nx) <= 0.78) {
        color = gold;
      }

      // Fuselage / mast (vertical)
      if (Math.abs(nx) <= 0.065 && ny >= -0.58 && ny <= 0.56) {
        color = gold;
      }

      // Swept aviation wings
      if (ny >= -0.04 && ny <= 0.22) {
        const wingTop = -0.04 + Math.abs(nx) * 0.22;
        const wingBottom = 0.12 + Math.abs(nx) * 0.14;
        if (Math.abs(nx) <= 0.72 && ny >= wingTop && ny <= wingBottom) {
          color = gold;
        }
      }

      // Tail stabilizer
      if (ny >= 0.42 && ny <= 0.62 && Math.abs(nx) <= 0.34) {
        const tailTop = 0.42 + Math.abs(nx) * 0.2;
        const tailBottom = 0.54 + Math.abs(nx) * 0.16;
        if (ny >= tailTop && ny <= tailBottom) {
          color = goldLight;
        }
      }

      // Rotor hub
      const hubDist = Math.hypot(nx, ny + 0.25);
      if (hubDist <= 0.14) {
        color = hubDist <= 0.09 ? goldLight : dark;
      }

      const idx = rowStart + 1 + x * 4;
      raw[idx] = color[0];
      raw[idx + 1] = color[1];
      raw[idx + 2] = color[2];
      raw[idx + 3] = color[3];
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

fs.writeFileSync(path.join(iconsDir, 'icon-192.png'), renderIconPng(192, false));
fs.writeFileSync(path.join(iconsDir, 'icon-512.png'), renderIconPng(512, false));
fs.writeFileSync(path.join(iconsDir, 'icon-maskable-512.png'), renderIconPng(512, true));

console.log('Prepared offline PDF worker, Tesseract OCR assets, and PWA icons in public/.');
