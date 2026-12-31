import * as pdfjsLib from 'pdfjs-dist';
import type { ImportProgress } from './flightImportModels';

export interface PositionedSpan {
  text: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  confidence?: number;
}

export interface PositionedPage {
  pageNumber: number;
  width: number;
  height: number;
  spans: PositionedSpan[];
  rotationApplied: number;
  meanConfidence?: number;
}

function resolveLocalAssetUrl(relativePath: string): string {
  const base = typeof import.meta.env?.BASE_URL === 'string' ? import.meta.env.BASE_URL : './';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  const cleanRel = relativePath.replace(/^\/+/, '');
  if (typeof window !== 'undefined' && window.location?.href) {
    return new URL(`${normalizedBase}${cleanRel}`, window.location.href).href;
  }
  return `${normalizedBase}${cleanRel}`;
}

function configurePdfWorker(): void {
  pdfjsLib.GlobalWorkerOptions.workerSrc = resolveLocalAssetUrl('pdf/pdf.worker.min.mjs');
}

/**
 * Extracts selectable digital text spans from every page of a PDF in top-down
 * viewport coordinates (respecting page rotation).
 */
export async function extractDigitalPositionedPages(
  data: ArrayBuffer,
  onProgress?: (progress: ImportProgress) => void
): Promise<{ pages: PositionedPage[]; totalPages: number }> {
  configurePdfWorker();
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(data.slice(0)) });
  const pdfDoc = await loadingTask.promise;
  const totalPages = pdfDoc.numPages;
  const pages: PositionedPage[] = [];

  try {
    for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
      onProgress?.({
        stage: 'extracting',
        message: `Reading OAATS PDF page ${pageNum} of ${totalPages}...`,
        currentPage: pageNum,
        totalPages,
      });

      const page = await pdfDoc.getPage(pageNum);
      const viewport = page.getViewport({ scale: 1 });
      const content = await page.getTextContent();
      const spans: PositionedSpan[] = [];

      for (const rawItem of content.items) {
        if (!('str' in rawItem) || typeof rawItem.str !== 'string') continue;
        const text = rawItem.str.trim();
        if (!text) continue;

        const transform = rawItem.transform as number[];
        const tx = pdfjsLib.Util.transform(viewport.transform, transform);
        const fontHeight = Math.max(6, Math.hypot(tx[2], tx[3]) || Math.abs(rawItem.height) || 10);
        const width = Math.max(
          4,
          typeof rawItem.width === 'number' && rawItem.width > 0
            ? rawItem.width * viewport.scale
            : text.length * fontHeight * 0.55
        );

        const x0 = tx[4];
        const baselineY = tx[5];
        const y0 = Math.max(0, baselineY - fontHeight * 0.85);
        const y1 = Math.min(viewport.height, baselineY + fontHeight * 0.2);

        spans.push({
          text,
          x0,
          y0,
          x1: x0 + width,
          y1,
        });
      }

      pages.push({
        pageNumber: pageNum,
        width: viewport.width,
        height: viewport.height,
        spans,
        rotationApplied: 0,
      });
    }
  } finally {
    await pdfDoc.destroy();
  }

  return { pages, totalPages };
}

/**
 * General-purpose canvas preprocessing for OCR of tabular/shaded PDFs:
 * 1. Local background normalization via separable sliding maximum, converting grey
 *    or pastel shaded table rows to crisp black-on-white while ignoring solid dark bars.
 * 2. Corner-aware suppression of long straight horizontal & vertical table grid lines
 *    so cell borders do not touch text or produce stray `|` / `[` OCR artifacts.
 */
export function preprocessCanvasForOcr(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;
  if (w === 0 || h === 0) return;

  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const pixelCount = w * h;
  const gray = new Uint8Array(pixelCount);

  for (let i = 0, p = 0; i < d.length; i += 4, p++) {
    gray[p] = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8;
  }

  // Step 1: Separable sliding max (radius 14px) estimates local cell background
  const rad = 14;
  const tmpMax = new Uint8Array(pixelCount);
  const localBg = new Uint8Array(pixelCount);

  // Horizontal sliding max
  for (let y = 0; y < h; y++) {
    const rowOff = y * w;
    for (let x = 0; x < w; x++) {
      let m = 0;
      const x0 = x > rad ? x - rad : 0;
      const x1 = x + rad < w ? x + rad : w - 1;
      for (let k = x0; k <= x1; k++) {
        const v = gray[rowOff + k];
        if (v > m) m = v;
      }
      tmpMax[rowOff + x] = m;
    }
  }

  // Vertical sliding max
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) {
      let m = 0;
      const y0 = y > rad ? y - rad : 0;
      const y1 = y + rad < h ? y + rad : h - 1;
      for (let k = y0; k <= y1; k++) {
        const v = tmpMax[k * w + x];
        if (v > m) m = v;
      }
      localBg[y * w + x] = m;
    }
  }

  // Normalize pixel contrast relative to local background
  const norm = new Uint8Array(pixelCount);
  for (let p = 0; p < pixelCount; p++) {
    const bg = localBg[p];
    if (bg < 85) {
      // Solid dark decorative bar with no nearby light pixels -> treat as white space
      norm[p] = 255;
    } else {
      const ratio = gray[p] / bg;
      const scaled = Math.round(((ratio - 0.3) / 0.55) * 255);
      norm[p] = scaled < 0 ? 0 : scaled > 255 ? 255 : scaled;
    }
  }

  // Step 2: Detect horizontal and vertical table grid lines independently
  const DARK_THR = 170;
  const minHorizRun = Math.max(60, Math.floor(w * 0.06));
  const minVertRun = Math.max(50, Math.floor(h * 0.04));

  const hMask = new Uint8Array(pixelCount);
  const vMask = new Uint8Array(pixelCount);

  for (let y = 0; y < h; y++) {
    const rowOff = y * w;
    let x = 0;
    while (x < w) {
      if (norm[rowOff + x] < DARK_THR) {
        let end = x;
        while (end < w && norm[rowOff + end] < DARK_THR) end++;
        if (end - x >= minHorizRun) {
          for (let k = x; k < end; k++) {
            hMask[rowOff + k] = 1;
          }
        }
        x = end;
      } else {
        x++;
      }
    }
  }

  for (let x = 0; x < w; x++) {
    let y = 0;
    while (y < h) {
      if (norm[y * w + x] < DARK_THR) {
        let end = y;
        while (end < h && norm[end * w + x] < DARK_THR) end++;
        if (end - y >= minVertRun) {
          for (let k = y; k < end; k++) {
            vMask[k * w + x] = 1;
          }
        }
        y = end;
      } else {
        y++;
      }
    }
  }

  // Erase line pixels (including line-intersection corners!) while preserving text strokes
  // that cross a single line.
  const erase = new Uint8Array(pixelCount);
  for (let y = 0; y < h; y++) {
    const rowOff = y * w;
    for (let x = 0; x < w; x++) {
      const p = rowOff + x;
      const inH = hMask[p] === 1;
      const inV = vMask[p] === 1;
      if (!inH && !inV) continue;

      if (inH && inV) {
        // Table corner intersection -> always erase cleanly
        erase[p] = 1;
        continue;
      }

      if (inH) {
        const upIdx = y >= 4 ? (y - 4) * w + x : -1;
        const dnIdx = y + 4 < h ? (y + 4) * w + x : -1;
        const aboveText = upIdx >= 0 && norm[upIdx] < DARK_THR && vMask[upIdx] === 0;
        const belowText = dnIdx >= 0 && norm[dnIdx] < DARK_THR && vMask[dnIdx] === 0;
        if (!(aboveText && belowText)) {
          erase[p] = 1;
        }
      } else {
        const ltIdx = x >= 4 ? rowOff + (x - 4) : -1;
        const rtIdx = x + 4 < w ? rowOff + (x + 4) : -1;
        const leftText = ltIdx >= 0 && norm[ltIdx] < DARK_THR && hMask[ltIdx] === 0;
        const rightText = rtIdx >= 0 && norm[rtIdx] < DARK_THR && hMask[rtIdx] === 0;
        if (!(leftText && rightText)) {
          erase[p] = 1;
        }
      }
    }
  }

  for (let p = 0, i = 0; p < pixelCount; p++, i += 4) {
    const v = erase[p] ? 255 : norm[p];
    d[i] = v;
    d[i + 1] = v;
    d[i + 2] = v;
    d[i + 3] = 255;
  }

  ctx.putImageData(img, 0, 0);
}

interface OcrCandidate {
  page: PositionedPage;
  score: number;
  distinctMonths: number;
  meanConfidence: number;
}

/**
 * Extracts positioned word boxes from image-based / rasterized PDFs using the locally
 * bundled offline Tesseract.js worker, WASM core, and English traineddata.
 * Automatically tries 90° / 270° / 180° rotation if upright OCR yields low month recognition.
 */
export async function extractOcrPositionedPages(
  data: ArrayBuffer,
  scoreMonthsFn: (spans: readonly PositionedSpan[]) => number,
  onProgress?: (progress: ImportProgress) => void
): Promise<{ pages: PositionedPage[]; totalPages: number; failedPages: number[] }> {
  configurePdfWorker();
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(data.slice(0)) });
  const pdfDoc = await loadingTask.promise;
  const totalPages = pdfDoc.numPages;
  const pages: PositionedPage[] = [];
  const failedPages: number[] = [];

  onProgress?.({
    stage: 'ocr',
    message: 'Initializing offline OCR engine for OAATS PDF...',
    currentPage: 0,
    totalPages,
  });

  const { createWorker, OEM } = await import('tesseract.js');
  const worker = await createWorker('eng', OEM.LSTM_ONLY, {
    workerPath: resolveLocalAssetUrl('ocr/worker.min.js'),
    corePath: resolveLocalAssetUrl('ocr/core'),
    langPath: resolveLocalAssetUrl('ocr/lang'),
    workerBlobURL: false,
    cacheMethod: 'none',
    gzip: true,
  });

  const recognizeAtRotation = async (
    page: pdfjsLib.PDFPageProxy,
    pageNum: number,
    rotationDelta: number
  ): Promise<OcrCandidate | null> => {
    const viewport = page.getViewport({
      scale: 2.5,
      rotation: (page.rotate + rotationDelta) % 360,
    });
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport }).promise;
    preprocessCanvasForOcr(canvas);

    try {
      const result = await worker.recognize(canvas);
      const rawWords = result.data.words ?? [];
      const spans: PositionedSpan[] = rawWords
        .map((w) => ({
          text: (w.text ?? '').trim(),
          x0: w.bbox.x0,
          y0: w.bbox.y0,
          x1: w.bbox.x1,
          y1: w.bbox.y1,
          confidence: w.confidence,
        }))
        .filter((w) => w.text.length > 0);

      const distinctMonths = scoreMonthsFn(spans);
      const meanConfidence = Number.isFinite(result.data.confidence)
        ? result.data.confidence
        : 0;
      const alphaWords = spans.filter((s) => /[A-Za-z]{3,}/.test(s.text)).length;
      const score = distinctMonths * 150 + meanConfidence + Math.min(alphaWords, 120) * 0.5;

      return {
        page: {
          pageNumber: pageNum,
          width: canvas.width,
          height: canvas.height,
          spans,
          rotationApplied: rotationDelta,
          meanConfidence,
        },
        score,
        distinctMonths,
        meanConfidence,
      };
    } finally {
      canvas.width = 0;
      canvas.height = 0;
    }
  };

  try {
    for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
      onProgress?.({
        stage: 'ocr',
        message: `Running offline OCR on OAATS page ${pageNum} of ${totalPages}...`,
        currentPage: pageNum,
        totalPages,
      });

      try {
        const page = await pdfDoc.getPage(pageNum);
        const upright = await recognizeAtRotation(page, pageNum, 0);
        if (!upright) {
          failedPages.push(pageNum);
          continue;
        }

        let best = upright;
        // Only try rotated orientations when upright OCR fails to find clear month headers or has low confidence
        if (best.distinctMonths < 2 || best.meanConfidence < 60) {
          for (const rot of [90, 270, 180]) {
            onProgress?.({
              stage: 'ocr',
              message: `Checking ${rot}° orientation on OAATS page ${pageNum} of ${totalPages}...`,
              currentPage: pageNum,
              totalPages,
            });
            const candidate = await recognizeAtRotation(page, pageNum, rot);
            if (candidate && candidate.score > best.score) {
              best = candidate;
            }
            // Stop early as soon as a clearly upright rotated orientation is confirmed
            if (best.distinctMonths >= 3 && best.meanConfidence >= 65) {
              break;
            }
          }
        }

        pages.push(best.page);
      } catch {
        failedPages.push(pageNum);
      }
    }
  } finally {
    await worker.terminate();
    await pdfDoc.destroy();
  }

  return { pages, totalPages, failedPages };
}
