import * as XLSX from 'xlsx';
import {
  FISCAL_YEAR_MONTHS,
  MONTH_NAMES,
  type OAATSChecklistItem,
} from '../domain/models/academics';
import { parseMonthName } from '../domain/services/dateUtils';

export interface OAATSImportPreview {
  items: Array<Omit<OAATSChecklistItem, 'id' | 'isChecked'>>;
  monthsCovered: number[];
  warnings: string[];
}

/**
 * Strips numerical hour tags in parentheses such as "Hazard Communications (1.0)" -> "Hazard Communications".
 */
export function cleanOaatsClassLabel(raw: string): string {
  return raw
    .replace(/\s*\(\s*\d+(?:\.\d+)?\s*(?:hrs?|hours?)?\s*\)\s*/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Parses an OAATS syllabus Excel workbook (.xlsx / .xlsm) with columns:
 *   Month | Class | Tab Description
 */
export function parseOaatsExcel(data: ArrayBuffer): OAATSImportPreview {
  const workbook = XLSX.read(data, { type: 'array', bookVBA: false });
  const warnings: string[] = [];
  const items: Array<Omit<OAATSChecklistItem, 'id' | 'isChecked'>> = [];

  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) continue;
    const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '' });

    let headerRowIdx = -1;
    let monthCol = -1;
    let classCol = -1;
    let descCol = -1;

    for (let r = 0; r < Math.min(matrix.length, 25); r++) {
      const row = matrix[r] ?? [];
      for (let c = 0; c < row.length; c++) {
        const text = String(row[c] ?? '').trim().toUpperCase();
        if (text === 'MONTH') monthCol = c;
        else if (text === 'CLASS' || text === 'TITLE' || text === 'TOPIC' || text === 'ITEM') classCol = c;
        else if (text.includes('TAB') || text.includes('DESC') || text.includes('CATEGORY')) descCol = c;
      }
      if (monthCol !== -1 && classCol !== -1) {
        headerRowIdx = r;
        break;
      }
      monthCol = -1;
      classCol = -1;
      descCol = -1;
    }

    if (headerRowIdx === -1) continue;

    let currentMonth: number | null = null;
    const sortCounters = new Map<number, number>();

    for (let r = headerRowIdx + 1; r < matrix.length; r++) {
      const row = matrix[r] ?? [];
      const rawMonth = String(row[monthCol] ?? '').trim();
      const rawClass = String(row[classCol] ?? '').trim();
      const rawDesc = descCol !== -1 ? String(row[descCol] ?? '').trim() : '';

      if (rawMonth) {
        const parsedM = parseMonthName(rawMonth);
        if (parsedM) {
          currentMonth = parsedM;
        } else {
          warnings.push(`Row ${r + 1}: Unrecognized month '${rawMonth}'.`);
        }
      }

      if (!rawClass || !currentMonth) continue;
      const cleanLabel = cleanOaatsClassLabel(rawClass);
      if (!cleanLabel) continue;

      const sortOrder = sortCounters.get(currentMonth) ?? 0;
      sortCounters.set(currentMonth, sortOrder + 1);

      items.push({
        monthValue: currentMonth,
        sortOrder,
        label: cleanLabel,
        tabDescription: rawDesc,
      });
    }

    if (items.length > 0) break;
  }

  const monthsCovered = FISCAL_YEAR_MONTHS.filter((m) => items.some((i) => i.monthValue === m));
  return { items, monthsCovered, warnings };
}

/**
 * Parses an OAATS syllabus PDF into monthly checklist items by recognizing month headings
 * and extracting subsequent class lines.
 */
export async function parseOaatsPdf(data: ArrayBuffer): Promise<OAATSImportPreview> {
  const { extractPdfTextLinesByPage } = await import('./pdfFlightExtractor');
  const { pagesLines } = await extractPdfTextLinesByPage(data);
  const allLines = pagesLines.flat();
  const warnings: string[] = [];
  const items: Array<Omit<OAATSChecklistItem, 'id' | 'isChecked'>> = [];

  let currentMonth: number | null = null;
  const sortCounters = new Map<number, number>();

  for (const rawLine of allLines) {
    const line = rawLine.trim();
    if (!line) continue;

    // Check if the line starts with or is a month name
    const upper = line.toUpperCase();
    if (upper === 'MONTH CLASS TAB DESCRIPTION' || upper.startsWith('MONTH ')) {
      continue;
    }

    const exactMonth = parseMonthName(line);
    if (exactMonth) {
      currentMonth = exactMonth;
      continue;
    }

    // Check if line begins with a full month name followed by class text
    let matchedPrefixMonth: number | null = null;
    let remainder = line;
    for (let m = 1; m <= 12; m++) {
      const fullName = MONTH_NAMES[m];
      const prefixRe = new RegExp(`^${fullName}\\b[:\\s-]+(.+)$`, 'i');
      const match = prefixRe.exec(line);
      if (match) {
        matchedPrefixMonth = m;
        remainder = match[1].trim();
        break;
      }
    }

    if (matchedPrefixMonth !== null) {
      currentMonth = matchedPrefixMonth;
    }

    if (!currentMonth) continue;

    // Split optional parenthesized trailing tab description or pipe/tab separator
    let label = remainder;
    let tabDescription = '';
    const pipeParts = remainder.split(/\s*\|\s*/);
    if (pipeParts.length >= 2) {
      label = pipeParts[0];
      tabDescription = pipeParts.slice(1).join(' - ');
    }

    const cleanLabel = cleanOaatsClassLabel(label);
    if (!cleanLabel) continue;

    const sortOrder = sortCounters.get(currentMonth) ?? 0;
    sortCounters.set(currentMonth, sortOrder + 1);

    items.push({
      monthValue: currentMonth,
      sortOrder,
      label: cleanLabel,
      tabDescription: tabDescription.trim(),
    });
  }

  const monthsCovered = FISCAL_YEAR_MONTHS.filter((m) => items.some((i) => i.monthValue === m));
  if (items.length === 0) {
    warnings.push('No monthly OAATS checklist items could be recognized in the PDF.');
  }
  return { items, monthsCovered, warnings };
}
