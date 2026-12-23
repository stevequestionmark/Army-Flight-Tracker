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
