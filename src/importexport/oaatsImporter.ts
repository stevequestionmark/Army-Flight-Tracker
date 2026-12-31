import * as XLSX from 'xlsx';
import {
  FISCAL_YEAR_MONTHS,
  MONTH_NAMES,
  type OAATSChecklistItem,
} from '../domain/models/academics';
import { parseFlexibleDate, parseMonthName } from '../domain/services/dateUtils';
import type { ImportProgress } from './flightImportModels';
import type { PositionedPage, PositionedSpan } from './oaatsPdfExtractor';

export interface OAATSParsedItem extends Omit<OAATSChecklistItem, 'id' | 'isChecked'> {
  completionDate?: string | null;
  isChecked?: boolean;
}

export interface OAATSFlaggedItem {
  text: string;
  reason: string;
  monthValue?: number | null;
  pageNumber?: number;
}

export type OAATSLayoutType = 'CALENDAR_GRID' | 'TABLE' | 'SEQUENTIAL';

export interface OAATSImportPreview {
  items: OAATSParsedItem[];
  monthsCovered: number[];
  warnings: string[];
  flaggedItems: OAATSFlaggedItem[];
  sourceFormat?: 'EXCEL' | 'PDF_DIGITAL' | 'PDF_OCR';
  detectedLayout?: OAATSLayoutType;
  usedOcr?: boolean;
  appliedRotations?: number[];
  duplicateCountRemoved?: number;
  missingTabCount?: number;
}

const MONTH_NAME_MAP: Record<string, number> = {
  JAN: 1,
  JANUARY: 1,
  FEB: 2,
  FEBRUARY: 2,
  MAR: 3,
  MARCH: 3,
  APR: 4,
  APRIL: 4,
  MAY: 5,
  JUN: 6,
  JUNE: 6,
  JUL: 7,
  JULY: 7,
  AUG: 8,
  AUGUST: 8,
  SEP: 9,
  SEPT: 9,
  SEPTEMBER: 9,
  OCT: 10,
  OCTOBER: 10,
  NOV: 11,
  NOVEMBER: 11,
  DEC: 12,
  DECEMBER: 12,
};

const FULL_MONTH_ENTRIES: ReadonlyArray<{ name: string; value: number }> = MONTH_NAMES.slice(1).map(
  (name, idx) => ({ name, value: idx + 1 })
);

function damerauLevenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        val = Math.min(val, dp[i - 2][j - 2] + 1);
      }
      dp[i][j] = val;
    }
  }
  return dp[m][n];
}

function stripBorderPunctuation(raw: string): string {
  return raw
    .replace(/^[\s|[\]~`•*'"‘’“”.,:;()\-–—]+/, '')
    .replace(/[\s|[\]~`•'"‘’“”.,:;()\-–—]+$/, '')
    .trim();
}

/**
 * Recognizes month names from PDF/OCR text including abbreviations and common
 * spelling/OCR typos (e.g., "Feburary", "Febuary", "Sepember").
 * Never matches bare numeric tokens so hour values are not mistaken for months.
 */
export function parseOaatsMonthToken(raw: string): number | null {
  const cleaned = stripBorderPunctuation(raw).toUpperCase();
  if (!cleaned || !/^[A-Z]+$/.test(cleaned)) return null;

  const exact = MONTH_NAME_MAP[cleaned];
  if (exact) return exact;

  // Allow Damerau-Levenshtein <= 1 against full month names (length >= 5) to handle typos like "Feburary"
  if (cleaned.length >= 5) {
    let bestMonth: number | null = null;
    let bestDist = Infinity;
    let tie = false;

    for (const entry of FULL_MONTH_ENTRIES) {
      if (Math.abs(entry.name.length - cleaned.length) > 1) continue;
      const dist = damerauLevenshtein(cleaned, entry.name);
      if (dist < bestDist) {
        bestDist = dist;
        bestMonth = entry.value;
        tie = false;
      } else if (dist === bestDist) {
        tie = true;
      }
    }

    if (bestDist <= 1 && !tie && bestMonth !== null) {
      return bestMonth;
    }
  }

  return null;
}

/**
 * Cleans OCR border noise and removes numerical values enclosed in parentheses
 * from course names (e.g., "Class one (2.0)" -> "Class one", "Fort Pickett LAO (.5)" -> "Fort Pickett LAO"),
 * while preserving meaningful non-numeric parentheticals like "APR-39 (V)1/4" or "Safety (Initial)".
 */
export function cleanOaatsClassLabel(raw: string): string {
  let s = raw
    // Strip stray OCR border/grid glyphs at edges
    .replace(/^[\s|[\]~`•]+/, '')
    .replace(/[\s|[\]~`]+$/, '')
    // Strip unmatched leading quote/apostrophe artifacts from table corners
    .replace(/^[‘’'"“”]+(?=[A-Za-z0-9])/, '')
    // Strip bullet/numbering prefixes like "• ", "- ", "1. ", "2) "
    .replace(/^(?:[-–—•*]\s+|\d{1,2}[.)]\s+)/, '');

  // Remove standard parenthesized numerical values: (1.0), (2.5), (.5), (3), (1.0 hrs), (2 hours)
  s = s.replace(/\s*\(\s*(?:\d+(?:[.,]\d+)?|[.,]\d+)\s*(?:hrs?|hours?)?\s*\)\s*/gi, ' ');

  // Remove clipped/unclosed trailing parenthesized hour fragments from narrow PDF cells:
  // e.g., "Hazard Communications (1.0", "Hazard Communications (1.C", "Hazard Communications (1c", "Motor Veh and Traf. Safety (-", "Course ("
  s = s.replace(/\s*\(\s*(?:\d+(?:[.,][\da-z]*)?|[.,][\da-z]+|\d[a-z])?\s*(?:hrs?|hours?)?\s*[-–—]?\s*$/i, '');

  // Remove OCR-misread clipped trailing "(1.0" rendered as '“1.0' or '"1.0' at end of course name
  s = s.replace(/\s+[“"'‘]\s*\d+[.,]\d+\s*$/, '');

  // Clean trailing stray quotes/delimiters and normalize whitespace
  s = s
    .replace(/\s+/g, ' ')
    .replace(/[\s|[\]~`]+$/, '')
    .replace(/^[\s|[\]~`]+/, '')
    .trim();

  // Balance stray trailing unmatched closing quote/paren if introduced by OCR
  if (s.endsWith('"') && !s.slice(0, -1).includes('"')) {
    s = s.slice(0, -1).trim();
  }

  return s;
}

function cleanOaatsTabDescription(raw: string): string {
  let s = raw
    .replace(/^[\s|[\]~`]+/, '')
    .replace(/[\s|[\]~`]+$/, '')
    .replace(/^[‘’'"“”]+(?=[A-Za-z0-9*])/, '')
    .replace(/\s*~~+\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (s.endsWith('"') && !s.slice(0, -1).includes('"')) {
    s = s.slice(0, -1).trim();
  }

  return s;
}

function isPureBorderNoise(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return true;
  return /^[|[\]~`‘’“"'.,:;_\-–—*•()]+$/.test(trimmed);
}

function isHourSummaryText(text: string): boolean {
  const cleaned = text.trim();
  return /^(?:total[:\s]*)?(?:\d+(?:\.\d+)?|\.\d+)\s*(?:hrs?|hours?)$/i.test(cleaned);
}

function isBoilerplateOrFooterText(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed || isPureBorderNoise(trimmed) || isHourSummaryText(trimmed)) return true;

  const upper = trimmed.toUpperCase();
  if (
    /^https?:\/\//i.test(trimmed) ||
    /\bhttps?:\/\/\S+/i.test(trimmed) ||
    /\bwww\.\S+/i.test(trimmed) ||
    /DIGITALLY SIGNED/i.test(trimmed) ||
    /SIGNED BY/i.test(trimmed) ||
    /\bW\.C\.\d{6,}\b/i.test(trimmed) ||
    /\bPAGE\s+\d+(?:\s+OF\s+\d+)?\b/i.test(trimmed) ||
    /\bOAATS\s+CALENDAR\b/i.test(trimmed) ||
    /^FY\s*\d{2,4}\b.*\bOAATS\b/i.test(trimmed) ||
    /^(?:COL|LTC|MAJ|CPT|CW[2-5]|SGM|CSM),\s*AV\b/i.test(trimmed) ||
    /^(?:SAAO|AASF|CDR|COMMANDER|STANDARDIZATION OFFICER)$/.test(upper)
  ) {
    return true;
  }

  return false;
}

function isTableHeaderLabel(text: string): boolean {
  const upper = stripBorderPunctuation(text).toUpperCase().replace(/\s+/g, ' ');
  return (
    upper === 'MONTH' ||
    upper === 'CLASS' ||
    upper === 'CLASSES' ||
    upper === 'COURSE' ||
    upper === 'COURSES' ||
    upper === 'TOPIC' ||
    upper === 'TAB' ||
    upper === 'TAB DESCRIPTION' ||
    upper === 'DESCRIPTION' ||
    upper === 'CATEGORY' ||
    upper === 'DATE' ||
    upper === 'COMPLETED' ||
    upper === 'COMPLETION DATE' ||
    upper === 'STATUS' ||
    upper === 'HOURS'
  );
}

const INLINE_DATE_PATTERNS: readonly RegExp[] = [
  /(?:(?:completed|comp|date)\s*[:-]?\s*)?(\b\d{4}[-/]\d{1,2}[-/]\d{1,2}\b)/i,
  /(?:(?:completed|comp|date)\s*[:-]?\s*)?(\b\d{1,2}[\s/-](?:JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|SEPT|OCT|NOV|DEC)[A-Za-z]*[\s/-]\d{2,4}\b)/i,
  /(?:(?:completed|comp|date)\s*[:-]?\s*)?(\b\d{1,2}[/-]\d{1,2}[/-](?:\d{4}|\d{2})\b)/i,
];

function extractCompletionDate(raw: string): { completionDate: string | null; remainder: string } {
  for (const re of INLINE_DATE_PATTERNS) {
    const match = re.exec(raw);
    if (!match) continue;
    const parsed = parseFlexibleDate(match[1]);
    if (!parsed) continue;
    const remainder = `${raw.slice(0, match.index)} ${raw.slice(match.index + match[0].length)}`
      .replace(/\s+/g, ' ')
      .trim();
    return { completionDate: parsed, remainder };
  }
  return { completionDate: null, remainder: raw };
}

function getMonthFromIsoDate(isoDate: string | null): number | null {
  if (!isoDate) return null;
  const parts = isoDate.split('-');
  if (parts.length !== 3) return null;
  const m = Number(parts[1]);
  return Number.isInteger(m) && m >= 1 && m <= 12 ? m : null;
}

function median(values: readonly number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

interface VisualLine {
  y0: number;
  y1: number;
  cy: number;
  spans: PositionedSpan[];
  text: string;
}

function clusterSpansIntoLines(spans: readonly PositionedSpan[]): VisualLine[] {
  const usable = spans.filter((s) => !isPureBorderNoise(s.text));
  if (usable.length === 0) return [];

  const heights = usable.map((s) => Math.max(4, s.y1 - s.y0));
  const medHeight = median(heights) || 14;
  const yTol = Math.max(6, medHeight * 0.55);

  const sorted = [...usable].sort((a, b) => {
    const ca = (a.y0 + a.y1) / 2;
    const cb = (b.y0 + b.y1) / 2;
    if (Math.abs(ca - cb) > yTol) return ca - cb;
    return a.x0 - b.x0;
  });

  const groups: PositionedSpan[][] = [];
  for (const span of sorted) {
    const cy = (span.y0 + span.y1) / 2;
    let placed = false;
    for (let i = groups.length - 1; i >= Math.max(0, groups.length - 3); i--) {
      const grp = groups[i];
      const grpCy = grp.reduce((sum, s) => sum + (s.y0 + s.y1) / 2, 0) / grp.length;
      if (Math.abs(cy - grpCy) <= yTol) {
        grp.push(span);
        placed = true;
        break;
      }
    }
    if (!placed) {
      groups.push([span]);
    }
  }

  return groups
    .map((grp) => {
      const ordered = grp.sort((a, b) => a.x0 - b.x0);
      const y0 = Math.min(...ordered.map((s) => s.y0));
      const y1 = Math.max(...ordered.map((s) => s.y1));
      return {
        y0,
        y1,
        cy: (y0 + y1) / 2,
        spans: ordered,
        text: ordered.map((s) => s.text).join(' ').trim(),
      };
    })
    .sort((a, b) => a.cy - b.cy);
}

interface MonthHeaderAnchor {
  monthValue: number;
  x0: number;
  x1: number;
  cx: number;
}

interface MonthHeaderBand {
  lineIndex: number;
  y0: number;
  y1: number;
  cy: number;
  anchors: MonthHeaderAnchor[];
}

function detectMonthHeaderBands(lines: readonly VisualLine[]): MonthHeaderBand[] {
  const bands: MonthHeaderBand[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const anchors: MonthHeaderAnchor[] = [];
    const seenMonths = new Set<number>();
    let nonMonthWords = 0;

    for (const span of line.spans) {
      const m = parseOaatsMonthToken(span.text);
      if (m !== null && !seenMonths.has(m)) {
        seenMonths.add(m);
        anchors.push({
          monthValue: m,
          x0: span.x0,
          x1: span.x1,
          cx: (span.x0 + span.x1) / 2,
        });
      } else if (!isPureBorderNoise(span.text) && !isHourSummaryText(span.text)) {
        // Ignore short parenthesized hour tokens like "(4.0" or "hours)" on month header lines
        if (!/^\(?\d+(?:\.\d+)?\)?$/.test(span.text) && !/^(?:hrs?|hours?)\)?$/i.test(span.text)) {
          nonMonthWords += 1;
        }
      }
    }

    // A month header band has >= 2 distinct months on one horizontal row and mostly month tokens
    if (anchors.length >= 2 && nonMonthWords <= Math.max(1, Math.floor(anchors.length / 2))) {
      anchors.sort((a, b) => a.cx - b.cx);
      bands.push({
        lineIndex: i,
        y0: line.y0,
        y1: line.y1,
        cy: line.cy,
        anchors,
      });
    }
  }

  return bands;
}

type MarginRowRole = 'CLASS' | 'TAB' | 'UNKNOWN';

function classifyMarginRole(text: string): MarginRowRole {
  const upper = stripBorderPunctuation(text).toUpperCase();
  if (upper === 'CLASS' || upper === 'COURSE' || upper === 'TOPIC') return 'CLASS';
  if (upper === 'TAB' || upper === 'CATEGORY' || upper === 'DESC' || upper === 'DESCRIPTION') {
    return 'TAB';
  }
  return 'UNKNOWN';
}

interface ColumnInterval {
  monthValue: number;
  xStart: number;
  xEnd: number;
}

function refineBoundaryAtValley(
  initialX: number,
  searchHalfWidth: number,
  spans: readonly PositionedSpan[]
): number {
  const lo = Math.floor(initialX - searchHalfWidth);
  const hi = Math.ceil(initialX + searchHalfWidth);
  if (hi <= lo) return initialX;

  let minOverlap = Infinity;
  const bestXs: number[] = [];

  for (let x = lo; x <= hi; x += 2) {
    let overlap = 0;
    for (const s of spans) {
      if (s.x0 < x && s.x1 > x) {
        overlap += 1;
      }
    }
    if (overlap < minOverlap) {
      minOverlap = overlap;
      bestXs.length = 0;
      bestXs.push(x);
    } else if (overlap === minOverlap) {
      bestXs.push(x);
    }
  }

  if (bestXs.length === 0) return initialX;

  // Pick the contiguous run of bestXs closest to initialX and take its midpoint
  let bestRunCenter = initialX;
  let bestRunDist = Infinity;
  let runStart = bestXs[0];
  let prev = bestXs[0];

  for (let i = 1; i <= bestXs.length; i++) {
    const curr = bestXs[i];
    if (i === bestXs.length || curr - prev > 4) {
      const center = (runStart + prev) / 2;
      const dist = Math.abs(center - initialX);
      if (dist < bestRunDist) {
        bestRunDist = dist;
        bestRunCenter = center;
      }
      if (i < bestXs.length) {
        runStart = curr;
      }
    }
    prev = curr;
  }

  return bestRunCenter;
}

function computeCalendarColumns(
  anchors: readonly MonthHeaderAnchor[],
  contentSpans: readonly PositionedSpan[],
  pageWidth: number,
  marginRightX: number
): ColumnInterval[] {
  const k = anchors.length;
  const centerDiffs: number[] = [];
  for (let i = 0; i < k - 1; i++) {
    centerDiffs.push(anchors[i + 1].cx - anchors[i].cx);
  }
  const colW = centerDiffs.length > 0 ? median(centerDiffs) : pageWidth / Math.max(1, k);
  const leftPad = Math.min(14, colW * 0.05);

  // Candidate A: Left-aligned headers (like Calendar 1)
  const leftAlignedBounds: number[] = [Math.max(marginRightX, anchors[0].x0 - leftPad)];
  for (let i = 1; i < k; i++) {
    leftAlignedBounds.push(anchors[i].x0 - leftPad);
  }
  leftAlignedBounds.push(pageWidth + 50);

  // Candidate B: Centered headers (like Calendar 2)
  const centeredBounds: number[] = [
    Math.max(marginRightX, anchors[0].cx - colW * 0.52),
  ];
  for (let i = 0; i < k - 1; i++) {
    centeredBounds.push((anchors[i].cx + anchors[i + 1].cx) / 2);
  }
  centeredBounds.push(pageWidth + 50);

  const scoreBounds = (bounds: readonly number[]): number => {
    let penalty = 0;
    for (const s of contentSpans) {
      if (s.x0 < bounds[0] - 8) {
        penalty += 5;
      }
      for (let i = 1; i < bounds.length - 1; i++) {
        const b = bounds[i];
        if (s.x0 < b - 3 && s.x1 > b + 3) {
          penalty += 3;
        }
      }
    }
    return penalty;
  };

  const leftScore = scoreBounds(leftAlignedBounds);
  const centerScore = scoreBounds(centeredBounds);
  const chosen = leftScore <= centerScore ? [...leftAlignedBounds] : [...centeredBounds];

  // Refine each internal column boundary using horizontal whitespace valleys
  for (let i = 1; i < k; i++) {
    const refined = refineBoundaryAtValley(chosen[i], colW * 0.14, contentSpans);
    if (refined > chosen[i - 1] + colW * 0.4 && refined < chosen[i + 1] - colW * 0.4) {
      chosen[i] = refined;
    }
  }

  return anchors.map((anchor, i) => ({
    monthValue: anchor.monthValue,
    xStart: chosen[i],
    xEnd: chosen[i + 1],
  }));
}

function assignSpanToColumn(span: PositionedSpan, cols: readonly ColumnInterval[]): number {
  const cx = (span.x0 + span.x1) / 2;
  for (let i = 0; i < cols.length; i++) {
    if (cx >= cols[i].xStart && cx < cols[i].xEnd) {
      return i;
    }
  }
  // Handle slight clipping at left/right edge
  if (cx < cols[0].xStart && span.x1 > cols[0].xStart) return 0;
  if (cx >= cols[cols.length - 1].xEnd) return cols.length - 1;
  return -1;
}

function isLineAllHourSummaries(lineSpans: readonly PositionedSpan[]): boolean {
  if (lineSpans.length === 0) return false;
  let hourTokens = 0;
  for (const s of lineSpans) {
    if (/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(s.text) || /^(?:hrs?|hours?)$/i.test(s.text)) {
      hourTokens += 1;
    } else if (!isPureBorderNoise(s.text)) {
      return false;
    }
  }
  return hourTokens > 0;
}

function parseCalendarGridPage(
  page: PositionedPage,
  lines: readonly VisualLine[],
  bands: readonly MonthHeaderBand[]
): { items: OAATSParsedItem[]; flaggedItems: OAATSFlaggedItem[] } {
  const items: OAATSParsedItem[] = [];
  const flaggedItems: OAATSFlaggedItem[] = [];

  for (let bIdx = 0; bIdx < bands.length; bIdx++) {
    const band = bands[bIdx];
    const nextBandStart = bIdx + 1 < bands.length ? bands[bIdx + 1].lineIndex : lines.length;
    const rawBandLines = lines.slice(band.lineIndex + 1, nextBandStart);

    // Cut off at footer / URL / digital signature lines
    const bandLines: VisualLine[] = [];
    for (const line of rawBandLines) {
      if (
        /\bhttps?:\/\//i.test(line.text) ||
        /DIGITALLY SIGNED/i.test(line.text) ||
        /\bW\.C\.\d{6,}\b/i.test(line.text)
      ) {
        break;
      }
      if (isLineAllHourSummaries(line.spans)) {
        continue;
      }
      bandLines.push(line);
    }

    if (bandLines.length === 0) continue;

    // Detect optional left-margin row role column (e.g., "Class" / "Tab" on the far left)
    const firstAnchorX = band.anchors[0].x0;
    const marginCandidateRoles = bandLines.map((line) => {
      const firstSpan = line.spans[0];
      if (!firstSpan) return { role: 'UNKNOWN' as MarginRowRole, span: null as PositionedSpan | null };
      const role = classifyMarginRole(firstSpan.text);
      if (role !== 'UNKNOWN' && firstSpan.x1 < firstAnchorX) {
        return { role, span: firstSpan };
      }
      return { role: 'UNKNOWN' as MarginRowRole, span: null };
    });

    const explicitRoleCount = marginCandidateRoles.filter((r) => r.role !== 'UNKNOWN').length;
    const hasExplicitMarginRoles = explicitRoleCount >= 2;
    const marginRightX = hasExplicitMarginRoles
      ? Math.max(
          0,
          ...marginCandidateRoles
            .filter((r) => r.span !== null)
            .map((r) => (r.span ? r.span.x1 + 6 : 0))
        )
      : 0;

    // Trim any trailing non-role footer lines well below the last explicit CLASS/TAB row
    let activeLineCount = bandLines.length;
    if (hasExplicitMarginRoles) {
      let lastRoleIdx = -1;
      for (let i = marginCandidateRoles.length - 1; i >= 0; i--) {
        if (marginCandidateRoles[i].role !== 'UNKNOWN') {
          lastRoleIdx = i;
          break;
        }
      }
      if (lastRoleIdx !== -1) {
        activeLineCount = lastRoleIdx + 1;
      }
    }

    const activeRows = bandLines.slice(0, activeLineCount).map((line, idx) => {
      const marginInfo = hasExplicitMarginRoles ? marginCandidateRoles[idx] : { role: 'UNKNOWN' as MarginRowRole, span: null };
      const contentSpans = hasExplicitMarginRoles
        ? line.spans.filter((s) => s.x0 >= marginRightX - 2)
        : line.spans;
      return {
        y0: line.y0,
        y1: line.y1,
        cy: line.cy,
        role: marginInfo.role,
        spans: contentSpans,
      };
    });

    const allContentSpans = activeRows.flatMap((r) => r.spans);
    if (allContentSpans.length === 0) continue;

    const cols = computeCalendarColumns(band.anchors, allContentSpans, page.width, marginRightX);

    const rowCellsByRow: string[][] = activeRows.map((row) => {
      const perCol: PositionedSpan[][] = cols.map(() => []);
      for (const span of row.spans) {
        const colIdx = assignSpanToColumn(span, cols);
        if (colIdx >= 0) {
          perCol[colIdx].push(span);
        }
      }
      return perCol.map((cellSpans) =>
        cellSpans
          .sort((a, b) => a.x0 - b.x0)
          .map((s) => s.text)
          .join(' ')
          .trim()
      );
    });

    if (hasExplicitMarginRoles) {
      // Pair each CLASS row with the immediately following TAB row
      let r = 0;
      while (r < activeRows.length) {
        const row = activeRows[r];
        if (row.role === 'CLASS') {
          const nextRow = r + 1 < activeRows.length ? activeRows[r + 1] : null;
          const hasPairedTab = nextRow !== null && nextRow.role === 'TAB';
          const classCells = rowCellsByRow[r];
          const tabCells = hasPairedTab ? rowCellsByRow[r + 1] : cols.map(() => '');

          for (let c = 0; c < cols.length; c++) {
            const rawClass = classCells[c];
            const rawTab = tabCells[c];
            if (!rawClass && !rawTab) continue;

            const classDate = extractCompletionDate(rawClass);
            const tabDate = extractCompletionDate(rawTab);
            const completionDate = classDate.completionDate ?? tabDate.completionDate;
            const cleanedLabel = cleanOaatsClassLabel(classDate.remainder);
            const cleanedTab = cleanOaatsTabDescription(tabDate.remainder);

            if (cleanedLabel && !isBoilerplateOrFooterText(cleanedLabel) && !isTableHeaderLabel(cleanedLabel)) {
              items.push({
                monthValue: cols[c].monthValue,
                sortOrder: 0,
                label: cleanedLabel,
                tabDescription: isBoilerplateOrFooterText(cleanedTab) ? '' : cleanedTab,
                completionDate,
                isChecked: Boolean(completionDate),
              });
            } else if (cleanedTab && !isBoilerplateOrFooterText(cleanedTab)) {
              flaggedItems.push({
                text: cleanedTab,
                reason: `Found Tab description without a course name in ${MONTH_NAMES[cols[c].monthValue]}.`,
                monthValue: cols[c].monthValue,
                pageNumber: page.pageNumber,
              });
            }
          }

          r += hasPairedTab ? 2 : 1;
        } else {
          r += 1;
        }
      }
    } else {
      // No explicit margin labels: inspect each column independently (supports both 1-line-per-course
      // grids like Calendar 1 and 2-line Class/Tab grids without margin labels).
      for (let c = 0; c < cols.length; c++) {
        const colEntries: Array<{ cy: number; text: string }> = [];
        for (let r = 0; r < activeRows.length; r++) {
          const text = rowCellsByRow[r][c];
          if (text && !isBoilerplateOrFooterText(text) && !isTableHeaderLabel(text)) {
            colEntries.push({ cy: activeRows[r].cy, text });
          }
        }

        if (colEntries.length === 0) continue;

        // Detect rhythmic 2-line Class/Tab cell pairs (small intra-cell gap, large inter-cell gap)
        let isPairedTwoLineColumn = false;
        if (colEntries.length >= 2 && colEntries.length % 2 === 0) {
          const intraGaps: number[] = [];
          const interGaps: number[] = [];
          let evenHasHours = 0;
          let oddHasHours = 0;
          const hourTagRe = /\(\s*(?:\d+(?:\.\d+)?|\.\d+)\s*(?:hrs?|hours?)?\s*\)/i;

          for (let i = 0; i < colEntries.length; i += 2) {
            intraGaps.push(colEntries[i + 1].cy - colEntries[i].cy);
            if (i + 2 < colEntries.length) {
              interGaps.push(colEntries[i + 2].cy - colEntries[i + 1].cy);
            }
            if (hourTagRe.test(colEntries[i].text)) evenHasHours += 1;
            if (hourTagRe.test(colEntries[i + 1].text)) oddHasHours += 1;
          }

          const medIntra = median(intraGaps);
          const medInter = median(interGaps);
          if (
            evenHasHours > 0 &&
            oddHasHours === 0 &&
            (interGaps.length === 0 || (medInter > 0 && medIntra < medInter * 0.72))
          ) {
            isPairedTwoLineColumn = true;
          }
        }

        if (isPairedTwoLineColumn) {
          for (let i = 0; i < colEntries.length; i += 2) {
            const classDate = extractCompletionDate(colEntries[i].text);
            const tabDate = extractCompletionDate(colEntries[i + 1].text);
            const completionDate = classDate.completionDate ?? tabDate.completionDate;
            const label = cleanOaatsClassLabel(classDate.remainder);
            const tabDescription = cleanOaatsTabDescription(tabDate.remainder);
            if (label && !isBoilerplateOrFooterText(label)) {
              items.push({
                monthValue: cols[c].monthValue,
                sortOrder: 0,
                label,
                tabDescription,
                completionDate,
                isChecked: Boolean(completionDate),
              });
            }
          }
        } else {
          for (const entry of colEntries) {
            const { completionDate, remainder } = extractCompletionDate(entry.text);
            const pipeParts = remainder.split(/\s*\|\s*/);
            const rawLabel = pipeParts[0];
            const rawTab = pipeParts.length >= 2 ? pipeParts.slice(1).join(' - ') : '';
            const label = cleanOaatsClassLabel(rawLabel);
            const tabDescription = cleanOaatsTabDescription(rawTab);

            if (label && !isBoilerplateOrFooterText(label)) {
              items.push({
                monthValue: cols[c].monthValue,
                sortOrder: 0,
                label,
                tabDescription,
                completionDate,
                isChecked: Boolean(completionDate),
              });
            }
          }
        }
      }
    }
  }

  return { items, flaggedItems };
}

interface TableColumnSpec {
  role: 'MONTH' | 'CLASS' | 'TAB' | 'DATE' | 'UNKNOWN';
  xStart: number;
  xEnd: number;
}

function detectTableHeaderRow(lines: readonly VisualLine[]): number {
  for (let i = 0; i < Math.min(lines.length, 15); i++) {
    const upper = lines[i].text.toUpperCase();
    const hasMonth = /\bMONTH\b/.test(upper);
    const hasClass = /\bCLASS\b|\bCOURSE\b|\bTOPIC\b|\bTITLE\b|\bITEM\b/.test(upper);
    if (hasMonth && hasClass) {
      return i;
    }
  }
  return -1;
}

function isTabularListCandidate(lines: readonly VisualLine[], headerRowIdx: number): boolean {
  if (headerRowIdx !== -1) return true;
  // Also recognize headerless tables where >= 2 rows start with a month token followed by a large X gap
  let monthPrefixedRows = 0;
  for (const line of lines) {
    if (line.spans.length < 2) continue;
    if (parseOaatsMonthToken(line.spans[0].text) !== null) {
      const gap = line.spans[1].x0 - line.spans[0].x1;
      if (gap >= 14) {
        monthPrefixedRows += 1;
      }
    }
  }
  return monthPrefixedRows >= 2;
}

/**
 * Finds major horizontal column split coordinates by projecting all data-row spans onto X
 * and identifying zero/near-zero coverage whitespace valleys significantly wider than normal word spaces.
 */
function findTableColumnSplits(
  dataLines: readonly VisualLine[],
  pageWidth: number
): number[] {
  const allSpans = dataLines.flatMap((l) => l.spans);
  if (allSpans.length === 0) return [];

  // Estimate normal intra-column word spacing
  const wordGaps: number[] = [];
  for (const line of dataLines) {
    for (let i = 0; i < line.spans.length - 1; i++) {
      const g = line.spans[i + 1].x0 - line.spans[i].x1;
      if (g > 0 && g < pageWidth * 0.15) {
        wordGaps.push(g);
      }
    }
  }
  const medWordGap = median(wordGaps) || 8;
  const minValleyWidth = Math.max(20, medWordGap * 2.2);

  const minX = Math.floor(Math.min(...allSpans.map((s) => s.x0)));
  const maxX = Math.ceil(Math.max(...allSpans.map((s) => s.x1)));
  if (maxX <= minX) return [];

  const binSize = 2;
  const binCount = Math.ceil((maxX - minX) / binSize) + 1;
  const coverage = new Int32Array(binCount);

  for (const s of allSpans) {
    const b0 = Math.max(0, Math.floor((s.x0 - minX) / binSize));
    const b1 = Math.min(binCount - 1, Math.ceil((s.x1 - minX) / binSize));
    for (let b = b0; b <= b1; b++) {
      coverage[b] += 1;
    }
  }

  // Allow at most 1 stray overlapping row (<= 5% of rows) to tolerate occasional long class names
  const valleyMaxCov = Math.max(0, Math.floor(dataLines.length * 0.04));
  const splits: number[] = [];

  let b = 0;
  while (b < binCount) {
    if (coverage[b] <= valleyMaxCov) {
      let end = b;
      while (end < binCount && coverage[end] <= valleyMaxCov) end++;
      const valleyStartX = minX + b * binSize;
      const valleyEndX = minX + end * binSize;
      const valleyW = valleyEndX - valleyStartX;
      // Ignore outer margins; keep internal valleys wider than minValleyWidth
      if (b > 0 && end < binCount && valleyW >= minValleyWidth) {
        splits.push((valleyStartX + valleyEndX) / 2);
      }
      b = end;
    } else {
      b++;
    }
  }

  return splits;
}

function parseTablePage(
  page: PositionedPage,
  lines: readonly VisualLine[],
  headerRowIdx: number
): { items: OAATSParsedItem[]; flaggedItems: OAATSFlaggedItem[] } {
  const items: OAATSParsedItem[] = [];
  const flaggedItems: OAATSFlaggedItem[] = [];

  const headerLine = headerRowIdx !== -1 ? lines[headerRowIdx] : null;
  const rawDataLines = headerRowIdx !== -1 ? lines.slice(headerRowIdx + 1) : lines;
  const dataLines = rawDataLines.filter((l) => !isBoilerplateOrFooterText(l.text));

  if (dataLines.length === 0) return { items, flaggedItems };

  const splits = findTableColumnSplits(dataLines, page.width);
  const boundaries = [-Infinity, ...splits, Infinity];
  const colCount = boundaries.length - 1;

  // Group header text per detected column interval to identify column roles
  const headerColTexts: string[] = Array.from({ length: colCount }, () => '');
  if (headerLine) {
    for (const span of headerLine.spans) {
      const cx = (span.x0 + span.x1) / 2;
      for (let c = 0; c < colCount; c++) {
        if (cx >= boundaries[c] && cx < boundaries[c + 1]) {
          headerColTexts[c] = headerColTexts[c] ? `${headerColTexts[c]} ${span.text}` : span.text;
          break;
        }
      }
    }
  }

  const cols: TableColumnSpec[] = Array.from({ length: colCount }, (_, c) => {
    const h = headerColTexts[c].toUpperCase();
    let role: TableColumnSpec['role'] = 'UNKNOWN';
    if (/\bMONTH\b/.test(h)) role = 'MONTH';
    else if (/\bCLASS\b|\bCOURSE\b|\bTOPIC\b|\bTITLE\b|\bITEM\b/.test(h)) role = 'CLASS';
    else if (/\bTAB\b|\bDESC|\bCATEGORY\b/.test(h)) role = 'TAB';
    else if (/\bDATE\b|\bCOMP/.test(h)) role = 'DATE';
    return { role, xStart: boundaries[c], xEnd: boundaries[c + 1] };
  });

  // If header roles were absent or incomplete, infer roles from data content
  const sampleCells: string[][] = dataLines.map((line) => {
    const rowCols: PositionedSpan[][] = Array.from({ length: colCount }, () => []);
    for (const span of line.spans) {
      const cx = (span.x0 + span.x1) / 2;
      for (let c = 0; c < colCount; c++) {
        if (cx >= cols[c].xStart && cx < cols[c].xEnd) {
          rowCols[c].push(span);
          break;
        }
      }
    }
    return rowCols.map((spans) =>
      spans
        .sort((a, b) => a.x0 - b.x0)
        .map((s) => s.text)
        .join(' ')
        .trim()
    );
  });

  if (!cols.some((c) => c.role === 'MONTH')) {
    let bestMonthCol = -1;
    let bestMonthHits = 0;
    for (let c = 0; c < colCount; c++) {
      const hits = sampleCells.filter((row) => parseOaatsMonthToken(row[c]) !== null).length;
      if (hits > bestMonthHits) {
        bestMonthHits = hits;
        bestMonthCol = c;
      }
    }
    if (bestMonthCol !== -1 && bestMonthHits >= 1) {
      cols[bestMonthCol].role = 'MONTH';
    }
  }

  if (!cols.some((c) => c.role === 'DATE')) {
    for (let c = 0; c < colCount; c++) {
      if (cols[c].role !== 'UNKNOWN') continue;
      const nonEmpty = sampleCells.map((r) => r[c]).filter(Boolean);
      if (nonEmpty.length === 0) continue;
      const dateHits = nonEmpty.filter((v) => extractCompletionDate(v).completionDate !== null).length;
      if (dateHits >= Math.max(1, Math.ceil(nonEmpty.length * 0.6))) {
        cols[c].role = 'DATE';
      }
    }
  }

  if (!cols.some((c) => c.role === 'CLASS')) {
    const unknownIdx = cols.findIndex((c) => c.role === 'UNKNOWN');
    if (unknownIdx !== -1) cols[unknownIdx].role = 'CLASS';
  }

  if (!cols.some((c) => c.role === 'TAB')) {
    const unknownIdx = cols.findIndex((c) => c.role === 'UNKNOWN');
    if (unknownIdx !== -1) cols[unknownIdx].role = 'TAB';
  }

  const monthIdx = cols.findIndex((c) => c.role === 'MONTH');
  const classIdx = cols.findIndex((c) => c.role === 'CLASS');
  const tabIdx = cols.findIndex((c) => c.role === 'TAB');
  const dateIdx = cols.findIndex((c) => c.role === 'DATE');

  let currentMonth: number | null = null;

  for (let r = 0; r < sampleCells.length; r++) {
    const row = sampleCells[r];
    const rawMonth = monthIdx !== -1 ? row[monthIdx] : '';
    const rawClass = classIdx !== -1 ? row[classIdx] : '';
    const rawTab = tabIdx !== -1 ? row[tabIdx] : '';
    const rawDate = dateIdx !== -1 ? row[dateIdx] : '';

    if (rawMonth) {
      const parsedMonth = parseOaatsMonthToken(rawMonth);
      if (parsedMonth !== null) {
        currentMonth = parsedMonth;
      } else if (!isTableHeaderLabel(rawMonth) && !isBoilerplateOrFooterText(rawMonth)) {
        // Sometimes an OCR or digital table merges "October Bloodborne..." in col 0
        const firstWord = rawMonth.split(/\s+/)[0];
        const leadingMonth = parseOaatsMonthToken(firstWord);
        if (leadingMonth !== null) {
          currentMonth = leadingMonth;
        }
      }
    }

    const explicitDate = extractCompletionDate(rawDate).completionDate;
    const classDate = extractCompletionDate(rawClass);
    const tabDate = extractCompletionDate(rawTab);
    const completionDate = explicitDate ?? classDate.completionDate ?? tabDate.completionDate;

    const label = cleanOaatsClassLabel(classDate.remainder);
    const tabDescription = cleanOaatsTabDescription(tabDate.remainder);

    if (!label || isTableHeaderLabel(label) || isBoilerplateOrFooterText(label)) {
      continue;
    }

    const resolvedMonth = currentMonth ?? getMonthFromIsoDate(completionDate);
    if (resolvedMonth === null) {
      flaggedItems.push({
        text: rawTab ? `${label} (${tabDescription})` : label,
        reason: 'Could not determine which month this course belongs to.',
        monthValue: null,
        pageNumber: page.pageNumber,
      });
      continue;
    }

    items.push({
      monthValue: resolvedMonth,
      sortOrder: 0,
      label,
      tabDescription,
      completionDate,
      isChecked: Boolean(completionDate),
    });
  }

  return { items, flaggedItems };
}

/**
 * Fallback sequential parser for line-by-line OAATS lists (e.g., month headings
 * followed by course lines, "Month: Course | Tab", optional completion dates).
 */
export function parseOaatsTextLines(
  lines: readonly string[],
  pageNumber?: number
): { items: OAATSParsedItem[]; flaggedItems: OAATSFlaggedItem[] } {
  const items: OAATSParsedItem[] = [];
  const flaggedItems: OAATSFlaggedItem[] = [];
  let currentMonth: number | null = null;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || isBoilerplateOrFooterText(line)) continue;

    const upper = line.toUpperCase();
    if (
      upper === 'MONTH CLASS TAB DESCRIPTION' ||
      (upper.startsWith('MONTH ') && /\bCLASS\b|\bCOURSE\b/.test(upper))
    ) {
      continue;
    }

    // Standalone month heading (with optional trailing hours summary like "October - 4.0 hours")
    const strippedHoursHeading = line
      .replace(/\s*[-–—:(]?\s*(?:\d+(?:\.\d+)?|\.\d+)\s*(?:hrs?|hours?)\)?\s*$/i, '')
      .trim();
    const exactMonth = parseOaatsMonthToken(strippedHoursHeading);
    if (exactMonth !== null) {
      currentMonth = exactMonth;
      continue;
    }

    // Line beginning with a month token followed by course text
    let remainder = line;
    const firstSpaceIdx = line.search(/[\s:\-–—]/);
    if (firstSpaceIdx > 0) {
      const leadToken = line.slice(0, firstSpaceIdx);
      const leadMonth = parseOaatsMonthToken(leadToken);
      if (leadMonth !== null) {
        currentMonth = leadMonth;
        remainder = line.slice(firstSpaceIdx).replace(/^[\s:\-–—]+/, '').trim();
      }
    }

    if (!remainder || isBoilerplateOrFooterText(remainder) || isTableHeaderLabel(remainder)) {
      continue;
    }

    const { completionDate, remainder: noDate } = extractCompletionDate(remainder);
    const resolvedMonth = currentMonth ?? getMonthFromIsoDate(completionDate);

    // Split Class vs Tab using explicit separators ("|", "\t", or " — " / " - " when clear)
    let rawLabel = noDate;
    let rawTab = '';
    const pipeParts = noDate.split(/\s*\|\s*/);
    if (pipeParts.length >= 2) {
      rawLabel = pipeParts[0];
      rawTab = pipeParts.slice(1).join(' - ');
    } else if (noDate.includes('\t')) {
      const tabParts = noDate.split(/\t+/).filter(Boolean);
      rawLabel = tabParts[0] ?? '';
      rawTab = tabParts.slice(1).join(' - ');
    } else {
      // If a parenthesized hours value sits in the middle followed by Tab text:
      // e.g. "Bloodborne Pathogens (1.0) Safety-29 CFR & 1910"
      const splitAfterHours = /^(.+?\(\s*(?:\d+(?:[.,]\d+)?|[.,]\d+)\s*(?:hrs?|hours?)?\s*\))\s+(.+)$/i.exec(
        noDate
      );
      if (splitAfterHours) {
        rawLabel = splitAfterHours[1];
        rawTab = splitAfterHours[2];
      }
    }

    const label = cleanOaatsClassLabel(rawLabel);
    const tabDescription = cleanOaatsTabDescription(rawTab);

    if (!label || isBoilerplateOrFooterText(label) || isTableHeaderLabel(label)) {
      continue;
    }

    if (resolvedMonth === null) {
      flaggedItems.push({
        text: rawLine,
        reason: 'Could not determine which month this course belongs to.',
        monthValue: null,
        pageNumber,
      });
      continue;
    }

    items.push({
      monthValue: resolvedMonth,
      sortOrder: 0,
      label,
      tabDescription,
      completionDate,
      isChecked: Boolean(completionDate),
    });
  }

  return { items, flaggedItems };
}

function finalizeOaatsPreview(
  rawItems: readonly OAATSParsedItem[],
  flaggedItems: readonly OAATSFlaggedItem[],
  warnings: string[],
  meta: Pick<
    OAATSImportPreview,
    'sourceFormat' | 'detectedLayout' | 'usedOcr' | 'appliedRotations'
  >
): OAATSImportPreview {
  const deduped: OAATSParsedItem[] = [];
  const seenKeyToIndex = new Map<string, number>();
  let duplicateCountRemoved = 0;

  for (const item of rawItems) {
    const cleanLabel = item.label.trim();
    if (!cleanLabel) continue;
    const key = `${item.monthValue}::${cleanLabel.toLowerCase()}`;
    const existingIdx = seenKeyToIndex.get(key);
    if (existingIdx !== undefined) {
      duplicateCountRemoved += 1;
      // Merge richer missing fields if the duplicate provided them
      const existing = deduped[existingIdx];
      if (!existing.tabDescription && item.tabDescription) {
        existing.tabDescription = item.tabDescription;
      }
      if (!existing.completionDate && item.completionDate) {
        existing.completionDate = item.completionDate;
        existing.isChecked = true;
      }
      continue;
    }

    seenKeyToIndex.set(key, deduped.length);
    deduped.push({
      ...item,
      label: cleanLabel,
      tabDescription: item.tabDescription.trim(),
    });
  }

  // Sort items in Army FY order (Oct..Sep) while preserving relative order within each month
  const fyOrder = new Map<number, number>(FISCAL_YEAR_MONTHS.map((m, i) => [m, i]));
  const grouped = new Map<number, OAATSParsedItem[]>();
  for (const item of deduped) {
    const list = grouped.get(item.monthValue) ?? [];
    list.push(item);
    grouped.set(item.monthValue, list);
  }

  const orderedItems: OAATSParsedItem[] = [];
  for (const month of FISCAL_YEAR_MONTHS) {
    const monthItems = grouped.get(month) ?? [];
    monthItems.forEach((item, idx) => {
      orderedItems.push({ ...item, sortOrder: idx });
    });
  }

  // Safety net in case any month wasn't in FISCAL_YEAR_MONTHS (shouldn't happen for 1..12)
  for (const [month, monthItems] of grouped.entries()) {
    if (!fyOrder.has(month)) {
      monthItems.forEach((item, idx) => {
        orderedItems.push({ ...item, sortOrder: idx });
      });
    }
  }

  const monthsCovered = FISCAL_YEAR_MONTHS.filter((m) =>
    orderedItems.some((i) => i.monthValue === m)
  );
  const missingTabCount = orderedItems.filter((i) => !i.tabDescription).length;

  if (duplicateCountRemoved > 0) {
    warnings.push(
      `Skipped ${duplicateCountRemoved} duplicate course ${duplicateCountRemoved === 1 ? 'entry' : 'entries'} within the same month.`
    );
  }
  if (orderedItems.length > 0 && missingTabCount === orderedItems.length) {
    warnings.push(
      'No Tab descriptions were listed in this document. All courses will be imported with blank Tab fields.'
    );
  } else if (missingTabCount > 0) {
    warnings.push(
      `${missingTabCount} course${missingTabCount === 1 ? '' : 's'} had no Tab description and will be imported with a blank Tab field.`
    );
  }
  if (orderedItems.length === 0) {
    warnings.push('No monthly OAATS checklist items could be recognized in the document.');
  }

  return {
    items: orderedItems,
    monthsCovered,
    warnings,
    flaggedItems: [...flaggedItems],
    duplicateCountRemoved,
    missingTabCount,
    ...meta,
  };
}

/**
 * Pure, layout-aware 2D parser for positioned PDF spans (works identically for
 * digital selectable PDF text and offline OCR word bounding boxes).
 */
export function parseOaatsPositionedPages(
  pages: readonly PositionedPage[],
  meta: Pick<OAATSImportPreview, 'sourceFormat' | 'usedOcr'> = {}
): OAATSImportPreview {
  const allItems: OAATSParsedItem[] = [];
  const allFlagged: OAATSFlaggedItem[] = [];
  const warnings: string[] = [];
  const appliedRotations: number[] = [];
  let detectedLayout: OAATSLayoutType | undefined;

  for (const page of pages) {
    if (page.rotationApplied && page.rotationApplied !== 0) {
      appliedRotations.push(page.rotationApplied);
    }

    const lines = clusterSpansIntoLines(page.spans);
    if (lines.length === 0) continue;

    const calendarBands = detectMonthHeaderBands(lines);
    if (calendarBands.length > 0) {
      detectedLayout = detectedLayout ?? 'CALENDAR_GRID';
      const parsed = parseCalendarGridPage(page, lines, calendarBands);
      allItems.push(...parsed.items);
      allFlagged.push(...parsed.flaggedItems);
      continue;
    }

    const tableHeaderIdx = detectTableHeaderRow(lines);
    if (isTabularListCandidate(lines, tableHeaderIdx)) {
      detectedLayout = detectedLayout ?? 'TABLE';
      const parsed = parseTablePage(page, lines, tableHeaderIdx);
      allItems.push(...parsed.items);
      allFlagged.push(...parsed.flaggedItems);
      continue;
    }

    detectedLayout = detectedLayout ?? 'SEQUENTIAL';
    const parsed = parseOaatsTextLines(
      lines.map((l) => l.text),
      page.pageNumber
    );
    allItems.push(...parsed.items);
    allFlagged.push(...parsed.flaggedItems);
  }

  return finalizeOaatsPreview(allItems, allFlagged, warnings, {
    ...meta,
    detectedLayout,
    appliedRotations: appliedRotations.length > 0 ? appliedRotations : undefined,
  });
}

function countDistinctMonthsInSpans(spans: readonly PositionedSpan[]): number {
  const months = new Set<number>();
  for (const s of spans) {
    const m = parseOaatsMonthToken(s.text);
    if (m !== null) months.add(m);
  }
  return months.size;
}

/**
 * Parses an OAATS syllabus Excel workbook (.xlsx / .xlsm) with columns:
 *   Month | Class | [Tab Description] | [Date]
 */
export function parseOaatsExcel(data: ArrayBuffer): OAATSImportPreview {
  const workbook = XLSX.read(data, { type: 'array', bookVBA: false });
  const warnings: string[] = [];
  const flaggedItems: OAATSFlaggedItem[] = [];
  const items: OAATSParsedItem[] = [];

  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) continue;
    const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '' });

    let headerRowIdx = -1;
    let monthCol = -1;
    let classCol = -1;
    let descCol = -1;
    let dateCol = -1;

    for (let r = 0; r < Math.min(matrix.length, 25); r++) {
      const row = matrix[r] ?? [];
      for (let c = 0; c < row.length; c++) {
        const text = String(row[c] ?? '').trim().toUpperCase();
        if (text === 'MONTH') monthCol = c;
        else if (
          text === 'CLASS' ||
          text === 'COURSE' ||
          text === 'TITLE' ||
          text === 'TOPIC' ||
          text === 'ITEM'
        ) {
          classCol = c;
        } else if (text.includes('TAB') || text.includes('DESC') || text.includes('CATEGORY')) {
          descCol = c;
        } else if (text.includes('DATE') || text.includes('COMP')) {
          dateCol = c;
        }
      }
      if (monthCol !== -1 && classCol !== -1) {
        headerRowIdx = r;
        break;
      }
      monthCol = -1;
      classCol = -1;
      descCol = -1;
      dateCol = -1;
    }

    if (headerRowIdx === -1) continue;

    let currentMonth: number | null = null;

    for (let r = headerRowIdx + 1; r < matrix.length; r++) {
      const row = matrix[r] ?? [];
      const rawMonth = String(row[monthCol] ?? '').trim();
      const rawClass = String(row[classCol] ?? '').trim();
      const rawDesc = descCol !== -1 ? String(row[descCol] ?? '').trim() : '';
      const rawDate = dateCol !== -1 ? String(row[dateCol] ?? '').trim() : '';

      if (rawMonth) {
        const parsedM = parseOaatsMonthToken(rawMonth) ?? parseMonthName(rawMonth);
        if (parsedM) {
          currentMonth = parsedM;
        } else {
          warnings.push(`Row ${r + 1}: Unrecognized month '${rawMonth}'.`);
        }
      }

      if (!rawClass) continue;
      const dateFromCol = extractCompletionDate(rawDate).completionDate;
      const classDate = extractCompletionDate(rawClass);
      const completionDate = dateFromCol ?? classDate.completionDate;
      const cleanLabel = cleanOaatsClassLabel(classDate.remainder);
      if (!cleanLabel) continue;

      const resolvedMonth = currentMonth ?? getMonthFromIsoDate(completionDate);
      if (!resolvedMonth) {
        flaggedItems.push({
          text: cleanLabel,
          reason: `Row ${r + 1}: Missing or unrecognized month.`,
          monthValue: null,
        });
        continue;
      }

      items.push({
        monthValue: resolvedMonth,
        sortOrder: 0,
        label: cleanLabel,
        tabDescription: cleanOaatsTabDescription(rawDesc),
        completionDate,
        isChecked: Boolean(completionDate),
      });
    }

    if (items.length > 0) break;
  }

  return finalizeOaatsPreview(items, flaggedItems, warnings, {
    sourceFormat: 'EXCEL',
    detectedLayout: 'TABLE',
    usedOcr: false,
  });
}

/**
 * Parses an OAATS syllabus PDF (digital text or scanned/rasterized image PDF) across
 * multi-column calendars, tabular lists, and sequential text layouts.
 * Automatically falls back to offline Tesseract OCR (with orientation detection) when
 * digital text extraction yields no recognizable OAATS courses.
 */
export async function parseOaatsPdf(
  data: ArrayBuffer,
  onProgress?: (progress: ImportProgress) => void
): Promise<OAATSImportPreview> {
  const { extractDigitalPositionedPages, extractOcrPositionedPages } = await import(
    './oaatsPdfExtractor'
  );

  // 1. Try selectable digital PDF text first
  const digital = await extractDigitalPositionedPages(data, onProgress);
  const hasDigitalText = digital.pages.some((p) => p.spans.length > 0);
  if (hasDigitalText) {
    const digitalPreview = parseOaatsPositionedPages(digital.pages, {
      sourceFormat: 'PDF_DIGITAL',
      usedOcr: false,
    });
    if (digitalPreview.items.length > 0) {
      return digitalPreview;
    }
  }

  // 2. Fallback to offline OCR with background normalization, grid-line suppression & auto-rotation
  const ocr = await extractOcrPositionedPages(data, countDistinctMonthsInSpans, onProgress);
  const ocrPreview = parseOaatsPositionedPages(ocr.pages, {
    sourceFormat: 'PDF_OCR',
    usedOcr: true,
  });

  if (ocr.failedPages.length > 0) {
    ocrPreview.warnings.push(
      `Offline OCR could not process page(s): ${ocr.failedPages.join(', ')}.`
    );
  }

  return ocrPreview;
}
