import {
  isAH64Aircraft,
  isSimulatorOnlyAircraft,
  parseAircraftCode,
  type AircraftCode,
} from '../domain/models/aircraft';
import {
  parseDutyPosition,
  parseImportCondition,
  parseMissionSymbol,
  tenthsToHours,
  type FlightConditionKey,
  type FlightRecord,
  type SeatPosition,
} from '../domain/models/aviation';
import { parseFlexibleDate } from '../domain/services/dateUtils';
import { validateFlightRecord } from '../domain/services/flightValidationService';
import type {
  ImportVerificationSummary,
  ParsedImportRow,
  PendingAH64SeatItem,
  RawImportRow,
} from './flightImportModels';

export function parseTimeFlownTenths(timeStr: string): number | null {
  const clean = timeStr.trim().replace(',', '.');
  if (!clean || !/^\d+(?:\.\d+)?$/.test(clean)) return null;
  const parsed = Number(clean);
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  return Math.round(parsed * 10);
}

/**
 * Normalizes, validates, and groups source flight log rows strictly by 4 normalized fields:
 *   1. Date (YYYY-MM-DD)
 *   2. Aircraft
 *   3. Duty
 *   4. Mission
 *
 * Rules:
 * - Source TOTAL column is completely ignored.
 * - TIME FLOWN values are summed in integer tenths.
 * - Different Mission symbols remain separate flight records even if Date + Aircraft + Duty match.
 * - Condition is NOT part of the grouping key; each condition contributes to its respective bucket.
 * - NG maps to NVG.
 * - If Mission is genuinely absent, falls back to defaultMissionSymbol and records fallback count.
 * - Invalid/unrecognized aircraft, duty, mission, condition, date, or time values are explicitly flagged.
 * - AH-64 records without a seat assignment are flagged in `pendingAH64Seats` (NEVER silently assigned Front Seat).
 */
export function processAndGroupRows(
  rawRows: readonly RawImportRow[],
  defaultMissionSymbol = 'T',
  customAircraftNames: readonly string[] = []
): ImportVerificationSummary {
  const unparsedRows: string[] = [];
  const warnings: string[] = [];
  const parsedRows: ParsedImportRow[] = [];

  for (const row of rawRows) {
    const date = parseFlexibleDate(row.dateStr);
    const acft = parseAircraftCode(row.acftStr, customAircraftNames);
    const duty = parseDutyPosition(row.dutyStr);
    const timeTenths = parseTimeFlownTenths(row.timeFlownStr);

    const rawCond = row.conditionStr.trim();
    const condition = rawCond ? parseImportCondition(rawCond) : null;

    const rawMission = row.missionStr.trim();
    const parsedMission = rawMission ? parseMissionSymbol(rawMission) : null;

    const rowIssues: string[] = [];
    if (!date) rowIssues.push(`invalid date '${row.dateStr}'`);
    if (!acft) rowIssues.push(`unrecognized aircraft '${row.acftStr}'`);
    if (!duty) rowIssues.push(`unrecognized duty '${row.dutyStr}'`);
    if (timeTenths === null || timeTenths <= 0) rowIssues.push(`invalid time '${row.timeFlownStr}'`);
    if (rawCond && !condition) rowIssues.push(`unrecognized condition '${row.conditionStr}'`);
    if (rawMission && !parsedMission) rowIssues.push(`unrecognized mission '${row.missionStr}'`);

    if (rowIssues.length > 0 || !date || !acft || !duty || timeTenths === null) {
      unparsedRows.push(`Row ${row.rowNumber}: ${rowIssues.join(', ')}`);
      continue;
    }

    const isSimulator =
      isSimulatorOnlyAircraft(acft) ||
      row.acftStr.toUpperCase().includes('SIM') ||
      row.dutyStr.toUpperCase().includes('SIM');

    if (condition === 'NVS' && !isAH64Aircraft(acft)) {
      unparsedRows.push(`Row ${row.rowNumber}: NVS condition is not valid for ${acft}`);
      continue;
    }

    const missionSymbol = parsedMission ?? defaultMissionSymbol;
    const usedMissionFallback = parsedMission === null;

    parsedRows.push({
      rowNumber: row.rowNumber,
      raw: row,
      date,
      aircraftType: acft,
      dutyPosition: duty,
      missionSymbol,
      usedMissionFallback,
      condition,
      timeFlownTenths: timeTenths,
      isSimulator,
    });
  }

  // Group strictly by 4 normalized fields: Date + Aircraft + Duty + Mission
  const groupMap = new Map<string, ParsedImportRow[]>();
  for (const row of parsedRows) {
    const key = `${row.date}||${row.aircraftType}||${row.dutyPosition}||${row.missionSymbol}`;
    const list = groupMap.get(key) ?? [];
    list.push(row);
    groupMap.set(key, list);
  }

  const createdRecords: FlightRecord[] = [];
  const pendingAH64Seats: PendingAH64SeatItem[] = [];
  const validationErrors: string[] = [];
  let missionFallbackRecordCount = 0;

  for (const groupRows of groupMap.values()) {
    const first = groupRows[0];
    const isSimulator = groupRows.some((r) => r.isSimulator);
    const recordType = isSimulator ? 'SIMULATOR' : 'AIRCRAFT';
    const tailNumber = isSimulator ? 'SIM' : '';

    let totalTenths = 0;
    let dayTenths = 0;
    let nightTenths = 0;
    let nvgTenths = 0;
    let wxTenths = 0;
    let hoodTenths = 0;
    let nvsTenths = 0;

    for (const r of groupRows) {
      totalTenths += r.timeFlownTenths;
      switch (r.condition) {
        case 'DAY':
          dayTenths += r.timeFlownTenths;
          break;
        case 'NIGHT':
          nightTenths += r.timeFlownTenths;
          break;
        case 'NVG':
          nvgTenths += r.timeFlownTenths;
          break;
        case 'WX':
          wxTenths += r.timeFlownTenths;
          break;
        case 'HOOD':
          hoodTenths += r.timeFlownTenths;
          break;
        case 'NVS':
          nvsTenths += r.timeFlownTenths;
          break;
        case null:
          break;
      }
    }

    if (groupRows.every((r) => r.usedMissionFallback)) {
      missionFallbackRecordCount += 1;
    }

    // NEVER silently assign FRONT_SEAT for AH-64 records
    const seatPosition: SeatPosition = 'NONE';
    const record: FlightRecord = {
      date: first.date,
      recordType,
      aircraftType: first.aircraftType,
      customSimulatorName: '',
      tailNumber,
      dutyPosition: first.dutyPosition,
      missionSymbol: first.missionSymbol,
      totalTenths,
      dayTenths,
      nightTenths,
      nvgTenths,
      wxTenths,
      hoodTenths,
      nvsTenths,
      seatPosition,
      isExtension: false,
      iterations: {},
      departure: '',
      destination: '',
      remarks: '',
    };

    const recordIndex = createdRecords.length;
    createdRecords.push(record);

    if (isAH64Aircraft(first.aircraftType)) {
      pendingAH64Seats.push({
        recordIndex,
        date: first.date,
        aircraftType: first.aircraftType,
        dutyPosition: first.dutyPosition,
        missionSymbol: first.missionSymbol,
        totalHours: tenthsToHours(totalTenths),
        recordType,
        seatPosition: 'NONE',
      });
    } else {
      const check = validateFlightRecord(record);
      if (!check.ok) {
        validationErrors.push(`${record.date} ${record.aircraftType}: ${check.message}`);
      }
    }
  }

  if (missionFallbackRecordCount > 0) {
    warnings.push(
      `${missionFallbackRecordCount} grouped record(s) had no Mission column/value and defaulted to '${defaultMissionSymbol}'.`
    );
  }
  if (pendingAH64Seats.length > 0) {
    warnings.push(
      `${pendingAH64Seats.length} AH-64 record(s) require Seat Position selection before importing.`
    );
  }

  // Aggregate summary totals in integer tenths
  let totalTenthsSum = 0;
  let flightTenthsSum = 0;
  let simTenthsSum = 0;
  let simRecordCount = 0;

  const acftTenthsMap = new Map<AircraftCode, number>();
  const condTenths: Record<FlightConditionKey, number> = {
    DAY: 0,
    NIGHT: 0,
    NVG: 0,
    WX: 0,
    HOOD: 0,
    NVS: 0,
  };

  for (const rec of createdRecords) {
    totalTenthsSum += rec.totalTenths;
    if (rec.recordType === 'AIRCRAFT') {
      flightTenthsSum += rec.totalTenths;
    } else {
      simTenthsSum += rec.totalTenths;
      simRecordCount += 1;
    }

    acftTenthsMap.set(rec.aircraftType, (acftTenthsMap.get(rec.aircraftType) ?? 0) + rec.totalTenths);
    condTenths.DAY += rec.dayTenths;
    condTenths.NIGHT += rec.nightTenths;
    condTenths.NVG += rec.nvgTenths;
    condTenths.WX += rec.wxTenths;
    condTenths.HOOD += rec.hoodTenths;
    condTenths.NVS += rec.nvsTenths;
  }

  const hoursByAircraft: Record<string, number> = {};
  for (const [acft, tenths] of acftTenthsMap.entries()) {
    hoursByAircraft[acft] = tenthsToHours(tenths);
  }

  return {
    totalRowsProcessed: rawRows.length,
    validRowsCount: parsedRows.length,
    recordsToCreateCount: createdRecords.length,
    totalHours: tenthsToHours(totalTenthsSum),
    flightHours: tenthsToHours(flightTenthsSum),
    simulatorHours: tenthsToHours(simTenthsSum),
    simulatorRecordCount: simRecordCount,
    missionFallbackRecordCount,
    hoursByAircraft,
    hoursByCondition: {
      DAY: tenthsToHours(condTenths.DAY),
      NIGHT: tenthsToHours(condTenths.NIGHT),
      NVG: tenthsToHours(condTenths.NVG),
      WX: tenthsToHours(condTenths.WX),
      HOOD: tenthsToHours(condTenths.HOOD),
      NVS: tenthsToHours(condTenths.NVS),
    },
    unparsedRows,
    warnings,
    validationErrors,
    pendingAH64Seats,
    groupedRecords: createdRecords,
  };
}

/**
 * Applies user-selected seat assignments for AH-64 records and validates every grouped record
 * before committing to IndexedDB.
 */
export function applyAH64SeatsAndValidate(
  records: readonly FlightRecord[],
  seatAssignments: ReadonlyMap<number, SeatPosition>
): { ok: true; records: FlightRecord[] } | { ok: false; errors: string[] } {
  const errors: string[] = [];
  const updated: FlightRecord[] = records.map((rec, idx) => {
    const assignedSeat = seatAssignments.get(idx) ?? rec.seatPosition;
    const nextRec: FlightRecord = { ...rec, seatPosition: assignedSeat };
    const result = validateFlightRecord(nextRec);
    if (!result.ok) {
      errors.push(`Record #${idx + 1} (${rec.date} ${rec.aircraftType}): ${result.message}`);
    }
    return nextRec;
  });

  if (errors.length > 0) {
    return { ok: false, errors };
  }
  return { ok: true, records: updated };
}
