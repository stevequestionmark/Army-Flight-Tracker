import {
  hoursToTenths,
  tenthsToHours,
  type FlightConditionKey,
  type FlightRecord,
} from '../models/aviation';
import type { CurrencyDefinition, CurrencyEvaluation, CurrencyStatus } from '../models/currency';
import { addDays, daysBetween, todayIsoDate } from './dateUtils';

function getConditionTenths(record: FlightRecord, condition: FlightConditionKey | null): number {
  if (!condition) return record.totalTenths;
  switch (condition) {
    case 'DAY':
      return record.dayTenths;
    case 'NIGHT':
      return record.nightTenths;
    case 'NVG':
      return record.nvgTenths;
    case 'WX':
      return record.wxTenths;
    case 'HOOD':
      return record.hoodTenths;
    case 'NVS':
      return record.nvsTenths;
  }
}

function resolveStatus(daysRemaining: number, warningThresholdDays: number): CurrencyStatus {
  if (daysRemaining < 0) return 'EXPIRED';
  if (daysRemaining <= warningThresholdDays) return 'WARNING';
  return 'CURRENT';
}

function matchesTargetFilters(definition: CurrencyDefinition, record: FlightRecord): boolean {
  const matchesAircraft =
    definition.targetAircraft === null || record.aircraftType === definition.targetAircraft;
  const matchesDuty =
    definition.targetDuty === null || record.dutyPosition === definition.targetDuty;
  return matchesAircraft && matchesDuty;
}

/**
 * Evaluates a currency definition against all flight records using consistent,
 * inclusive day-L boundary semantics across all three currency types:
 * - Simulator records are ALWAYS excluded.
 * - Co-Pilot (CP) duty records are ALWAYS excluded.
 * - Future-dated flights (date > referenceDate) are ALWAYS excluded.
 * - Extension aircraft flights ARE eligible (unless logged as CP).
 * - A qualifying activity on date D remains inside an L-day lookback window
 *   through D + L inclusive (day L: daysRemaining = 0, WARNING).
 * - On day L + 1 (daysRemaining < 0), it drops out of the window (EXPIRED).
 * - Uses integer tenths for hour-based currencies to prevent floating-point drift.
 */
export function evaluateCurrency(
  definition: CurrencyDefinition,
  records: readonly FlightRecord[],
  referenceDate: string = todayIsoDate()
): CurrencyEvaluation {
  const aircraftRecords = records
    .filter((r) => r.recordType === 'AIRCRAFT' && r.dutyPosition !== 'CP' && r.date <= referenceDate)
    .filter((r) => matchesTargetFilters(definition, r))
    .sort((a, b) => b.date.localeCompare(a.date));

  switch (definition.ruleType) {
    case 'OVERALL_FLIGHT_DATE_BASED':
      return evaluateOverallFlight(definition, aircraftRecords, referenceDate);
    case 'HOUR_BASED':
      return evaluateHourBased(definition, aircraftRecords, referenceDate);
    case 'ITERATION_BASED':
      return evaluateIterationBased(definition, aircraftRecords, referenceDate);
  }
}

function evaluateOverallFlight(
  definition: CurrencyDefinition,
  matchingRecordsDesc: readonly FlightRecord[],
  referenceDate: string
): CurrencyEvaluation {
  const latest = matchingRecordsDesc[0];
  if (!latest) {
    return {
      definition,
      status: 'EXPIRED',
      lastQualifyingDate: null,
      expirationDate: null,
      daysRemaining: 0,
      daysElapsed: 0,
      qualifyingProgressTenths: 0,
      qualifyingProgress: 0,
    };
  }

  const lastDate = latest.date;
  const expirationDate = addDays(lastDate, definition.lookbackDays);
  const rawDaysRemaining = daysBetween(referenceDate, expirationDate);
  const daysElapsed = Math.max(0, daysBetween(lastDate, referenceDate));
  const status = resolveStatus(rawDaysRemaining, definition.warningThresholdDays);

  return {
    definition,
    status,
    lastQualifyingDate: lastDate,
    expirationDate,
    daysRemaining: Math.max(0, rawDaysRemaining),
    daysElapsed,
    qualifyingProgressTenths: 10,
    qualifyingProgress: 1,
  };
}

/**
 * Projects the expiration date for rolling-window cumulative currencies (tenths or iterations).
 * Groups activities by date so same-day entries drop off together on (date + lookbackDays + 1).
 */
function calculateRollingExpirationDate(
  dateTotalsAsc: Array<{ date: string; amount: number }>,
  totalInWindow: number,
  minimumRequired: number,
  lookbackDays: number,
  referenceDate: string
): string {
  let projected = totalInWindow;
  let expirationDate = referenceDate;

  for (const entry of dateTotalsAsc) {
    const lastValidDay = addDays(entry.date, lookbackDays);
    if (projected - entry.amount < minimumRequired) {
      expirationDate = lastValidDay;
      break;
    }
    projected -= entry.amount;
    expirationDate = lastValidDay;
  }

  return expirationDate;
}

function evaluateHourBased(
  definition: CurrencyDefinition,
  matchingRecordsDesc: readonly FlightRecord[],
  referenceDate: string
): CurrencyEvaluation {
  // Inclusive L-day window: [referenceDate - lookbackDays, referenceDate]
  const windowStartDate = addDays(referenceDate, -definition.lookbackDays);
  const minTenths = hoursToTenths(definition.minimumHours);

  const recordsWithHours = matchingRecordsDesc.filter(
    (r) => getConditionTenths(r, definition.targetCondition) > 0
  );
  const lastDate = recordsWithHours[0]?.date ?? null;

  const windowRecords = recordsWithHours.filter((r) => r.date >= windowStartDate);
  const tenthsInWindow = windowRecords.reduce(
    (sum, r) => sum + getConditionTenths(r, definition.targetCondition),
    0
  );

  if (!lastDate || tenthsInWindow < minTenths) {
    const daysElapsed = lastDate ? Math.max(0, daysBetween(lastDate, referenceDate)) : 0;
    return {
      definition,
      status: 'EXPIRED',
      lastQualifyingDate: lastDate,
      expirationDate: null,
      daysRemaining: 0,
      daysElapsed,
      qualifyingProgressTenths: tenthsInWindow,
      qualifyingProgress: tenthsToHours(tenthsInWindow),
    };
  }

  // Group qualifying tenths by date ascending
  const byDate = new Map<string, number>();
  for (const rec of windowRecords) {
    const amt = getConditionTenths(rec, definition.targetCondition);
    byDate.set(rec.date, (byDate.get(rec.date) ?? 0) + amt);
  }
  const ascEntries = Array.from(byDate.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, amount]) => ({ date, amount }));

  const expirationDate = calculateRollingExpirationDate(
    ascEntries,
    tenthsInWindow,
    minTenths,
    definition.lookbackDays,
    referenceDate
  );

  const rawDaysRemaining = daysBetween(referenceDate, expirationDate);
  const daysElapsed = Math.max(0, daysBetween(lastDate, referenceDate));
  const status = resolveStatus(rawDaysRemaining, definition.warningThresholdDays);

  return {
    definition,
    status,
    lastQualifyingDate: lastDate,
    expirationDate,
    daysRemaining: Math.max(0, rawDaysRemaining),
    daysElapsed,
    qualifyingProgressTenths: tenthsInWindow,
    qualifyingProgress: tenthsToHours(tenthsInWindow),
  };
}

function evaluateIterationBased(
  definition: CurrencyDefinition,
  matchingRecordsDesc: readonly FlightRecord[],
  referenceDate: string
): CurrencyEvaluation {
  const windowStartDate = addDays(referenceDate, -definition.lookbackDays);
  const iterName = definition.targetIterationName?.trim() || definition.name;
  const minIters = Math.max(1, Math.trunc(definition.minimumIterations));

  const getCount = (r: FlightRecord): number => r.iterations[iterName] ?? 0;

  const recordsWithIter = matchingRecordsDesc.filter((r) => getCount(r) > 0);
  const lastDate = recordsWithIter[0]?.date ?? null;

  const windowRecords = recordsWithIter.filter((r) => r.date >= windowStartDate);
  const itersInWindow = windowRecords.reduce((sum, r) => sum + getCount(r), 0);

  if (!lastDate || itersInWindow < minIters) {
    const daysElapsed = lastDate ? Math.max(0, daysBetween(lastDate, referenceDate)) : 0;
    return {
      definition,
      status: 'EXPIRED',
      lastQualifyingDate: lastDate,
      expirationDate: null,
      daysRemaining: 0,
      daysElapsed,
      qualifyingProgressTenths: 0,
      qualifyingProgress: itersInWindow,
    };
  }

  const byDate = new Map<string, number>();
  for (const rec of windowRecords) {
    const amt = getCount(rec);
    byDate.set(rec.date, (byDate.get(rec.date) ?? 0) + amt);
  }
  const ascEntries = Array.from(byDate.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, amount]) => ({ date, amount }));

  const expirationDate = calculateRollingExpirationDate(
    ascEntries,
    itersInWindow,
    minIters,
    definition.lookbackDays,
    referenceDate
  );

  const rawDaysRemaining = daysBetween(referenceDate, expirationDate);
  const daysElapsed = Math.max(0, daysBetween(lastDate, referenceDate));
  const status = resolveStatus(rawDaysRemaining, definition.warningThresholdDays);

  return {
    definition,
    status,
    lastQualifyingDate: lastDate,
    expirationDate,
    daysRemaining: Math.max(0, rawDaysRemaining),
    daysElapsed,
    qualifyingProgressTenths: 0,
    qualifyingProgress: itersInWindow,
  };
}
