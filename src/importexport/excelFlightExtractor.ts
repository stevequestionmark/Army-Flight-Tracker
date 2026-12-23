import * as XLSX from 'xlsx';
import { toIsoDate } from '../domain/services/dateUtils';
import type { RawImportRow } from './flightImportModels';

export interface ExcelHeaderMatch {
  sheetName: string;
  headerRowIndex: number;
  columnMap: Record<string, number>;
  estimatedDataRows: number;
}

export interface ExcelWorkbookInspection {
  matchingSheets: ExcelHeaderMatch[];
  allSheetNames: string[];
}

function normalizeHeaderText(value: unknown): string {
  return String(value ?? '')
    .trim()
    .toUpperCase()
    .replace(/[\s_-]+/g, '');
}

function formatCellValue(cell: XLSX.CellObject | undefined): string {
  if (!cell || cell.v === undefined || cell.v === null) return '';

  // Handle Excel serial dates when formatted as date
  if (cell.t === 'd' && cell.v instanceof Date) {
    const dt = cell.v;
    return toIsoDate(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
  }

  if (cell.t === 'n' && typeof cell.v === 'number') {
    // Check if formatted string looks like a date
    if (cell.w && /[A-Za-z]{3}|[/-]/.test(cell.w)) {
      return cell.w.trim();
    }
    if (cell.z && /[dmy]/i.test(String(cell.z))) {
      const parsed = XLSX.SSF.parse_date_code(cell.v);
      if (parsed && parsed.y && parsed.m && parsed.d) {
        return toIsoDate(parsed.y, parsed.m, parsed.d);
      }
    }
    return Number.isInteger(cell.v) ? String(cell.v) : String(cell.v);
  }

  if (typeof cell.w === 'string' && cell.w.trim()) {
    return cell.w.trim();
  }

  return String(cell.v).trim();
}

function detectHeaderRowInSheet(sheet: XLSX.WorkSheet): { headerRowIndex: number; columnMap: Record<string, number> } | null {
  const ref = sheet['!ref'];
  if (!ref) return null;
  const range = XLSX.utils.decode_range(ref);
  const maxScanRow = Math.min(range.e.r, range.s.r + 50);

  for (let r = range.s.r; r <= maxScanRow; r++) {
    const colMap: Record<string, number> = {};
    for (let c = range.s.c; c <= range.e.c; c++) {
      const addr = XLSX.utils.encode_cell({ r, c });
      const cell = sheet[addr] as XLSX.CellObject | undefined;
      if (!cell) continue;
      const text = normalizeHeaderText(cell.v ?? cell.w);
      if (!text) continue;

      if (text.includes('DATE')) colMap.DATE = c;
      else if (text === 'ACFT' || text.includes('AIRCRAFT') || text === 'MDS') colMap.ACFT = c;
      else if (text === 'DUTY' || text === 'DUTYPOS' || text === 'DUTYPOSITION') colMap.DUTY = c;
      else if (text.includes('COND')) colMap.CONDITION = c;
      else if (text.includes('MISSION') || text === 'MSN') colMap.MISSION = c;
      else if (text.includes('TIMEFLOWN') || text === 'TIME' || text.includes('FLIGHTTIME') || text.includes('HRS')) {
        colMap.TIME = c;
      } else if (text === 'TOTAL') {
        colMap.TOTAL = c;
      }
    }

    if (colMap.DATE !== undefined && colMap.ACFT !== undefined) {
      return { headerRowIndex: r, columnMap: colMap };
    }
  }

  return null;
}

/**
 * Inspects an Excel (.xlsx / .xlsm) workbook in strictly read-only data mode
 * (never executes macros) and locates all worksheets containing flight-log headers.
 */
export function inspectExcelWorkbook(data: ArrayBuffer): ExcelWorkbookInspection {
  const workbook = XLSX.read(data, {
    type: 'array',
    cellDates: true,
    bookVBA: false,
  });

  const matchingSheets: ExcelHeaderMatch[] = [];

  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet || !sheet['!ref']) continue;
    const match = detectHeaderRowInSheet(sheet);
    if (match) {
      const range = XLSX.utils.decode_range(sheet['!ref']);
      matchingSheets.push({
        sheetName,
        headerRowIndex: match.headerRowIndex,
        columnMap: match.columnMap,
        estimatedDataRows: Math.max(0, range.e.r - match.headerRowIndex),
      });
    }
  }

  return {
    matchingSheets,
    allSheetNames: [...workbook.SheetNames],
  };
}

/**
 * Extracts raw flight rows from a specific worksheet (or the first matching worksheet).
 * Ignores everything above the detected header row.
 */
export function extractFlightsFromExcel(
  data: ArrayBuffer,
  selectedSheetName?: string
): { rows: RawImportRow[]; sheetName: string } {
  const workbook = XLSX.read(data, {
    type: 'array',
    cellDates: true,
    bookVBA: false,
  });

  let targetSheetName = selectedSheetName;
  let headerInfo: { headerRowIndex: number; columnMap: Record<string, number> } | null = null;

  if (targetSheetName && workbook.Sheets[targetSheetName]) {
    headerInfo = detectHeaderRowInSheet(workbook.Sheets[targetSheetName]);
  }

  if (!headerInfo) {
    for (const name of workbook.SheetNames) {
      const sheet = workbook.Sheets[name];
      if (!sheet) continue;
      const found = detectHeaderRowInSheet(sheet);
      if (found) {
        targetSheetName = name;
        headerInfo = found;
        break;
      }
    }
  }

  if (!targetSheetName || !headerInfo) {
    return { rows: [], sheetName: selectedSheetName ?? workbook.SheetNames[0] ?? '' };
  }

  const sheet = workbook.Sheets[targetSheetName];
  const ref = sheet['!ref'];
  if (!ref) return { rows: [], sheetName: targetSheetName };

  const range = XLSX.utils.decode_range(ref);
  const { headerRowIndex, columnMap } = headerInfo;
  const rows: RawImportRow[] = [];

  const readCell = (r: number, col?: number): string => {
    if (col === undefined) return '';
    const addr = XLSX.utils.encode_cell({ r, c: col });
    return formatCellValue(sheet[addr] as XLSX.CellObject | undefined);
  };

  for (let r = headerRowIndex + 1; r <= range.e.r; r++) {
    const dateStr = readCell(r, columnMap.DATE);
    const acftStr = readCell(r, columnMap.ACFT);
    const dutyStr = readCell(r, columnMap.DUTY);
    const condStr = readCell(r, columnMap.CONDITION);
    const missionStr = readCell(r, columnMap.MISSION);
    const timeStr = readCell(r, columnMap.TIME);
    const totalStr = readCell(r, columnMap.TOTAL);

    // Skip blank / separator / subtotal rows that lack core content
    if (!dateStr && !acftStr && !timeStr) continue;
    const combinedUpper = `${dateStr} ${acftStr}`.toUpperCase();
    if (combinedUpper.includes('TOTAL') && !dateStr) continue;

    rows.push({
      rowNumber: r + 1,
      dateStr,
      acftStr,
      dutyStr,
      conditionStr: condStr,
      missionStr,
      timeFlownStr: timeStr,
      totalStr,
    });
  }

  return { rows, sheetName: targetSheetName };
}
