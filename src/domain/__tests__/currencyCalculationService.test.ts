import { describe, expect, it } from 'vitest';
import type { FlightRecord } from '../models/aviation';
import type { CurrencyDefinition } from '../models/currency';
import { evaluateCurrency } from '../services/currencyCalculationService';
import { addDays } from '../services/dateUtils';

const refDate = '2026-10-27';

function makeFlight(overrides: Partial<FlightRecord>): FlightRecord {
  return {
    id: 1,
    date: refDate,
    recordType: 'AIRCRAFT',
    aircraftType: 'UH-60L',
    customSimulatorName: '',
    tailNumber: '20-12345',
    dutyPosition: 'PI',
    missionSymbol: 'T',
    totalTenths: 15,
    dayTenths: 0,
    nightTenths: 0,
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

const overallDef: CurrencyDefinition = {
  id: 1,
  name: 'Overall Flight',
  ruleType: 'OVERALL_FLIGHT_DATE_BASED',
  lookbackDays: 60,
  minimumHours: 0,
  minimumIterations: 0,
  targetCondition: null,
  targetIterationName: null,
  targetAircraft: null,
  targetDuty: null,
  warningThresholdDays: 15,
  isEnabled: true,
  isSystemDefault: true,
};

const nvgDef: CurrencyDefinition = {
  id: 2,
  name: 'NVG',
  ruleType: 'HOUR_BASED',
  lookbackDays: 60,
  minimumHours: 1.0,
  minimumIterations: 0,
  targetCondition: 'NVG',
  targetIterationName: null,
  targetAircraft: null,
  targetDuty: null,
  warningThresholdDays: 15,
  isEnabled: true,
  isSystemDefault: true,
};

const hoistDef: CurrencyDefinition = {
  id: 3,
  name: 'Hoist',
  ruleType: 'ITERATION_BASED',
  lookbackDays: 120,
  minimumHours: 0,
  minimumIterations: 1,
  targetCondition: null,
  targetIterationName: 'Hoist',
  targetAircraft: null,
  targetDuty: null,
  warningThresholdDays: 15,
  isEnabled: true,
  isSystemDefault: true,
};

describe('CurrencyCalculationService (Aligned Inclusive Day-L Boundaries & Integer Tenths)', () => {
  it('excludes simulators and future-dated flights, includes extension flights', () => {
    const simAndFuture = [
      makeFlight({ id: 1, date: addDays(refDate, -5), recordType: 'SIMULATOR', aircraftType: '2B60L' }),
      makeFlight({ id: 2, date: addDays(refDate, 2), recordType: 'AIRCRAFT' }), // Future flight excluded
    ];
    const evalNone = evaluateCurrency(overallDef, simAndFuture, refDate);
    expect(evalNone.status).toBe('EXPIRED');
    expect(evalNone.lastQualifyingDate).toBeNull();

    const extensionFlight = [
      makeFlight({ id: 3, date: addDays(refDate, -10), isExtension: true }),
    ];
    const evalExt = evaluateCurrency(overallDef, extensionFlight, refDate);
    expect(evalExt.status).toBe('CURRENT');
    expect(evalExt.daysRemaining).toBe(50);
  });

  it('enforces consistent Day L = WARNING (0 days remaining) and Day L+1 = EXPIRED across ALL 3 currency types', () => {
    // 1. Overall Flight (L = 60)
    const overallDay60 = evaluateCurrency(overallDef, [makeFlight({ date: addDays(refDate, -60) })], refDate);
    expect(overallDay60.status).toBe('WARNING');
    expect(overallDay60.daysRemaining).toBe(0);

    const overallDay61 = evaluateCurrency(overallDef, [makeFlight({ date: addDays(refDate, -61) })], refDate);
    expect(overallDay61.status).toBe('EXPIRED');
    expect(overallDay61.daysRemaining).toBe(0);

    // 2. NVG Hour-Based (L = 60, 1.0h)
    const nvgDay60 = evaluateCurrency(nvgDef, [makeFlight({ date: addDays(refDate, -60), nvgTenths: 10 })], refDate);
    expect(nvgDay60.status).toBe('WARNING');
    expect(nvgDay60.daysRemaining).toBe(0);
    expect(nvgDay60.qualifyingProgress).toBe(1.0);

    const nvgDay61 = evaluateCurrency(nvgDef, [makeFlight({ date: addDays(refDate, -61), nvgTenths: 10 })], refDate);
    expect(nvgDay61.status).toBe('EXPIRED');
    expect(nvgDay61.daysRemaining).toBe(0);
    expect(nvgDay61.qualifyingProgress).toBe(0.0);

    // 3. Hoist Iteration-Based (L = 120, 1 iter)
    const hoistDay120 = evaluateCurrency(
      hoistDef,
      [makeFlight({ date: addDays(refDate, -120), iterations: { Hoist: 1 } })],
      refDate
    );
    expect(hoistDay120.status).toBe('WARNING');
    expect(hoistDay120.daysRemaining).toBe(0);

    const hoistDay121 = evaluateCurrency(
      hoistDef,
      [makeFlight({ date: addDays(refDate, -121), iterations: { Hoist: 1 } })],
      refDate
    );
    expect(hoistDay121.status).toBe('EXPIRED');
    expect(hoistDay121.daysRemaining).toBe(0);
  });

  it('uses integer tenths without floating-point drift (0.3 + 0.7 = 1.0 and 1.2 - 0.2 = 1.0)', () => {
    // 0.2h 50 days ago + 1.0h 10 days ago => total 1.2h; when 0.2h drops off, 1.0h remains (>= 1.0h)
    // With naive floats, 1.2 - 0.2 can suffer rounding issues; integer tenths yields exact 50 days remaining
    const records = [
      makeFlight({ id: 1, date: addDays(refDate, -50), nvgTenths: 2 }),
      makeFlight({ id: 2, date: addDays(refDate, -10), nvgTenths: 10 }),
    ];
    const evalRes = evaluateCurrency(nvgDef, records, refDate);
    expect(evalRes.status).toBe('CURRENT');
    expect(evalRes.daysRemaining).toBe(50);

    // 0.3h 48 days ago + 0.7h 5 days ago => exact 1.0h; expires when 0.3h drops off in 12 days -> WARNING
    const splitRecords = [
      makeFlight({ id: 3, date: addDays(refDate, -48), nvgTenths: 3 }),
      makeFlight({ id: 4, date: addDays(refDate, -5), nvgTenths: 7 }),
    ];
    const splitEval = evaluateCurrency(nvgDef, splitRecords, refDate);
    expect(splitEval.status).toBe('WARNING');
    expect(splitEval.daysRemaining).toBe(12);
    expect(splitEval.qualifyingProgress).toBe(1.0);
  });

  it('marks insufficient qualifying hours or iterations as EXPIRED', () => {
    const subMinNvg = evaluateCurrency(
      nvgDef,
      [makeFlight({ date: addDays(refDate, -10), nvgTenths: 8 })],
      refDate
    );
    expect(subMinNvg.status).toBe('EXPIRED');
    expect(subMinNvg.qualifyingProgress).toBe(0.8);

    const highMinHoist: CurrencyDefinition = { ...hoistDef, minimumIterations: 3 };
    const subMinHoist = evaluateCurrency(
      highMinHoist,
      [makeFlight({ date: addDays(refDate, -10), iterations: { Hoist: 2 } })],
      refDate
    );
    expect(subMinHoist.status).toBe('EXPIRED');
    expect(subMinHoist.qualifyingProgress).toBe(2);
  });

  it('applies optional targetAircraft and targetDuty filters', () => {
    const pcBlackhawkDef: CurrencyDefinition = {
      ...overallDef,
      id: 99,
      name: 'UH-60L PC',
      targetAircraft: 'UH-60L',
      targetDuty: 'PC',
    };

    const records = [
      makeFlight({ id: 1, date: addDays(refDate, -5), aircraftType: 'UH-60L', dutyPosition: 'PI' }),
      makeFlight({ id: 2, date: addDays(refDate, -10), aircraftType: 'CH-47F', dutyPosition: 'PC' }),
    ];
    expect(evaluateCurrency(pcBlackhawkDef, records, refDate).status).toBe('EXPIRED');

    const matching = [
      ...records,
      makeFlight({ id: 3, date: addDays(refDate, -20), aircraftType: 'UH-60L', dutyPosition: 'PC' }),
    ];
    const res = evaluateCurrency(pcBlackhawkDef, matching, refDate);
    expect(res.status).toBe('CURRENT');
    expect(res.daysRemaining).toBe(40);
  });

  it('unconditionally excludes CP duty records from all currency types and custom currencies', () => {
    const cpFlight = makeFlight({
      id: 1,
      date: addDays(refDate, -2),
      dutyPosition: 'CP',
      totalTenths: 20,
      nvgTenths: 20,
      iterations: { Hoist: 3 },
    });

    const overallEval = evaluateCurrency(overallDef, [cpFlight], refDate);
    expect(overallEval.status).toBe('EXPIRED');
    expect(overallEval.lastQualifyingDate).toBeNull();

    const nvgEval = evaluateCurrency(nvgDef, [cpFlight], refDate);
    expect(nvgEval.status).toBe('EXPIRED');
    expect(nvgEval.lastQualifyingDate).toBeNull();
    expect(nvgEval.qualifyingProgress).toBe(0);

    const hoistEval = evaluateCurrency(hoistDef, [cpFlight], refDate);
    expect(hoistEval.status).toBe('EXPIRED');
    expect(hoistEval.lastQualifyingDate).toBeNull();
    expect(hoistEval.qualifyingProgress).toBe(0);

    // Even a custom currency explicitly targeting CP never credits CP time
    const customCpCurrency: CurrencyDefinition = {
      ...overallDef,
      id: 100,
      name: 'Legacy CP Currency',
      targetDuty: 'CP',
      isSystemDefault: false,
    };
    const customEval = evaluateCurrency(customCpCurrency, [cpFlight], refDate);
    expect(customEval.status).toBe('EXPIRED');
    expect(customEval.lastQualifyingDate).toBeNull();
  });
});
