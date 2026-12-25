import * as pdfjsLib from 'pdfjs-dist';
import { parseAircraftCode } from '../domain/models/aircraft';
import { parseDutyPosition, parseImportCondition, parseMissionSymbol } from '../domain/models/aviation';
import { parseFlexibleDate } from '../domain/services/dateUtils';
import type { ImportProgress, RawImportRow } from './flightImportModels';

export interface PdfExtractionResult {
  rows: RawImportRow[];
  usedOcr: boolean;
  totalPages: number;
  ocrFailedPages: number[];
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

export function isHeaderLine(line: string): boolean {
  const upper = line.toUpperCase().replace(/\s+/g, ' ').trim();
  const hasDate = /\bDATE\b/.test(upper);
  const hasAcft = /\bACFT\b|\bAIRCRAFT\b|\bMDS\b/.test(upper);
  const hasDutyOrTime = /\bDUTY\b|\bTIME\b|\bCOND/.test(upper);
  return (hasDate && hasAcft) || (hasAcft && hasDutyOrTime && upper.includes('FLOWN'));
}

function isSummaryOrFooterLine(line: string): boolean {
  const upper = line.toUpperCase().trim();
  return (
    upper.startsWith('SUBTOTAL') ||
    upper.startsWith('GRAND TOTAL') ||
    upper.startsWith('PAGE ') ||
    /^TOTAL\s+\d/.test(upper)
  );
}

/**
 * Parses extracted PDF lines (grouped per page) into RawImportRows.
 * - Detects header rows and ignores all header/metadata lines above the header row.
 * - Supports both `ACFT DATE DUTY COND [MISSION] TIME [TOTAL]` (DA 2408-12 order)
 *   and `DATE ACFT DUTY COND [MISSION] TIME [TOTAL]`.
 * - Ignores the source TOTAL column.
 */
export function parsePdfPagesToRows(
  pagesLines: readonly (readonly string[])[],
  customAircraftNames: readonly string[] = []
): RawImportRow[] {
  const filteredLines: string[] = [];
  let seenAnyHeader = false;

  for (const pageLines of pagesLines) {
    const cleaned = pageLines.map((l) => l.trim()).filter((l) => l.length > 0);
    const headerIdx = cleaned.findIndex((l) => isHeaderLine(l));

    if (headerIdx !== -1) {
      seenAnyHeader = true;
      for (let i = headerIdx + 1; i < cleaned.length; i++) {
        if (!isHeaderLine(cleaned[i]) && !isSummaryOrFooterLine(cleaned[i])) {
          filteredLines.push(cleaned[i]);
        }
      }
    } else if (seenAnyHeader) {
      // Continuation page without repeated header
      for (const line of cleaned) {
        if (!isSummaryOrFooterLine(line)) {
          filteredLines.push(line);
        }
      }
    } else {
      // Fallback: no explicit header row detected in document — check all lines directly
      for (const line of cleaned) {
        if (!isSummaryOrFooterLine(line)) {
          filteredLines.push(line);
        }
      }
    }
  }

  return parseLinesToRows(filteredLines, customAircraftNames);
}

const DATE_FRAGMENT =
  String.raw`(?:\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{8}|\d{1,2}[\s/-][A-Za-z]{3}[\s/-]\d{2,4}|\d{1,2}/\d{1,2}/\d{2,4})`;
const ACFT_FRAGMENT = String.raw`([A-Za-z0-9/-]{2,15})`;
const DUTY_FRAGMENT = String.raw`([A-Za-z]{1,2})`;
const COND_FRAGMENT = String.raw`([A-Za-z]{1,7})`;
const MISSION_OPT = String.raw`(?:\s+([A-Za-z0-9]{1,2}))?`;
const TIME_FRAGMENT = String.raw`(\d+[.,]\d+)`;
const TOTAL_OPT = String.raw`(?:\s+(\d+[.,]\d+))?`;

const DATE_FIRST_PATTERN = new RegExp(
  `(${DATE_FRAGMENT})\\s+${ACFT_FRAGMENT}\\s+${DUTY_FRAGMENT}\\s+${COND_FRAGMENT}${MISSION_OPT}\\s+${TIME_FRAGMENT}${TOTAL_OPT}`,
  'i'
);

const ACFT_FIRST_PATTERN = new RegExp(
  `${ACFT_FRAGMENT}\\s+(${DATE_FRAGMENT})\\s+${DUTY_FRAGMENT}\\s+${COND_FRAGMENT}${MISSION_OPT}\\s+${TIME_FRAGMENT}${TOTAL_OPT}`,
  'i'
);

function parseSingleLine(
  line: string,
  rowNumber: number,
  customAircraftNames: readonly string[] = []
): RawImportRow | null {
  const trimmed = line.trim();
  if (!trimmed || isHeaderLine(trimmed) || isSummaryOrFooterLine(trimmed)) return null;

  // Pattern 1: ACFT | DATE FLOWN | DUTY | CONDITION | [MISSION] | TIME FLOWN | [TOTAL]
  const acftFirst = ACFT_FIRST_PATTERN.exec(trimmed);
  if (acftFirst) {
    const [, acftStr, dateStr, dutyStr, condStr, missionStr = '', timeStr, totalStr = ''] = acftFirst;
    if (parseAircraftCode(acftStr, customAircraftNames) && parseFlexibleDate(dateStr) && parseDutyPosition(dutyStr)) {
      return {
        rowNumber,
        dateStr,
        acftStr,
        dutyStr,
        conditionStr: condStr,
        missionStr,
        timeFlownStr: timeStr,
        totalStr,
      };
    }
  }

  // Pattern 2: DATE FLOWN | ACFT | DUTY | CONDITION | [MISSION] | TIME FLOWN | [TOTAL]
  const dateFirst = DATE_FIRST_PATTERN.exec(trimmed);
  if (dateFirst) {
    const [, dateStr, acftStr, dutyStr, condStr, missionStr = '', timeStr, totalStr = ''] = dateFirst;
    if (parseFlexibleDate(dateStr) && parseAircraftCode(acftStr, customAircraftNames) && parseDutyPosition(dutyStr)) {
      return {
        rowNumber,
        dateStr,
        acftStr,
        dutyStr,
        conditionStr: condStr,
        missionStr,
        timeFlownStr: timeStr,
        totalStr,
      };
    }
  }

  // Token fallback for variable column spacing or OCR quirks (handles multi-token "25 OCT 2026")
  const tokens = trimmed.split(/\s+/).filter(Boolean);
  if (tokens.length < 4) return null;

  // Combine 3-token dates like ["25", "OCT", "2026"] into one synthetic token
  const mergedTokens: string[] = [];
  for (let i = 0; i < tokens.length; i++) {
    if (
      i + 2 < tokens.length &&
      /^\d{1,2}$/.test(tokens[i]) &&
      /^[A-Za-z]{3}$/.test(tokens[i + 1]) &&
      /^\d{2,4}$/.test(tokens[i + 2])
    ) {
      mergedTokens.push(`${tokens[i]} ${tokens[i + 1]} ${tokens[i + 2]}`);
      i += 2;
    } else {
      mergedTokens.push(tokens[i]);
    }
  }

  const dateIdx = mergedTokens.findIndex((t) => parseFlexibleDate(t) !== null);
  if (dateIdx === -1) return null;

  const acftIdx = mergedTokens.findIndex(
    (t, idx) => idx !== dateIdx && parseAircraftCode(t, customAircraftNames) !== null
  );
  if (acftIdx === -1) return null;

  const afterHeaderIdx = Math.max(dateIdx, acftIdx);
  const rest = mergedTokens.slice(afterHeaderIdx + 1);
  if (rest.length < 2) return null;

  const timeIdx = rest.findIndex((t) => /^\d+[.,]\d+$/.test(t));
  if (timeIdx === -1) return null;

  const preTime = rest.slice(0, timeIdx);
  const timeStr = rest[timeIdx];
  const totalStr = rest[timeIdx + 1] && /^\d+[.,]\d+$/.test(rest[timeIdx + 1]) ? rest[timeIdx + 1] : '';

  let dutyStr = '';
  let condStr = '';
  let missionStr = '';

  for (const tok of preTime) {
    if (!dutyStr && parseDutyPosition(tok)) {
      dutyStr = tok;
    } else if (!condStr && parseImportCondition(tok)) {
      condStr = tok;
    } else if (!missionStr && parseMissionSymbol(tok)) {
      missionStr = tok;
    } else if (!dutyStr) {
      dutyStr = tok;
    } else if (!condStr) {
      condStr = tok;
    } else if (!missionStr) {
      missionStr = tok;
    }
  }

  if (!dutyStr) return null;

  return {
    rowNumber,
    dateStr: mergedTokens[dateIdx],
    acftStr: mergedTokens[acftIdx],
    dutyStr,
    conditionStr: condStr,
    missionStr,
    timeFlownStr: timeStr,
    totalStr,
  };
}

export function parseLinesToRows(
  lines: readonly string[],
  customAircraftNames: readonly string[] = []
): RawImportRow[] {
  const rows: RawImportRow[] = [];
  let rowNum = 1;

  for (const line of lines) {
    const parsed = parseSingleLine(line, rowNum, customAircraftNames);
    if (parsed) {
      rows.push(parsed);
      rowNum += 1;
    }
  }

  return rows;
}

interface PositionedTextItem {
  str: string;
  x: number;
  y: number;
}

function reconstructPageLines(items: readonly PositionedTextItem[]): string[] {
  if (items.length === 0) return [];
  // Group items with similar Y coordinates (within 3pt tolerance) into visual table rows
  const sorted = [...items].sort((a, b) => {
    if (Math.abs(b.y - a.y) > 3) return b.y - a.y;
    return a.x - b.x;
  });

  const rows: PositionedTextItem[][] = [];
  for (const item of sorted) {
    const currentRow = rows[rows.length - 1];
    if (!currentRow || Math.abs(currentRow[0].y - item.y) > 3) {
      rows.push([item]);
    } else {
      currentRow.push(item);
    }
  }

  return rows
    .map((row) =>
      row
        .sort((a, b) => a.x - b.x)
        .map((i) => i.str.trim())
        .filter(Boolean)
        .join(' ')
    )
    .filter((line) => line.length > 0);
}

/**
 * Extracts raw text lines from every page of a PDF (for flight import or OAATS import).
 * Processes ALL pages without an arbitrary page cap.
 */
export async function extractPdfTextLinesByPage(
  data: ArrayBuffer,
  onProgress?: (progress: ImportProgress) => void
): Promise<{ pagesLines: string[][]; totalPages: number }> {
  configurePdfWorker();
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(data.slice(0)) });
  const pdfDoc = await loadingTask.promise;
  const totalPages = pdfDoc.numPages;
  const pagesLines: string[][] = [];

  for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
    onProgress?.({
      stage: 'extracting',
      message: `Extracting text from page ${pageNum} of ${totalPages}...`,
      currentPage: pageNum,
      totalPages,
    });
    const page = await pdfDoc.getPage(pageNum);
    const content = await page.getTextContent();
    const positioned: PositionedTextItem[] = [];

    for (const rawItem of content.items) {
      if ('str' in rawItem && typeof rawItem.str === 'string' && rawItem.str.trim()) {
        const transform = rawItem.transform as number[];
        positioned.push({
          str: rawItem.str,
          x: transform[4] ?? 0,
          y: transform[5] ?? 0,
        });
      }
    }

    pagesLines.push(reconstructPageLines(positioned));
  }

  await pdfDoc.destroy();
  return { pagesLines, totalPages };
}

/**
 * Offline OCR fallback using locally bundled Tesseract.js worker, WASM core, and English traineddata.
 * Processes ALL pages and explicitly tracks any pages that fail OCR.
 */
async function extractPdfOcrByPage(
  data: ArrayBuffer,
  onProgress?: (progress: ImportProgress) => void
): Promise<{ pagesLines: string[][]; totalPages: number; failedPages: number[] }> {
  configurePdfWorker();
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(data.slice(0)) });
  const pdfDoc = await loadingTask.promise;
  const totalPages = pdfDoc.numPages;
  const pagesLines: string[][] = [];
  const failedPages: number[] = [];

  onProgress?.({
    stage: 'ocr',
    message: 'Initializing offline OCR engine...',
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

  try {
    for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
      onProgress?.({
        stage: 'ocr',
        message: `Running offline OCR on page ${pageNum} of ${totalPages}...`,
        currentPage: pageNum,
        totalPages,
      });

      try {
        const page = await pdfDoc.getPage(pageNum);
        const viewport = page.getViewport({ scale: 2.0 });
        const canvas = document.createElement('canvas');
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          failedPages.push(pageNum);
          pagesLines.push([]);
          continue;
        }

        await page.render({ canvasContext: ctx, viewport }).promise;
        const {
          data: { text },
        } = await worker.recognize(canvas);

        const lines = text
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean);
        pagesLines.push(lines);

        // Release canvas memory promptly on mobile devices
        canvas.width = 0;
        canvas.height = 0;
      } catch {
        failedPages.push(pageNum);
        pagesLines.push([]);
      }
    }
  } finally {
    await worker.terminate();
    await pdfDoc.destroy();
  }

  return { pagesLines, totalPages, failedPages };
}

/**
 * Extracts flight rows from a PDF ArrayBuffer:
 * 1. Digital text extraction via pdfjs-dist across all pages.
 * 2. Automatic offline OCR fallback via locally bundled Tesseract.js when digital extraction yields no rows.
 */
export async function extractFlightsFromPdf(
  data: ArrayBuffer,
  onProgress?: (progress: ImportProgress) => void,
  customAircraftNames: readonly string[] = []
): Promise<PdfExtractionResult> {
  const digital = await extractPdfTextLinesByPage(data, onProgress);
  const digitalRows = parsePdfPagesToRows(digital.pagesLines, customAircraftNames);

  if (digitalRows.length > 0) {
    return {
      rows: digitalRows,
      usedOcr: false,
      totalPages: digital.totalPages,
      ocrFailedPages: [],
    };
  }

  // Fallback to 100% offline OCR
  const ocr = await extractPdfOcrByPage(data, onProgress);
  const ocrRows = parsePdfPagesToRows(ocr.pagesLines, customAircraftNames);

  return {
    rows: ocrRows,
    usedOcr: true,
    totalPages: ocr.totalPages,
    ocrFailedPages: ocr.failedPages,
  };
}
