const MONTH_ABBRS = [
  'JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN',
  'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC',
] as const;

const MONTH_ABBR_TO_NUM: Record<string, number> = {
  JAN: 1, JANUARY: 1,
  FEB: 2, FEBRUARY: 2,
  MAR: 3, MARCH: 3,
  APR: 4, APRIL: 4,
  MAY: 5,
  JUN: 6, JUNE: 6,
  JUL: 7, JULY: 7,
  AUG: 8, AUGUST: 8,
  SEP: 9, SEPT: 9, SEPTEMBER: 9,
  OCT: 10, OCTOBER: 10,
  NOV: 11, NOVEMBER: 11,
  DEC: 12, DECEMBER: 12,
};

const MS_PER_DAY = 86_400_000;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function pad4(n: number): string {
  return String(n).padStart(4, '0');
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function toIsoDate(year: number, month: number, day: number): string {
  return `${pad4(year)}-${pad2(month)}-${pad2(day)}`;
}

export function isValidIsoDate(iso: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12) return false;
  const maxDay = daysInMonth(year, month);
  return day >= 1 && day <= maxDay;
}

export function parseIsoParts(iso: string): { year: number; month: number; day: number } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!match) {
    throw new Error(`Invalid ISO date: ${iso}`);
  }
  return {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
  };
}

export function todayIsoDate(): string {
  const now = new Date();
  return toIsoDate(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

/**
 * Formats ISO YYYY-MM-DD as "25 OCT 2026" without timezone conversion.
 */
export function formatMilitaryDate(iso: string | null | undefined): string {
  if (!iso || !isValidIsoDate(iso)) return '';
  const { year, month, day } = parseIsoParts(iso);
  return `${pad2(day)} ${MONTH_ABBRS[month - 1]} ${pad4(year)}`;
}

/**
 * Formats ISO YYYY-MM-DD as "25 OCT" (day and month, excluding year) without timezone conversion.
 */
export function formatShortMilitaryDate(iso: string | null | undefined): string {
  if (!iso || !isValidIsoDate(iso)) return '';
  const { month, day } = parseIsoParts(iso);
  return `${pad2(day)} ${MONTH_ABBRS[month - 1]}`;
}

export function getMonthShortName(month: number): string {
  return MONTH_ABBRS[(month - 1 + 12) % 12];
}

export function isoToUtcMs(iso: string): number {
  const { year, month, day } = parseIsoParts(iso);
  return Date.UTC(year, month - 1, day);
}

export function addDays(iso: string, deltaDays: number): string {
  const { year, month, day } = parseIsoParts(iso);
  const dt = new Date(Date.UTC(year, month - 1, day + deltaDays));
  return toIsoDate(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

export function addMonthsToYearMonth(year: number, month: number, deltaMonths: number): { year: number; month: number } {
  const total = year * 12 + (month - 1) + deltaMonths;
  const nextYear = Math.floor(total / 12);
  const nextMonth = ((total % 12) + 12) % 12 + 1;
  return { year: nextYear, month: nextMonth };
}

/**
 * Adds whole calendar years to an ISO YYYY-MM-DD date without timezone conversion,
 * clamping leap-day dates (e.g., 2024-02-29 + 1 year -> 2025-02-28).
 */
export function addCalendarYears(iso: string, deltaYears: number): string {
  const { year, month, day } = parseIsoParts(iso);
  const targetYear = year + deltaYears;
  const clampedDay = Math.min(day, daysInMonth(targetYear, month));
  return toIsoDate(targetYear, month, clampedDay);
}

export function daysBetween(startIso: string, endIso: string): number {
  return Math.round((isoToUtcMs(endIso) - isoToUtcMs(startIso)) / MS_PER_DAY);
}

export function epochDayToIso(epochDay: number): string {
  const dt = new Date(epochDay * MS_PER_DAY);
  return toIsoDate(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

export function isoToEpochDay(iso: string): number {
  return Math.round(isoToUtcMs(iso) / MS_PER_DAY);
}

function expandTwoDigitYear(yy: number): number {
  return yy >= 70 ? 1900 + yy : 2000 + yy;
}

function validateAndFormat(year: number, month: number, day: number): string | null {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return null;
  if (year < 1900 || year > 2199) return null;
  if (month < 1 || month > 12) return null;
  if (day < 1 || day > daysInMonth(year, month)) return null;
  return toIsoDate(year, month, day);
}

/**
 * Parses dates across all DA 2408-12 / CAFRS / PDF / Excel / user-typed formats.
 * Supports:
 * - YYYY-MM-DD, YYYY/MM/DD
 * - YYYYMMDD, YYMMDD
 * - DD MMM YYYY, D MMM YYYY, DD-MMM-YYYY, D-MMM-YYYY, DD MMM YY, DD-MMM-YY
 * - MM/DD/YYYY, M/D/YYYY, MM/DD/YY, M/D/YY
 */
export function parseFlexibleDate(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // YYYY-MM-DD or YYYY/MM/DD
  let m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(trimmed);
  if (m) {
    return validateAndFormat(Number(m[1]), Number(m[2]), Number(m[3]));
  }

  // YYYYMMDD
  m = /^(\d{4})(\d{2})(\d{2})$/.exec(trimmed);
  if (m) {
    return validateAndFormat(Number(m[1]), Number(m[2]), Number(m[3]));
  }

  // YYMMDD
  m = /^(\d{2})(\d{2})(\d{2})$/.exec(trimmed);
  if (m) {
    return validateAndFormat(expandTwoDigitYear(Number(m[1])), Number(m[2]), Number(m[3]));
  }

  // DD MMM YYYY / D-MMM-YYYY / DD MMM YY / DD/MMM/YYYY
  m = /^(\d{1,2})[\s/-]([A-Za-z]{3,9})[\s/-](\d{2}|\d{4})$/.exec(trimmed);
  if (m) {
    const day = Number(m[1]);
    const monthNum = MONTH_ABBR_TO_NUM[m[2].toUpperCase()];
    if (!monthNum) return null;
    const yearRaw = Number(m[3]);
    const year = m[3].length === 2 ? expandTwoDigitYear(yearRaw) : yearRaw;
    return validateAndFormat(year, monthNum, day);
  }

  // MM/DD/YYYY or M/D/YY or MM-DD-YYYY
  m = /^(\d{1,2})[/-](\d{1,2})[/-](\d{2}|\d{4})$/.exec(trimmed);
  if (m) {
    const month = Number(m[1]);
    const day = Number(m[2]);
    const yearRaw = Number(m[3]);
    const year = m[3].length === 2 ? expandTwoDigitYear(yearRaw) : yearRaw;
    return validateAndFormat(year, month, day);
  }

  return null;
}

export function parseMonthName(raw: string): number | null {
  const upper = raw.trim().toUpperCase();
  if (MONTH_ABBR_TO_NUM[upper]) return MONTH_ABBR_TO_NUM[upper];
  const asNum = Number(upper);
  if (Number.isInteger(asNum) && asNum >= 1 && asNum <= 12) return asNum;
  return null;
}
