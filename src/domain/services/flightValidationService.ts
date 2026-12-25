import { isAH64Aircraft, type AircraftCode } from '../models/aircraft';
import {
  formatTenths,
  getConditionTenthsSum,
  type FlightRecord,
} from '../models/aviation';
import { isValidIsoDate } from './dateUtils';

export type ValidationResult =
  | { ok: true }
  | { ok: false; message: string };

/**
 * Strictly parses a nonnegative flight-condition time entry into integer tenths
 * without floating-point arithmetic.
 * - Blank/whitespace -> 0
 * - Accepts whole numbers ("2") or single-decimal tenths ("1.5", ".8", "0.0")
 * - Rejects negative values, malformed strings, or sub-tenth precision ("1.25")
 */
export function parseTenthsInput(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return 0;
  if (!/^(?:\d+(?:\.\d)?|\.\d)$/.test(trimmed)) return null;
  const [wholePart = '0', fracPart = '0'] = trimmed.split('.');
  const whole = Number.parseInt(wholePart || '0', 10);
  const frac = Number.parseInt(fracPart || '0', 10);
  if (!Number.isFinite(whole) || !Number.isFinite(frac)) return null;
  return whole * 10 + frac;
}

/**
 * Calculates total flight time in integer tenths as the sum of all applicable condition fields.
 */
export function calculateApplicableConditionTenths(
  conditions: {
    dayTenths: number;
    nightTenths: number;
    nvgTenths: number;
    wxTenths: number;
    hoodTenths: number;
    nvsTenths: number;
  },
  includeNvs: boolean
): number {
  return (
    Math.max(0, conditions.dayTenths) +
    Math.max(0, conditions.nightTenths) +
    Math.max(0, conditions.nvgTenths) +
    Math.max(0, conditions.wxTenths) +
    Math.max(0, conditions.hoodTenths) +
    (includeNvs ? Math.max(0, conditions.nvsTenths) : 0)
  );
}

export function validateFlightRecord(
  record: FlightRecord,
  _defaultAircraft?: AircraftCode
): ValidationResult {
  void _defaultAircraft;
  if (!isValidIsoDate(record.date)) {
    return { ok: false, message: 'A valid flight date is required.' };
  }

  if (!Number.isInteger(record.totalTenths) || record.totalTenths <= 0) {
    return { ok: false, message: 'Total flight time must be greater than 0.0 hours.' };
  }

  const condValues = [
    record.dayTenths,
    record.nightTenths,
    record.nvgTenths,
    record.wxTenths,
    record.hoodTenths,
    record.nvsTenths,
  ];
  if (condValues.some((v) => !Number.isInteger(v) || v < 0)) {
    return { ok: false, message: 'Condition hours cannot be negative.' };
  }

  const condSum = getConditionTenthsSum(record);
  if (condSum > record.totalTenths) {
    return {
      ok: false,
      message: `Sum of condition times (${formatTenths(condSum)}h) exceeds total time (${formatTenths(record.totalTenths)}h). Conditions are mutually exclusive.`,
    };
  }

  const isAH64Record = isAH64Aircraft(record.aircraftType);

  if (isAH64Record) {
    if (record.seatPosition !== 'FRONT_SEAT' && record.seatPosition !== 'BACK_SEAT') {
      return {
        ok: false,
        message: 'Seat Position (Front Seat or Back Seat) is required for AH-64 entries.',
      };
    }
  }

  if (!isAH64Record && record.nvsTenths > 0) {
    return {
      ok: false,
      message: 'NVS condition is only applicable to AH-64 aircraft.',
    };
  }

  for (const [name, count] of Object.entries(record.iterations)) {
    if (!Number.isInteger(count) || count < 0) {
      return {
        ok: false,
        message: `Iteration count for '${name}' must be a nonnegative integer.`,
      };
    }
  }

  return { ok: true };
}
