import { describe, expect, it } from 'vitest';
import { createDefaultRequirementSettings } from '../../db/seed';
import type { FlightRecord, RequirementPeriod } from '../models/aviation';
import {
  calculateAH64SemiannualSimProgress,
  calculateAnnualProgress,
  calculateDutyMissionTotals,
  calculateGrandTotals,
  calculateSemiannualProgress,
} from '../services/flightHourCalculator';

const period1: RequirementPeriod = {
  type: 'SEMI_ANNUAL_1',
  startDate: '2026-05-01',
  endDate: '2026-10-31',
  label: '1st Semi-Annual (MAY - OCT)',
};

const annualCycle: RequirementPeriod = {
  type: 'ANNUAL',
  startDate: '2026-05-01',
  endDate: '2027-04-30',
  label: 'Annual Cycle (2026-2027)',
};

function makeFlight(overrides: Partial<FlightRecord>): FlightRecord {
  return {
    id: 1,
    date: '2026-06-01',
    recordType: 'AIRCRAFT',
    aircraftType: 'UH-60L',
    customSimulatorName: '',
    tailNumber: '20-12345',
    dutyPosition: 'PI',
    missionSymbol: 'T',
    totalTenths: 10,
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

describe('FlightHourCalculator', () => {
  it('enforces 12.0h simulator credit cap (met & unmet spec examples)', () => {
    const settings = {
      ...createDefaultRequirementSettings(),
      semiannualTotalHours: 48.0,
      semiannualNvgHours: 0,
      semiannualHWxHours: 0,
    };

    const metRecords = [
      makeFlight({ id: 1, totalTenths: 400 }), // 40.0h aircraft
      makeFlight({ id: 2, date: '2026-07-01', recordType: 'SIMULATOR', aircraftType: '2B60L', totalTenths: 150 }), // 15.0h sim
    ];
    const metProgress = calculateSemiannualProgress(metRecords, period1, settings, 'UH-60L');
    expect(metProgress.aircraftHours).toBe(40.0);
    expect(metProgress.eligibleSimHours).toBe(15.0);
    expect(metProgress.simCreditHours).toBe(12.0);
    expect(metProgress.totalCreditedHours).toBe(52.0);
    expect(metProgress.isTotalHoursMet).toBe(true);
    expect(metProgress.isAllSemiannualMet).toBe(true);

    const unmetRecords = [
      makeFlight({ id: 1, totalTenths: 80 }), // 8.0h aircraft
      makeFlight({ id: 2, date: '2026-07-01', recordType: 'SIMULATOR', aircraftType: '2B60L', totalTenths: 150 }),
    ];
    const unmetProgress = calculateSemiannualProgress(unmetRecords, period1, settings, 'UH-60L');
    expect(unmetProgress.simCreditHours).toBe(12.0);
    expect(unmetProgress.totalCreditedHours).toBe(20.0);
    expect(unmetProgress.isTotalHoursMet).toBe(false);
    expect(unmetProgress.isAllSemiannualMet).toBe(false);
  });

  it('requires ALL applicable semiannual requirements to be met for overall semiannual completion', () => {
    const settings = {
      ...createDefaultRequirementSettings(),
      semiannualTotalHours: 48.0,
      semiannualNvgHours: 9.0,
      semiannualHWxHours: 5.0,
    };

    // Total hours met (50.0h), but NVG (4.0h < 9.0h) and H/Wx (0h < 5.0h) unmet
    const partial = [
      makeFlight({ id: 1, totalTenths: 500, nvgTenths: 40 }),
    ];
    const prog = calculateSemiannualProgress(partial, period1, settings, 'UH-60L');
    expect(prog.isTotalHoursMet).toBe(true);
    expect(prog.isNvgMet).toBe(false);
    expect(prog.isHWxMet).toBe(false);
    expect(prog.isAllSemiannualMet).toBe(false);
  });

  it('isolates simulator credit strictly to the active semiannual period', () => {
    const records = [
      makeFlight({ id: 1, date: '2026-04-15', recordType: 'SIMULATOR', aircraftType: '2B60L', totalTenths: 120 }),
      makeFlight({ id: 2, date: '2026-06-01', totalTenths: 200 }),
    ];
    const progress = calculateSemiannualProgress(records, period1, createDefaultRequirementSettings(), 'UH-60L');
    expect(progress.aircraftHours).toBe(20.0);
    expect(progress.simCreditHours).toBe(0.0);
    expect(progress.totalCreditedHours).toBe(20.0);
  });

  it('excludes extension flights from active semiannual/annual progress but includes them in All-Time totals', () => {
    const records = [
      makeFlight({ id: 1, date: '2026-06-01', totalTenths: 200, nightTenths: 15, isExtension: false }),
      makeFlight({ id: 2, date: '2026-06-10', totalTenths: 100, nightTenths: 10, isExtension: true }),
      makeFlight({ id: 3, date: '2026-06-15', recordType: 'SIMULATOR', aircraftType: '2B60L', totalTenths: 50, isExtension: true }),
    ];

    const settings = createDefaultRequirementSettings();
    const semi = calculateSemiannualProgress(records, period1, settings, 'UH-60L');
    expect(semi.aircraftHours).toBe(20.0);
    expect(semi.eligibleSimHours).toBe(0.0);

    const annual = calculateAnnualProgress(records, annualCycle, settings, 'UH-60L');
    expect(annual?.annualNightHours).toBe(1.5);
    expect(annual?.annualSimHours).toBe(0.0);

    const allTime = calculateGrandTotals(records, 'UH-60L');
    expect(allTime.totalHours).toBe(35.0);
    expect(allTime.aircraftHours).toBe(30.0);
    expect(allTime.simulatorHours).toBe(5.0);
  });

  it('counts combined H/Wx from aircraft flights only (simulator H/Wx excluded)', () => {
    const records = [
      makeFlight({ id: 1, totalTenths: 30, hoodTenths: 30 }),
      makeFlight({ id: 2, date: '2026-06-02', totalTenths: 20, wxTenths: 20 }),
      makeFlight({ id: 3, date: '2026-06-03', recordType: 'SIMULATOR', aircraftType: '2B60L', totalTenths: 40, hoodTenths: 40 }),
    ];

    const settings = { ...createDefaultRequirementSettings(), semiannualHWxHours: 5.0 };
    const progress = calculateSemiannualProgress(records, period1, settings, 'UH-60L');
    expect(progress.hoodHours).toBe(3.0);
    expect(progress.wxHours).toBe(2.0);
    expect(progress.hWxHours).toBe(5.0);
    expect(progress.isHWxMet).toBe(true);
  });

  it('tracks Night independently in Annual vs Semiannual mode and keeps AH-64 Annual Night separate from AH-64 Semiannual Sim', () => {
    const records = [
      makeFlight({ id: 1, date: '2026-06-01', aircraftType: 'AH-64E', seatPosition: 'FRONT_SEAT', totalTenths: 150, nightTenths: 20 }),
      makeFlight({ id: 2, date: '2026-06-02', aircraftType: 'AH-64E', seatPosition: 'BACK_SEAT', totalTenths: 150 }),
      makeFlight({ id: 3, date: '2026-06-03', recordType: 'SIMULATOR', aircraftType: '2B64E', seatPosition: 'FRONT_SEAT', totalTenths: 50 }),
      makeFlight({ id: 4, date: '2026-06-04', recordType: 'SIMULATOR', aircraftType: '2B64E', seatPosition: 'BACK_SEAT', totalTenths: 50 }),
      makeFlight({ id: 5, date: '2026-06-05', recordType: 'SIMULATOR', aircraftType: '2B64E', seatPosition: 'FRONT_SEAT', totalTenths: 50 }),
    ];

    const ah64Settings = {
      ...createDefaultRequirementSettings(),
      semiannualTotalHours: 70.0,
      semiannualNightHours: 2.0,
      nightTrackingPeriod: 'ANNUAL' as const,
      annualSimHours: null,
      semiannualSimHours: 15.0,
      ah64FrontSeatHours: 15.0,
      ah64BackSeatHours: 15.0,
      ah64FrontSeatSimHours: 4.5,
      ah64BackSeatSimHours: 4.5,
    };

    const semi = calculateSemiannualProgress(records, period1, ah64Settings, 'AH-64E');
    expect(semi.frontSeatFlightHours).toBe(15.0);
    expect(semi.backSeatFlightHours).toBe(15.0);
    expect(semi.isFrontSeatFlightMet).toBe(true);
    expect(semi.isBackSeatFlightMet).toBe(true);
    expect(semi.totalCreditedHours).toBe(42.0); // 30h flight + 12h sim cap
    expect(semi.isNightAnnual).toBe(true);

    // AH-64 Semiannual Sim evaluated independently
    const ah64Sim = calculateAH64SemiannualSimProgress(records, period1, ah64Settings, 'AH-64E');
    expect(ah64Sim).not.toBeNull();
    expect(ah64Sim!.totalSimHours).toBe(15.0);
    expect(ah64Sim!.frontSeatSimHours).toBe(10.0);
    expect(ah64Sim!.backSeatSimHours).toBe(5.0);
    expect(ah64Sim!.isAllSimMet).toBe(true);

    // Annual Night evaluated separately in AnnualProgress (no annualSim for AH-64)
    const annual = calculateAnnualProgress(records, annualCycle, ah64Settings, 'AH-64E');
    expect(annual).not.toBeNull();
    expect(annual!.hasAnnualNight).toBe(true);
    expect(annual!.hasAnnualSim).toBe(false);
    expect(annual!.annualNightHours).toBe(2.0);
    expect(annual!.isAnnualNightMet).toBe(true);
    expect(annual!.isAllAnnualMet).toBe(true);
  });

  it('groups aircraft series (including HH-60L/M with UH-60) and aggregates Duty / Mission totals across all aircraft', () => {
    const records = [
      makeFlight({ id: 1, aircraftType: 'UH-60M', dutyPosition: 'PC', missionSymbol: 'T', totalTenths: 50 }),
      makeFlight({ id: 2, aircraftType: 'UH-60V', dutyPosition: 'PI', missionSymbol: 'C', totalTenths: 30 }),
      makeFlight({ id: 3, aircraftType: 'HH-60M', dutyPosition: 'PI', missionSymbol: 'T', totalTenths: 15 }),
      makeFlight({ id: 4, aircraftType: 'UH-60A', dutyPosition: 'PC', missionSymbol: 'T', totalTenths: 20 }),
      makeFlight({ id: 5, aircraftType: 'HH-60L', dutyPosition: 'PC', missionSymbol: 'T', totalTenths: 10 }),
    ];

    const totalsM = calculateGrandTotals(records, 'UH-60M');
    expect(totalsM.seriesAircraftLabel).toBe('UH-60M/V');
    expect(totalsM.seriesAircraftHours).toBe(9.5);

    const totalsHHM = calculateGrandTotals(records, 'HH-60M');
    expect(totalsHHM.seriesAircraftLabel).toBe('UH-60M/V');
    expect(totalsHHM.seriesAircraftHours).toBe(9.5);

    const totalsL = calculateGrandTotals(records, 'UH-60L');
    expect(totalsL.seriesAircraftLabel).toBe('UH-60A/L');
    expect(totalsL.seriesAircraftHours).toBe(3.0);

    const totalsHHL = calculateGrandTotals(records, 'HH-60L');
    expect(totalsHHL.seriesAircraftLabel).toBe('UH-60A/L');
    expect(totalsHHL.seriesAircraftHours).toBe(3.0);

    const dm = calculateDutyMissionTotals(records);
    expect(dm.dutyTotals.find((d) => d.code === 'PC')?.hours).toBe(8.0);
    expect(dm.dutyTotals.find((d) => d.code === 'PC')?.label).toBe('PC');
    expect(dm.dutyTotals.find((d) => d.code === 'PI')?.hours).toBe(4.5);
    expect(dm.dutyTotals.find((d) => d.code === 'PI')?.label).toBe('PI');
    expect(dm.dutyTotals.find((d) => d.code === 'CP')).toBeUndefined();
    expect(dm.missionTotals.find((m) => m.code === 'T')?.hours).toBe(9.5);
    expect(dm.missionTotals.find((m) => m.code === 'C')?.hours).toBe(3.0);
  });

  it('excludes CP duty records from all semiannual, annual, and AH-64 simulator minimums while retaining them in total time', () => {
    const records = [
      makeFlight({
        id: 1,
        date: '2026-06-01',
        aircraftType: 'UH-60M',
        dutyPosition: 'PI',
        totalTenths: 100,
        dayTenths: 60,
        nightTenths: 10,
        nvgTenths: 20,
        hoodTenths: 10,
      }),
      makeFlight({
        id: 2,
        date: '2026-06-05',
        aircraftType: 'UH-60M',
        dutyPosition: 'CP',
        totalTenths: 200,
        dayTenths: 100,
        nightTenths: 30,
        nvgTenths: 40,
        wxTenths: 20,
        hoodTenths: 10,
      }),
      makeFlight({
        id: 3,
        date: '2026-06-10',
        recordType: 'SIMULATOR',
        aircraftType: '2B60M',
        dutyPosition: 'CP',
        totalTenths: 50,
        dayTenths: 50,
      }),
    ];

    const settings = createDefaultRequirementSettings();
    const semi = calculateSemiannualProgress(records, period1, settings, 'UH-60M');
    expect(semi.aircraftHours).toBe(10.0);
    expect(semi.eligibleSimHours).toBe(0.0);
    expect(semi.simCreditHours).toBe(0.0);
    expect(semi.totalCreditedHours).toBe(10.0);
    expect(semi.nvgHours).toBe(2.0);
    expect(semi.wxHours).toBe(0.0);
    expect(semi.hoodHours).toBe(1.0);
    expect(semi.hWxHours).toBe(1.0);

    const annual = calculateAnnualProgress(records, annualCycle, settings, 'UH-60M');
    expect(annual?.annualNightHours).toBe(1.0);
    expect(annual?.annualSimHours).toBe(0.0);

    // AH-64 seat flight and semiannual simulator minimums also exclude CP
    const ah64Records = [
      makeFlight({
        id: 10,
        date: '2026-06-01',
        aircraftType: 'AH-64E',
        dutyPosition: 'CP',
        seatPosition: 'FRONT_SEAT',
        totalTenths: 150,
        dayTenths: 150,
      }),
      makeFlight({
        id: 11,
        date: '2026-06-02',
        recordType: 'SIMULATOR',
        aircraftType: '2B64E',
        dutyPosition: 'CP',
        seatPosition: 'BACK_SEAT',
        totalTenths: 50,
        dayTenths: 50,
      }),
    ];
    const ah64Settings = {
      ...settings,
      semiannualTotalHours: 70.0,
      annualSimHours: null,
      semiannualSimHours: 15.0,
      ah64FrontSeatHours: 15.0,
      ah64BackSeatHours: 15.0,
      ah64FrontSeatSimHours: 4.5,
      ah64BackSeatSimHours: 4.5,
    };
    const ah64Semi = calculateSemiannualProgress(ah64Records, period1, ah64Settings, 'AH-64E');
    expect(ah64Semi.aircraftHours).toBe(0.0);
    expect(ah64Semi.frontSeatFlightHours).toBe(0.0);
    expect(ah64Semi.simCreditHours).toBe(0.0);

    const ah64Sim = calculateAH64SemiannualSimProgress(ah64Records, period1, ah64Settings, 'AH-64E');
    expect(ah64Sim?.totalSimHours).toBe(0.0);
    expect(ah64Sim?.backSeatSimHours).toBe(0.0);

    // CP flights ARE still counted in All-Time and Duty / Mission total time
    const totals = calculateGrandTotals(records, 'UH-60M');
    expect(totals.totalHours).toBe(35.0);
    expect(totals.aircraftHours).toBe(30.0);
    expect(totals.simulatorHours).toBe(5.0);
    expect(totals.seriesAircraftHours).toBe(30.0);
    expect(totals.nvgHours).toBe(6.0);

    const dmWithCp = calculateDutyMissionTotals(records);
    expect(dmWithCp.dutyTotals.find((d) => d.code === 'CP')).toEqual({
      code: 'CP',
      label: 'CP',
      hours: 25.0,
    });
  });

  it('treats null AH-64 semiannualSimHours as unconfigured (0) rather than reverting to 15.0', () => {
    const unconfiguredSettings = {
      ...createDefaultRequirementSettings(),
      semiannualSimHours: null,
      ah64FrontSeatSimHours: 0,
      ah64BackSeatSimHours: 0,
    };
    expect(calculateAH64SemiannualSimProgress([], period1, unconfiguredSettings, 'AH-64E')).toBeNull();

    const seatOnlySettings = {
      ...unconfiguredSettings,
      ah64FrontSeatSimHours: 4.5,
      ah64BackSeatSimHours: 4.5,
    };
    const records = [
      makeFlight({ id: 1, date: '2026-06-01', recordType: 'SIMULATOR', aircraftType: '2B64E', seatPosition: 'FRONT_SEAT', totalTenths: 45 }),
      makeFlight({ id: 2, date: '2026-06-02', recordType: 'SIMULATOR', aircraftType: '2B64E', seatPosition: 'BACK_SEAT', totalTenths: 45 }),
    ];
    const progress = calculateAH64SemiannualSimProgress(records, period1, seatOnlySettings, 'AH-64E');
    expect(progress).not.toBeNull();
    expect(progress!.requiredTotalSimHours).toBe(0);
    expect(progress!.isTotalSimMet).toBe(true);
    expect(progress!.isAllSimMet).toBe(true);
  });
});
