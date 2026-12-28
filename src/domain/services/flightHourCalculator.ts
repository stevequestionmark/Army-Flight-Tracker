import { getSeriesGroup, isAH64Aircraft, type AircraftCode } from '../models/aircraft';
import {
  DUTY_POSITIONS,
  hoursToTenths,
  tenthsToHours,
  type FlightRecord,
  type RequirementPeriod,
  type RequirementSettings,
} from '../models/aviation';
import { periodContains } from './birthMonthCycleCalculator';

export const MAX_SIM_CREDIT_TENTHS = 120; // 12.0 hours
export const MAX_SIM_CREDIT_HOURS = 12.0;

export interface CategoryTotals {
  totalHours: number;
  aircraftHours: number;
  seriesAircraftLabel: string;
  seriesAircraftHours: number;
  simulatorHours: number;
  dayHours: number;
  nightHours: number;
  nvgHours: number;
  wxHours: number;
  hoodHours: number;
  nvsHours: number;
  frontSeatFlightHours: number;
  backSeatFlightHours: number;
  frontSeatSimHours: number;
  backSeatSimHours: number;
}

export interface DutyMissionTotals {
  dutyTotals: Array<{ code: string; label: string; hours: number }>;
  missionTotals: Array<{ code: string; hours: number }>;
}

export interface SemiannualRequirementProgress {
  semiannualPeriod: RequirementPeriod;
  aircraftHours: number;
  eligibleSimHours: number;
  simCreditHours: number; // Capped at 12.0 hours
  totalCreditedHours: number; // aircraftHours + simCreditHours
  requiredTotalHours: number;
  isTotalHoursMet: boolean;

  nightHours: number;
  requiredNightHours: number;
  isNightMet: boolean;
  isNightAnnual: boolean;

  nvgHours: number;
  requiredNvgHours: number;
  isNvgMet: boolean;

  wxHours: number;
  requiredWxHours: number;
  isWxMet: boolean;

  hoodHours: number;
  requiredHoodHours: number;
  isHoodMet: boolean;

  hWxHours: number; // Combined Hood + Weather from aircraft only
  requiredHWxHours: number;
  isHWxMet: boolean;

  // AH-64 Flight Seat-Specific
  isAH64: boolean;
  frontSeatFlightHours: number;
  requiredFrontSeatFlightHours: number;
  isFrontSeatFlightMet: boolean;

  backSeatFlightHours: number;
  requiredBackSeatFlightHours: number;
  isBackSeatFlightMet: boolean;

  // True ONLY when every applicable semiannual requirement is satisfied
  isAllSemiannualMet: boolean;
}

export interface AnnualRequirementProgress {
  period: RequirementPeriod;
  hasAnnualNight: boolean;
  annualNightHours: number;
  requiredAnnualNightHours: number;
  isAnnualNightMet: boolean;

  hasAnnualSim: boolean;
  annualSimHours: number;
  requiredAnnualSimHours: number;
  isAnnualSimMet: boolean;

  isAllAnnualMet: boolean;
}

export interface AH64SemiannualSimProgress {
  period: RequirementPeriod;
  totalSimHours: number;
  requiredTotalSimHours: number;
  isTotalSimMet: boolean;

  frontSeatSimHours: number;
  requiredFrontSeatSimHours: number;
  isFrontSeatSimMet: boolean;

  backSeatSimHours: number;
  requiredBackSeatSimHours: number;
  isBackSeatSimMet: boolean;

  isAllSimMet: boolean;
}

/**
 * Aggregates all-time totals across all records (including extensions).
 * Uses integer tenths to prevent floating-point drift.
 */
export function calculateGrandTotals(
  records: readonly FlightRecord[],
  defaultAircraft: AircraftCode = 'UH-60M'
): CategoryTotals {
  const { label: seriesLabel, types: seriesTypes } = getSeriesGroup(defaultAircraft);

  let totalTenths = 0;
  let acftTenths = 0;
  let seriesTenths = 0;
  let simTenths = 0;
  let dayTenths = 0;
  let nightTenths = 0;
  let nvgTenths = 0;
  let wxTenths = 0;
  let hoodTenths = 0;
  let nvsTenths = 0;
  let frontSeatFlightTenths = 0;
  let backSeatFlightTenths = 0;
  let frontSeatSimTenths = 0;
  let backSeatSimTenths = 0;

  for (const rec of records) {
    totalTenths += rec.totalTenths;
    if (rec.recordType === 'AIRCRAFT') {
      acftTenths += rec.totalTenths;
      if (seriesTypes.has(rec.aircraftType)) {
        seriesTenths += rec.totalTenths;
      }
      if (rec.seatPosition === 'FRONT_SEAT') frontSeatFlightTenths += rec.totalTenths;
      if (rec.seatPosition === 'BACK_SEAT') backSeatFlightTenths += rec.totalTenths;
    } else {
      simTenths += rec.totalTenths;
      if (rec.seatPosition === 'FRONT_SEAT') frontSeatSimTenths += rec.totalTenths;
      if (rec.seatPosition === 'BACK_SEAT') backSeatSimTenths += rec.totalTenths;
    }

    dayTenths += rec.dayTenths;
    nightTenths += rec.nightTenths;
    nvgTenths += rec.nvgTenths;
    wxTenths += rec.wxTenths;
    hoodTenths += rec.hoodTenths;
    nvsTenths += rec.nvsTenths;
  }

  return {
    totalHours: tenthsToHours(totalTenths),
    aircraftHours: tenthsToHours(acftTenths),
    seriesAircraftLabel: seriesLabel,
    seriesAircraftHours: tenthsToHours(seriesTenths),
    simulatorHours: tenthsToHours(simTenths),
    dayHours: tenthsToHours(dayTenths),
    nightHours: tenthsToHours(nightTenths),
    nvgHours: tenthsToHours(nvgTenths),
    wxHours: tenthsToHours(wxTenths),
    hoodHours: tenthsToHours(hoodTenths),
    nvsHours: tenthsToHours(nvsTenths),
    frontSeatFlightHours: tenthsToHours(frontSeatFlightTenths),
    backSeatFlightHours: tenthsToHours(backSeatFlightTenths),
    frontSeatSimHours: tenthsToHours(frontSeatSimTenths),
    backSeatSimHours: tenthsToHours(backSeatSimTenths),
  };
}

/**
 * Calculates duty and mission hour totals across all records (all aircraft + simulators).
 * Only duties and missions with logged hours > 0 are returned.
 */
export function calculateDutyMissionTotals(records: readonly FlightRecord[]): DutyMissionTotals {
  const dutyTenthsMap = new Map<string, number>();
  const missionTenthsMap = new Map<string, number>();

  for (const rec of records) {
    dutyTenthsMap.set(rec.dutyPosition, (dutyTenthsMap.get(rec.dutyPosition) ?? 0) + rec.totalTenths);
    const sym = rec.missionSymbol.trim().toUpperCase() || 'T';
    missionTenthsMap.set(sym, (missionTenthsMap.get(sym) ?? 0) + rec.totalTenths);
  }

  const dutyTotals = DUTY_POSITIONS.filter((d) => (dutyTenthsMap.get(d.code) ?? 0) > 0).map((d) => ({
    code: d.code,
    label: d.code,
    hours: tenthsToHours(dutyTenthsMap.get(d.code) ?? 0),
  }));

  const missionTotals = Array.from(missionTenthsMap.entries())
    .filter(([, tenths]) => tenths > 0)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([code, tenths]) => ({
      code,
      hours: tenthsToHours(tenths),
    }));

  return { dutyTotals, missionTotals };
}

/**
 * Calculates semiannual requirement progress using integer tenths throughout.
 * - Excludes extension-tagged records and Co-Pilot (CP) duty records.
 * - Credits simulator hours flown in the active semiannual period up to 12.0h toward total hours only.
 * - Conditions (Night, NVG, Wx, Hood, H/Wx) and AH-64 seat flight minimums use AIRCRAFT records only.
 * - Overall completion requires EVERY applicable semiannual requirement to be met.
 */
export function calculateSemiannualProgress(
  records: readonly FlightRecord[],
  period: RequirementPeriod,
  settings: RequirementSettings,
  defaultAircraft: AircraftCode
): SemiannualRequirementProgress {
  let aircraftTenths = 0;
  let eligibleSimTenths = 0;
  let nightTenths = 0;
  let nvgTenths = 0;
  let wxTenths = 0;
  let hoodTenths = 0;
  let frontSeatFlightTenths = 0;
  let backSeatFlightTenths = 0;

  const isAH64 = isAH64Aircraft(defaultAircraft);

  for (const rec of records) {
    if (rec.isExtension || rec.dutyPosition === 'CP' || !periodContains(period, rec.date)) continue;

    if (rec.recordType === 'AIRCRAFT') {
      aircraftTenths += rec.totalTenths;
      nightTenths += rec.nightTenths;
      nvgTenths += rec.nvgTenths;
      wxTenths += rec.wxTenths;
      hoodTenths += rec.hoodTenths;
      if (isAH64) {
        if (rec.seatPosition === 'FRONT_SEAT') frontSeatFlightTenths += rec.totalTenths;
        if (rec.seatPosition === 'BACK_SEAT') backSeatFlightTenths += rec.totalTenths;
      }
    } else {
      eligibleSimTenths += rec.totalTenths;
    }
  }

  const simCreditTenths = Math.min(eligibleSimTenths, MAX_SIM_CREDIT_TENTHS);
  const totalCreditedTenths = aircraftTenths + simCreditTenths;
  const hWxTenths = wxTenths + hoodTenths;

  const isNightAnnual = settings.nightTrackingPeriod === 'ANNUAL';
  const reqTotalTenths = hoursToTenths(settings.semiannualTotalHours);
  const reqNightTenths = isNightAnnual ? 0 : hoursToTenths(settings.semiannualNightHours);
  const reqNvgTenths = hoursToTenths(settings.semiannualNvgHours);
  const reqWxTenths = hoursToTenths(settings.semiannualWxHours);
  const reqHoodTenths = hoursToTenths(settings.semiannualHoodHours);
  const reqHWxTenths = hoursToTenths(settings.semiannualHWxHours);
  const reqFrontFlightTenths = isAH64 ? hoursToTenths(settings.ah64FrontSeatHours) : 0;
  const reqBackFlightTenths = isAH64 ? hoursToTenths(settings.ah64BackSeatHours) : 0;

  const isTotalHoursMet = reqTotalTenths <= 0 || totalCreditedTenths >= reqTotalTenths;
  const isNightMet = isNightAnnual || reqNightTenths <= 0 || nightTenths >= reqNightTenths;
  const isNvgMet = reqNvgTenths <= 0 || nvgTenths >= reqNvgTenths;
  const isWxMet = reqWxTenths <= 0 || wxTenths >= reqWxTenths;
  const isHoodMet = reqHoodTenths <= 0 || hoodTenths >= reqHoodTenths;
  const isHWxMet = reqHWxTenths <= 0 || hWxTenths >= reqHWxTenths;
  const isFrontSeatFlightMet = !isAH64 || reqFrontFlightTenths <= 0 || frontSeatFlightTenths >= reqFrontFlightTenths;
  const isBackSeatFlightMet = !isAH64 || reqBackFlightTenths <= 0 || backSeatFlightTenths >= reqBackFlightTenths;

  const isAllSemiannualMet =
    isTotalHoursMet &&
    isNightMet &&
    isNvgMet &&
    isWxMet &&
    isHoodMet &&
    isHWxMet &&
    isFrontSeatFlightMet &&
    isBackSeatFlightMet;

  return {
    semiannualPeriod: period,
    aircraftHours: tenthsToHours(aircraftTenths),
    eligibleSimHours: tenthsToHours(eligibleSimTenths),
    simCreditHours: tenthsToHours(simCreditTenths),
    totalCreditedHours: tenthsToHours(totalCreditedTenths),
    requiredTotalHours: settings.semiannualTotalHours,
    isTotalHoursMet,

    nightHours: tenthsToHours(nightTenths),
    requiredNightHours: isNightAnnual ? 0 : settings.semiannualNightHours,
    isNightMet,
    isNightAnnual,

    nvgHours: tenthsToHours(nvgTenths),
    requiredNvgHours: settings.semiannualNvgHours,
    isNvgMet,

    wxHours: tenthsToHours(wxTenths),
    requiredWxHours: settings.semiannualWxHours,
    isWxMet,

    hoodHours: tenthsToHours(hoodTenths),
    requiredHoodHours: settings.semiannualHoodHours,
    isHoodMet,

    hWxHours: tenthsToHours(hWxTenths),
    requiredHWxHours: settings.semiannualHWxHours,
    isHWxMet,

    isAH64,
    frontSeatFlightHours: tenthsToHours(frontSeatFlightTenths),
    requiredFrontSeatFlightHours: isAH64 ? settings.ah64FrontSeatHours : 0,
    isFrontSeatFlightMet,

    backSeatFlightHours: tenthsToHours(backSeatFlightTenths),
    requiredBackSeatFlightHours: isAH64 ? settings.ah64BackSeatHours : 0,
    isBackSeatFlightMet,

    isAllSemiannualMet,
  };
}

/**
 * Calculates Annual requirements independently from Semiannual requirements.
 * - Includes Annual Night (for ALL aircraft, including AH-64) when nightTrackingPeriod === 'ANNUAL' and > 0.
 * - Includes Annual Simulator (for non-AH-64 aircraft) when annualSimHours != null and > 0.
 * - Returns null when neither annual requirement is configured.
 */
export function calculateAnnualProgress(
  records: readonly FlightRecord[],
  activeAnnualCycle: RequirementPeriod,
  settings: RequirementSettings,
  defaultAircraft: AircraftCode
): AnnualRequirementProgress | null {
  const isAH64 = isAH64Aircraft(defaultAircraft);
  const hasAnnualNight =
    settings.nightTrackingPeriod === 'ANNUAL' && hoursToTenths(settings.semiannualNightHours) > 0;
  const hasAnnualSim =
    !isAH64 && settings.annualSimHours !== null && hoursToTenths(settings.annualSimHours) > 0;

  if (!hasAnnualNight && !hasAnnualSim) {
    return null;
  }

  let annualNightTenths = 0;
  let annualSimTenths = 0;

  for (const rec of records) {
    if (rec.isExtension || rec.dutyPosition === 'CP' || !periodContains(activeAnnualCycle, rec.date)) continue;
    if (rec.recordType === 'AIRCRAFT') {
      annualNightTenths += rec.nightTenths;
    } else {
      annualSimTenths += rec.totalTenths;
    }
  }

  const reqNightTenths = hasAnnualNight ? hoursToTenths(settings.semiannualNightHours) : 0;
  const reqSimTenths = hasAnnualSim && settings.annualSimHours !== null ? hoursToTenths(settings.annualSimHours) : 0;

  const isAnnualNightMet = !hasAnnualNight || annualNightTenths >= reqNightTenths;
  const isAnnualSimMet = !hasAnnualSim || annualSimTenths >= reqSimTenths;

  return {
    period: activeAnnualCycle,
    hasAnnualNight,
    annualNightHours: tenthsToHours(annualNightTenths),
    requiredAnnualNightHours: hasAnnualNight ? settings.semiannualNightHours : 0,
    isAnnualNightMet,

    hasAnnualSim,
    annualSimHours: tenthsToHours(annualSimTenths),
    requiredAnnualSimHours: hasAnnualSim && settings.annualSimHours !== null ? settings.annualSimHours : 0,
    isAnnualSimMet,

    isAllAnnualMet: isAnnualNightMet && isAnnualSimMet,
  };
}

/**
 * Calculates AH-64 Semiannual Simulator requirement (completely separate from Annual Night).
 * Satisfied only when Total >= reqTotal AND Front >= reqFront AND Back >= reqBack.
 */
export function calculateAH64SemiannualSimProgress(
  records: readonly FlightRecord[],
  activeSemiannualPeriod: RequirementPeriod,
  settings: RequirementSettings,
  defaultAircraft: AircraftCode
): AH64SemiannualSimProgress | null {
  if (!isAH64Aircraft(defaultAircraft)) return null;

  const reqTotal = settings.semiannualSimHours ?? 0;
  const reqFront = settings.ah64FrontSeatSimHours;
  const reqBack = settings.ah64BackSeatSimHours;

  if (hoursToTenths(reqTotal) <= 0 && hoursToTenths(reqFront) <= 0 && hoursToTenths(reqBack) <= 0) {
    return null;
  }

  let totalSimTenths = 0;
  let frontSimTenths = 0;
  let backSimTenths = 0;

  for (const rec of records) {
    if (rec.isExtension || rec.dutyPosition === 'CP' || rec.recordType !== 'SIMULATOR') continue;
    if (!periodContains(activeSemiannualPeriod, rec.date)) continue;

    totalSimTenths += rec.totalTenths;
    if (rec.seatPosition === 'FRONT_SEAT') frontSimTenths += rec.totalTenths;
    if (rec.seatPosition === 'BACK_SEAT') backSimTenths += rec.totalTenths;
  }

  const isTotalSimMet = totalSimTenths >= hoursToTenths(reqTotal);
  const isFrontSeatSimMet = frontSimTenths >= hoursToTenths(reqFront);
  const isBackSeatSimMet = backSimTenths >= hoursToTenths(reqBack);

  return {
    period: activeSemiannualPeriod,
    totalSimHours: tenthsToHours(totalSimTenths),
    requiredTotalSimHours: reqTotal,
    isTotalSimMet,

    frontSeatSimHours: tenthsToHours(frontSimTenths),
    requiredFrontSeatSimHours: reqFront,
    isFrontSeatSimMet,

    backSeatSimHours: tenthsToHours(backSimTenths),
    requiredBackSeatSimHours: reqBack,
    isBackSeatSimMet,

    isAllSimMet: isTotalSimMet && isFrontSeatSimMet && isBackSeatSimMet,
  };
}
