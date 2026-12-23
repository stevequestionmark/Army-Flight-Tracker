import { describe, expect, it } from 'vitest';
import {
  calculateAnnualCycle,
  calculateSemiannualPeriods,
  getActiveSemiannualPeriod,
  periodContains,
} from '../services/birthMonthCycleCalculator';
import {
  addDays,
  daysBetween,
  epochDayToIso,
  formatMilitaryDate,
  isoToEpochDay,
  isValidIsoDate,
  parseFlexibleDate,
} from '../services/dateUtils';

describe('BirthMonthCycleCalculator & DateUtils', () => {
  it('calculates April birth month annual cycle across year boundary', () => {
    const c1 = calculateAnnualCycle(4, '2026-07-15');
    expect(c1.startDate).toBe('2026-05-01');
    expect(c1.endDate).toBe('2027-04-30');

    const c2 = calculateAnnualCycle(4, '2026-02-10');
    expect(c2.startDate).toBe('2025-05-01');
    expect(c2.endDate).toBe('2026-04-30');

    // Exact boundary dates: April 30 ends prior cycle, May 1 starts new cycle
    expect(calculateAnnualCycle(4, '2026-04-30').endDate).toBe('2026-04-30');
    expect(calculateAnnualCycle(4, '2026-05-01').startDate).toBe('2026-05-01');
  });

  it('calculates April birth month semiannual periods and active period boundaries', () => {
    const [p1, p2] = calculateSemiannualPeriods(4, '2026-08-20');

    expect(p1.type).toBe('SEMI_ANNUAL_1');
    expect(p1.startDate).toBe('2026-05-01');
    expect(p1.endDate).toBe('2026-10-31');

    expect(p2.type).toBe('SEMI_ANNUAL_2');
    expect(p2.startDate).toBe('2026-11-01');
    expect(p2.endDate).toBe('2027-04-30');

    expect(getActiveSemiannualPeriod(4, '2026-10-31').type).toBe('SEMI_ANNUAL_1');
    expect(getActiveSemiannualPeriod(4, '2026-11-01').type).toBe('SEMI_ANNUAL_2');
    expect(getActiveSemiannualPeriod(4, '2027-04-30').type).toBe('SEMI_ANNUAL_2');

    expect(periodContains(p1, '2026-05-01')).toBe(true);
    expect(periodContains(p1, '2026-10-31')).toBe(true);
    expect(periodContains(p1, '2026-11-01')).toBe(false);
  });

  it('handles December birth month calendar-year rollover cleanly', () => {
    const cycle = calculateAnnualCycle(12, '2026-06-15');
    expect(cycle.startDate).toBe('2026-01-01');
    expect(cycle.endDate).toBe('2026-12-31');

    const [p1, p2] = calculateSemiannualPeriods(12, '2026-06-15');
    expect(p1.startDate).toBe('2026-01-01');
    expect(p1.endDate).toBe('2026-06-30');
    expect(p2.startDate).toBe('2026-07-01');
    expect(p2.endDate).toBe('2026-12-31');
  });

  it('handles leap year February 29 accurately', () => {
    // 2028 is a leap year; February birth month ends Feb 29, 2028
    const cycleLeap = calculateAnnualCycle(2, '2027-05-01');
    expect(cycleLeap.startDate).toBe('2027-03-01');
    expect(cycleLeap.endDate).toBe('2028-02-29');
    expect(getActiveSemiannualPeriod(2, '2028-02-29').type).toBe('SEMI_ANNUAL_2');

    // Non-leap year 2027 ends Feb 28
    const cycleNonLeap = calculateAnnualCycle(2, '2026-05-01');
    expect(cycleNonLeap.endDate).toBe('2027-02-28');

    expect(isValidIsoDate('2028-02-29')).toBe(true);
    expect(isValidIsoDate('2027-02-29')).toBe(false);
  });

  it('formats military dates, epoch days, and parses all supported date formats', () => {
    expect(formatMilitaryDate('2026-10-25')).toBe('25 OCT 2026');
    expect(daysBetween('2026-02-28', '2026-03-01')).toBe(1);
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');

    // Round-trip Android LocalDate.toEpochDay()
    const epoch = isoToEpochDay('2026-10-25');
    expect(epochDayToIso(epoch)).toBe('2026-10-25');

    // Flexible date parsing
    expect(parseFlexibleDate('25 OCT 2026')).toBe('2026-10-25');
    expect(parseFlexibleDate('5 Oct 2026')).toBe('2026-10-05');
    expect(parseFlexibleDate('25-OCT-26')).toBe('2026-10-25');
    expect(parseFlexibleDate('10/25/2026')).toBe('2026-10-25');
    expect(parseFlexibleDate('2026-10-25')).toBe('2026-10-25');
    expect(parseFlexibleDate('20261025')).toBe('2026-10-25');
    expect(parseFlexibleDate('261025')).toBe('2026-10-25');
    expect(parseFlexibleDate('2026/10/25')).toBe('2026-10-25');
    expect(parseFlexibleDate('invalid-date')).toBeNull();
  });
});
