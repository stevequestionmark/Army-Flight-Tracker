import type { RequirementPeriod } from '../models/aviation';
import {
  addDays,
  addMonthsToYearMonth,
  daysInMonth,
  getMonthShortName,
  parseIsoParts,
  todayIsoDate,
  toIsoDate,
} from './dateUtils';

export function periodContains(period: RequirementPeriod, isoDate: string): boolean {
  return isoDate >= period.startDate && isoDate <= period.endDate;
}

/**
 * Calculates the annual birth-month cycle containing referenceDate.
 * Starts on the 1st day of the month after birthMonth and ends on the last day
 * of birthMonth the following year (or Dec 31 of the same year for Dec birth month).
 */
export function calculateAnnualCycle(
  birthMonth: number,
  referenceDate: string = todayIsoDate()
): RequirementPeriod {
  const clampedBirth = Math.min(12, Math.max(1, Math.trunc(birthMonth)));
  const { year: refYear, month: refMonth } = parseIsoParts(referenceDate);

  const cycleStartMonth = clampedBirth === 12 ? 1 : clampedBirth + 1;
  const startYear =
    cycleStartMonth === 1
      ? refYear
      : refMonth >= cycleStartMonth
        ? refYear
        : refYear - 1;

  const startDate = toIsoDate(startYear, cycleStartMonth, 1);
  const endYear = cycleStartMonth === 1 ? startYear : startYear + 1;
  const endDate = toIsoDate(endYear, clampedBirth, daysInMonth(endYear, clampedBirth));

  return {
    type: 'ANNUAL',
    startDate,
    endDate,
    label: `Annual Cycle (${startYear}-${endYear})`,
  };
}

/**
 * Calculates both 6-month semiannual periods within the annual cycle covering referenceDate.
 */
export function calculateSemiannualPeriods(
  birthMonth: number,
  referenceDate: string = todayIsoDate()
): [RequirementPeriod, RequirementPeriod] {
  const annualCycle = calculateAnnualCycle(birthMonth, referenceDate);
  const { year: p1StartYear, month: p1StartMonth } = parseIsoParts(annualCycle.startDate);

  const p1EndYm = addMonthsToYearMonth(p1StartYear, p1StartMonth, 5);
  const p1EndDate = toIsoDate(p1EndYm.year, p1EndYm.month, daysInMonth(p1EndYm.year, p1EndYm.month));

  const p2StartDate = addDays(p1EndDate, 1);
  const { month: p2StartMonth } = parseIsoParts(p2StartDate);
  const { month: p2EndMonth } = parseIsoParts(annualCycle.endDate);

  const p1: RequirementPeriod = {
    type: 'SEMI_ANNUAL_1',
    startDate: annualCycle.startDate,
    endDate: p1EndDate,
    label: `1st Semi-Annual (${getMonthShortName(p1StartMonth)} - ${getMonthShortName(p1EndYm.month)})`,
  };

  const p2: RequirementPeriod = {
    type: 'SEMI_ANNUAL_2',
    startDate: p2StartDate,
    endDate: annualCycle.endDate,
    label: `2nd Semi-Annual (${getMonthShortName(p2StartMonth)} - ${getMonthShortName(p2EndMonth)})`,
  };

  return [p1, p2];
}

/**
 * Returns the active semiannual period containing referenceDate.
 */
export function getActiveSemiannualPeriod(
  birthMonth: number,
  referenceDate: string = todayIsoDate()
): RequirementPeriod {
  const [p1, p2] = calculateSemiannualPeriods(birthMonth, referenceDate);
  return periodContains(p1, referenceDate) ? p1 : p2;
}
