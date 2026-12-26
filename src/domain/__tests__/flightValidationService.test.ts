import { describe, expect, it } from 'vitest';
import {
  FLYABLE_AIRCRAFT,
  getAircraftDefinition,
  getAirframeRequirementDefaults,
  getPrimaryFlyableForSimulator,
  getSeriesGroup,
  parseAircraftCode,
} from '../models/aircraft';
import type { FlightRecord } from '../models/aviation';
import {
  calculateApplicableConditionTenths,
  parseTenthsInput,
  validateFlightRecord,
} from '../services/flightValidationService';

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
    expect(getPrimaryFlyableForSimulator('2B60L', 'HH-60L')).toBe('HH-60L');
    expect(getPrimaryFlyableForSimulator('2B60M', 'UH-60V')).toBe('UH-60V');
    expect(getPrimaryFlyableForSimulator('2B60M', 'HH-60M')).toBe('HH-60M');
    expect(getPrimaryFlyableForSimulator('2B64E', 'UH-60M')).toBe('AH-64E');
  });

  it('matches HH-60L/HH-60M to UH-60 minimums, simulators, and series groups while keeping MV-75 and custom aircraft neutral', () => {
    const flyableCodes = FLYABLE_AIRCRAFT.map((a) => a.code);
    expect(flyableCodes).toContain('HH-60L');
    expect(flyableCodes).toContain('HH-60M');
    expect(flyableCodes).toContain('MV-75');

    // HH-60L and HH-60M match UH-60 minimums, simulators, and series groups
    const uh60Defaults = getAirframeRequirementDefaults('UH-60M');
    expect(getAirframeRequirementDefaults('HH-60L')).toEqual(uh60Defaults);
    expect(getAirframeRequirementDefaults('HH-60M')).toEqual(uh60Defaults);
    expect(getAircraftDefinition('HH-60L').defaultSimVariant).toBe('2B60L');
    expect(getAircraftDefinition('HH-60M').defaultSimVariant).toBe('2B60M');
    expect(getSeriesGroup('HH-60L').label).toBe('UH/HH-60A/L');
    expect(Array.from(getSeriesGroup('HH-60L').types)).toEqual(['UH-60A', 'UH-60L', 'HH-60L']);
    expect(getSeriesGroup('HH-60M').label).toBe('UH/HH-60M/V');
    expect(Array.from(getSeriesGroup('HH-60M').types)).toEqual(['UH-60M', 'UH-60V', 'HH-60M']);

    // MV-75 and custom aircraft remain neutral/unconfigured and ungrouped
    for (const code of ['MV-75', 'UH-1H'] as const) {
      const defaults = getAirframeRequirementDefaults(code);
      expect(defaults.semiannualTotalHours).toBe(0);
      expect(defaults.semiannualNvgHours).toBe(0);
      expect(defaults.semiannualHWxHours).toBe(0);
      expect(defaults.semiannualNightHours).toBe(0);
      expect(defaults.annualSimHours).toBeNull();
      expect(defaults.semiannualSimHours).toBeNull();
      expect(getSeriesGroup(code).label).toBe(code);
      expect(Array.from(getSeriesGroup(code).types)).toEqual([code]);
    }

    // Existing aircraft defaults remain untouched
    expect(getAirframeRequirementDefaults('UH-60L').semiannualTotalHours).toBe(48.0);
    expect(getAirframeRequirementDefaults('AH-64E').semiannualTotalHours).toBe(70.0);

    // Custom aircraft definition is neutral and does not fall back to UH-60
    const customDef = getAircraftDefinition('Bell 407');
    expect(customDef.code).toBe('Bell 407');
    expect(customDef.displayName).toBe('Bell 407');
    expect(customDef.defaultSimVariant).toBeNull();
    expect(customDef.isAH64).toBe(false);

    // parseAircraftCode recognizes new built-ins and saved custom aircraft
    expect(parseAircraftCode('HH60L')).toBe('HH-60L');
    expect(parseAircraftCode('HH-60M')).toBe('HH-60M');
    expect(parseAircraftCode('MV75')).toBe('MV-75');
    expect(parseAircraftCode('bell 407', ['Bell 407'])).toBe('Bell 407');
    expect(parseAircraftCode('UNKNOWN-99', ['Bell 407'])).toBeNull();
  });

  it('parses condition times in exact integer tenths and auto-calculates total flight time without floating-point drift', () => {
    expect(parseTenthsInput('')).toBe(0);
    expect(parseTenthsInput('   ')).toBe(0);
    expect(parseTenthsInput('2')).toBe(20);
    expect(parseTenthsInput('1.5')).toBe(15);
    expect(parseTenthsInput('.8')).toBe(8);
    expect(parseTenthsInput('0.0')).toBe(0);

    // Reject negative, malformed, or sub-tenth values
    expect(parseTenthsInput('-1.0')).toBeNull();
    expect(parseTenthsInput('1.25')).toBeNull();
    expect(parseTenthsInput('abc')).toBeNull();

    // 0.1 + 0.2 + 0.3 + 0.4 + 0.5 = 1.5 (15 tenths) with zero floating-point drift
    const nonAh64Total = calculateApplicableConditionTenths(
      { dayTenths: 1, nightTenths: 2, nvgTenths: 3, wxTenths: 4, hoodTenths: 5, nvsTenths: 9 },
      false
    );
    expect(nonAh64Total).toBe(15);

    const ah64Total = calculateApplicableConditionTenths(
      { dayTenths: 1, nightTenths: 2, nvgTenths: 3, wxTenths: 4, hoodTenths: 5, nvsTenths: 9 },
      true
    );
    expect(ah64Total).toBe(24);
  });
});
