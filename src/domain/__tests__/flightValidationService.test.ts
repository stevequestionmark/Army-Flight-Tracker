import { describe, expect, it } from 'vitest';
import { getPrimaryFlyableForSimulator } from '../models/aircraft';
import type { FlightRecord } from '../models/aviation';
import { validateFlightRecord } from '../services/flightValidationService';

function validFlight(overrides: Partial<FlightRecord> = {}): FlightRecord {
  return {
    date: '2026-10-25',
    recordType: 'AIRCRAFT',
    aircraftType: 'UH-60L',
    customSimulatorName: '',
    tailNumber: '20-12345',
    dutyPosition: 'PI',
    missionSymbol: 'T',
    totalTenths: 20,
    dayTenths: 12,
    nightTenths: 8,
    nvgTenths: 0,
    wxTenths: 0,
    hoodTenths: 0,
    nvsTenths: 0,
    seatPosition: 'NONE',
    isExtension: false,
    iterations: {},
    departure: '',
    destination: '',
    remarks: '',
    ...overrides,
  };
}

describe('FlightValidationService', () => {
  it('accepts valid flights and blank tail numbers', () => {
    expect(validateFlightRecord(validFlight())).toEqual({ ok: true });
    expect(validateFlightRecord(validFlight({ tailNumber: '' }))).toEqual({ ok: true });
  });

  it('rejects zero or negative total time and invalid dates', () => {
    const zero = validateFlightRecord(validFlight({ totalTenths: 0, dayTenths: 0, nightTenths: 0 }));
    expect(zero.ok).toBe(false);

    const badDate = validateFlightRecord(validFlight({ date: '2026-02-30' }));
    expect(badDate.ok).toBe(false);
  });

  it('rejects condition sum exceeding total time and negative condition values', () => {
    const exceeded = validateFlightRecord(validFlight({ totalTenths: 20, dayTenths: 12, nightTenths: 10 }));
    expect(exceeded.ok).toBe(false);
    if (!exceeded.ok) expect(exceeded.message).toContain('exceeds total time');

    const negative = validateFlightRecord(validFlight({ dayTenths: -1 }));
    expect(negative.ok).toBe(false);
  });

  it('requires seat position for AH-64 and rejects NVS for non-AH-64', () => {
    const missingSeat = validateFlightRecord(
      validFlight({ aircraftType: 'AH-64E', seatPosition: 'NONE', totalTenths: 15, dayTenths: 15, nightTenths: 0 })
    );
    expect(missingSeat.ok).toBe(false);
    if (!missingSeat.ok) expect(missingSeat.message).toContain('Seat Position');

    const withSeat = validateFlightRecord(
      validFlight({ aircraftType: 'AH-64E', seatPosition: 'BACK_SEAT', totalTenths: 15, dayTenths: 0, nightTenths: 0, nvsTenths: 15 })
    );
    expect(withSeat.ok).toBe(true);

    const nonAh64Nvs = validateFlightRecord(
      validFlight({ aircraftType: 'UH-60L', totalTenths: 10, dayTenths: 0, nightTenths: 0, nvsTenths: 10 })
    );
    expect(nonAh64Nvs.ok).toBe(false);
    if (!nonAh64Nvs.ok) expect(nonAh64Nvs.message).toContain('NVS');
  });

  it('rejects negative or fractional iteration counts', () => {
    const negIter = validateFlightRecord(validFlight({ iterations: { Hoist: -1 } }));
    expect(negIter.ok).toBe(false);

    const fracIter = validateFlightRecord(validFlight({ iterations: { Hoist: 1.5 } }));
    expect(fracIter.ok).toBe(false);
  });

  it('preserves matching fallback airframe when mapping simulator back to flyable aircraft', () => {
    expect(getPrimaryFlyableForSimulator('2B60L', 'UH-60L')).toBe('UH-60L');
    expect(getPrimaryFlyableForSimulator('2B60M', 'UH-60V')).toBe('UH-60V');
    expect(getPrimaryFlyableForSimulator('2B64E', 'UH-60L')).toBe('AH-64E');
  });
});
