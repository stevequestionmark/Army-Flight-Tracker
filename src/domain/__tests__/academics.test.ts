import { describe, expect, it } from 'vitest';
import { evaluateAnnualAcademicStatus } from '../models/academics';
import { addCalendarYears } from '../services/dateUtils';

describe('Annual Academics 1-Year Expiration & Warning Threshold', () => {
  it('adds whole calendar years safely including leap-day clamping', () => {
    expect(addCalendarYears('2026-03-15', 1)).toBe('2027-03-15');
    expect(addCalendarYears('2024-02-29', 1)).toBe('2025-02-28');
    expect(addCalendarYears('2023-02-28', 1)).toBe('2024-02-28');
  });

  it('returns INCOMPLETE (red/EXPIRED) when no completion date is recorded', () => {
    const result = evaluateAnnualAcademicStatus(null, 15, '2026-12-29');
    expect(result.status).toBe('EXPIRED');
    expect(result.label).toBe('INCOMPLETE');
    expect(result.expirationDate).toBeNull();
    expect(result.daysRemaining).toBeNull();
  });

  it('evaluates COMPLETE (green), COMING DUE (yellow), and EXPIRED (red) using Settings warning days', () => {
    // Completed 2026-01-15 -> expires 2027-01-15
    const complete = evaluateAnnualAcademicStatus('2026-01-15', 15, '2026-12-30'); // 16 days remaining
    expect(complete.status).toBe('CURRENT');
    expect(complete.label).toBe('COMPLETE');
    expect(complete.expirationDate).toBe('2027-01-15');
    expect(complete.daysRemaining).toBe(16);

    // At warning boundary (15 days remaining) -> COMING DUE
    const comingDueBoundary = evaluateAnnualAcademicStatus('2026-01-15', 15, '2026-12-31');
    expect(comingDueBoundary.status).toBe('WARNING');
    expect(comingDueBoundary.label).toBe('COMING DUE');
    expect(comingDueBoundary.daysRemaining).toBe(15);

    // On exact expiration day (0 days remaining) -> COMING DUE
    const dueToday = evaluateAnnualAcademicStatus('2026-01-15', 15, '2027-01-15');
    expect(dueToday.status).toBe('WARNING');
    expect(dueToday.label).toBe('COMING DUE');
    expect(dueToday.daysRemaining).toBe(0);

    // Day after 1-year expiration (-1 days remaining) -> EXPIRED
    const expired = evaluateAnnualAcademicStatus('2026-01-15', 15, '2027-01-16');
    expect(expired.status).toBe('EXPIRED');
    expect(expired.label).toBe('EXPIRED');
    expect(expired.daysRemaining).toBe(-1);

    // Raising warning threshold to 30 days flips 16 days remaining from COMPLETE to COMING DUE
    const raisedWarning = evaluateAnnualAcademicStatus('2026-01-15', 30, '2026-12-30');
    expect(raisedWarning.status).toBe('WARNING');
    expect(raisedWarning.label).toBe('COMING DUE');

    // Setting warning threshold to 0 days keeps 1 day remaining as COMPLETE
    const zeroWarning = evaluateAnnualAcademicStatus('2026-01-15', 0, '2027-01-14');
    expect(zeroWarning.status).toBe('CURRENT');
    expect(zeroWarning.label).toBe('COMPLETE');
  });
});
