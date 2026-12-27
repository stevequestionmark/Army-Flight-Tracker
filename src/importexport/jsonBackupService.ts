import { db as defaultDb, type FlightTrackerDatabase } from '../db/database';
import { createDefaultAppSettings, createDefaultRequirementSettings } from '../db/seed';
import {
  createDefaultAcademicItems,
  createDefaultAdminRequirements,
  createDefaultCBATOItems,
  createDefaultOAATSItems,
  type AcademicItem,
  type AdminRequirementItem,
  type CBATOChecklistItem,
  type OAATSChecklistItem,
} from '../domain/models/academics';
import {
  isBuiltInAircraft,
  normalizeAircraftDesignation,
  parseAircraftCode,
  type AircraftCode,
  type CustomAircraftDefinition,
} from '../domain/models/aircraft';
import {
  parseDutyPosition,
  parseMissionSymbol,
  parseSeatPosition,
  tenthsToHours,
  type AppSettings,
  type FlightConditionKey,
  type FlightRecord,
  type GrandTotalScope,
  type IterationCounterDefinition,
  type RequirementSettings,
  type RequirementTrackingPeriod,
  type ThemeMode,
} from '../domain/models/aviation';
import {
  createDefaultCurrencies,
  type CurrencyDefinition,
  type CurrencyRuleType,
} from '../domain/models/currency';
import { epochDayToIso, isValidIsoDate, todayIsoDate } from '../domain/services/dateUtils';

export const PWA_BACKUP_SCHEMA_VERSION = 2;

export interface PwaBackupContainerV2 {
  schemaVersion: 2;
  app: 'ArmyAviationFlightTrackerPWA';
  exportedAt: string;
  flights: FlightRecord[];
  requirementSettings: RequirementSettings;
  appSettings: AppSettings;
  currencies: CurrencyDefinition[];
  iterationCounters: IterationCounterDefinition[];
  academicItems: AcademicItem[];
  cbatoItems: CBATOChecklistItem[];
  adminRequirements: AdminRequirementItem[];
  oaatsItems: OAATSChecklistItem[];
  customAircraft?: CustomAircraftDefinition[];
}

export interface ParsedBackupPreview {
  sourceSchemaVersion: 1 | 2;
  sourcePlatform: 'Android v1' | 'PWA v2';
  exportedAt: string;
  flightCount: number;
  totalHours: number;
  defaultAircraft: AircraftCode;
  currencyCount: number;
  oaatsCount: number;
  warnings: string[];
  normalized: PwaBackupContainerV2;
}

export type BackupParseResult =
  | { ok: true; preview: ParsedBackupPreview }
  | { ok: false; message: string };

export type BackupRestoreResult =
  | {
      ok: true;
      verifiedFlightCount: number;
      verifiedTotalHours: number;
      sourcePlatform: 'Android v1' | 'PWA v2';
    }
  | { ok: false; message: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function asNumber(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function asNullableNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function asBoolean(value: unknown, fallback = false): boolean {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  return fallback;
}

function parseIterationsObject(raw: unknown): Record<string, number> {
  if (typeof raw === 'string') {
    try {
      const parsed: unknown = JSON.parse(raw);
      return parseIterationsObject(parsed);
    } catch {
      return {};
    }
  }
  if (!isRecord(raw)) return {};
  const result: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (typeof v === 'number' && Number.isFinite(v) && v >= 0) {
      result[k] = Math.trunc(v);
    }
  }
  return result;
}

function normalizeCondition(raw: unknown): FlightConditionKey | null {
  if (typeof raw !== 'string') return null;
  const upper = raw.trim().toUpperCase();
  const valid: FlightConditionKey[] = ['DAY', 'NIGHT', 'NVG', 'WX', 'HOOD', 'NVS'];
  return valid.includes(upper as FlightConditionKey) ? (upper as FlightConditionKey) : null;
}

function normalizeRuleType(raw: unknown): CurrencyRuleType {
  const upper = asString(raw).toUpperCase();
  if (upper === 'OVERALL_FLIGHT_DATE_BASED') return 'OVERALL_FLIGHT_DATE_BASED';
  if (upper === 'ITERATION_BASED') return 'ITERATION_BASED';
  return 'HOUR_BASED';
}

function normalizeThemeMode(raw: unknown): ThemeMode {
  const upper = asString(raw).toUpperCase();
  if (upper === 'LIGHT' || upper === 'DARK' || upper === 'OLIVE_BRASS') return upper;
  return 'SYSTEM';
}

function normalizeGrandTotalScope(raw: unknown): GrandTotalScope {
  return asString(raw).toUpperCase() === 'DUTY_MISSION' ? 'DUTY_MISSION' : 'ALL_TIME';
}

function normalizeNightPeriod(raw: unknown): RequirementTrackingPeriod {
  return asString(raw).toUpperCase() === 'SEMI_ANNUAL' ? 'SEMI_ANNUAL' : 'ANNUAL';
}

function parseIsoOrEpochDay(isoVal: unknown, epochVal: unknown): string | null {
  if (typeof isoVal === 'string' && isValidIsoDate(isoVal)) return isoVal;
  if (typeof epochVal === 'number' && Number.isFinite(epochVal)) {
    return epochDayToIso(Math.trunc(epochVal));
  }
  return null;
}

/**
 * Exports all IndexedDB tables into a versioned PWA v2 JSON backup container.
 */
export async function createJsonBackup(
  database: FlightTrackerDatabase = defaultDb
): Promise<PwaBackupContainerV2> {
  const [
    flights,
    reqSettings,
    appSettings,
    currencies,
    iterationCounters,
    academicItems,
    cbatoItems,
    adminRequirements,
    oaatsItems,
    customAircraft,
  ] = await Promise.all([
    database.flightEntries.toArray(),
    database.requirementSettings.get(1),
    database.appSettings.get(1),
    database.currencyDefinitions.toArray(),
    database.iterationCounterDefinitions.toArray(),
    database.academicItems.toArray(),
    database.cbatoItems.toArray(),
    database.adminRequirements.toArray(),
    database.oaatsItems.toArray(),
    database.customAircraft.orderBy('name').toArray(),
  ]);

  return {
    schemaVersion: PWA_BACKUP_SCHEMA_VERSION,
    app: 'ArmyAviationFlightTrackerPWA',
    exportedAt: new Date().toISOString(),
    flights,
    requirementSettings: reqSettings ?? createDefaultRequirementSettings(),
    appSettings: appSettings ?? createDefaultAppSettings(),
    currencies,
    iterationCounters,
    academicItems,
    cbatoItems,
    adminRequirements,
    oaatsItems,
    customAircraft,
  };
}

/**
 * Parses and validates either a PWA v2 backup or an existing Android v1 backup
 * without modifying the database.
 */
export function parseAndValidateBackupJson(jsonText: string): BackupParseResult {
  let raw: unknown;
  try {
    raw = JSON.parse(jsonText);
  } catch {
    return { ok: false, message: 'Invalid backup file: could not parse JSON.' };
  }

  if (!isRecord(raw)) {
    return { ok: false, message: 'Invalid backup file: root JSON value must be an object.' };
  }

  const schemaVersion = raw.schemaVersion;
  if (schemaVersion !== 1 && schemaVersion !== 2) {
    return {
      ok: false,
      message: `Unsupported backup schema version: ${String(schemaVersion ?? 'missing')}. Expected version 1 (Android) or 2 (PWA).`,
    };
  }

  if (!Array.isArray(raw.flights)) {
    return { ok: false, message: 'Invalid backup file: missing flights array.' };
  }

  const warnings: string[] = [];
  const isAndroidV1 = schemaVersion === 1;
  const exportedAt = asString(raw.exportedAt, new Date().toISOString());

  // 0. Custom Aircraft (deduplicated case-insensitively; excludes built-in designations)
  const customAircraftMap = new Map<string, string>();
  const registerCustomAircraft = (rawName: string): AircraftCode | null => {
    const clean = normalizeAircraftDesignation(rawName);
    if (!clean) return null;
    const builtIn = parseAircraftCode(clean);
    if (builtIn) return builtIn;
    const key = clean.toUpperCase();
    const existing = customAircraftMap.get(key);
    if (existing) return existing;
    customAircraftMap.set(key, clean);
    return clean;
  };

  if (Array.isArray(raw.customAircraft)) {
    for (const entry of raw.customAircraft) {
      if (typeof entry === 'string') {
        registerCustomAircraft(entry);
      } else if (isRecord(entry) && typeof entry.name === 'string') {
        registerCustomAircraft(entry.name);
      }
    }
  }

  // 1. Flights
  const flights: FlightRecord[] = [];
  for (let i = 0; i < raw.flights.length; i++) {
    const entry = raw.flights[i];
    if (!isRecord(entry)) {
      return { ok: false, message: `Invalid flight entry at index ${i}.` };
    }
    const date = parseIsoOrEpochDay(entry.date, entry.dateEpochDay);
    if (!date) {
      return { ok: false, message: `Flight entry #${i + 1} has an invalid or missing date.` };
    }
    const rawAcft = asString(entry.aircraftType);
    const parsedAcft =
      parseAircraftCode(rawAcft, Array.from(customAircraftMap.values())) ??
      registerCustomAircraft(rawAcft);
    if (!parsedAcft) {
      warnings.push(`Flight #${i + 1}: missing aircraft designation, defaulted to UH-60M.`);
    }
    const aircraftType: AircraftCode = parsedAcft ?? 'UH-60M';
    const recordType = asString(entry.recordType).toUpperCase().includes('SIM') ? 'SIMULATOR' : 'AIRCRAFT';
    const dutyPosition = parseDutyPosition(asString(entry.dutyPosition)) ?? 'PI';
    const rawMission = asString(entry.missionSymbol, 'T').trim().toUpperCase();
    const missionSymbol = parseMissionSymbol(rawMission) ?? (rawMission || 'T');

    flights.push({
      date,
      recordType,
      aircraftType,
      customSimulatorName: asString(entry.customSimulatorName, ''),
      tailNumber: asString(entry.tailNumber, ''),
      dutyPosition,
      missionSymbol,
      totalTenths: Math.max(0, Math.trunc(asNumber(entry.totalTenths, 0))),
      dayTenths: Math.max(0, Math.trunc(asNumber(entry.dayTenths, 0))),
      nightTenths: Math.max(0, Math.trunc(asNumber(entry.nightTenths, 0))),
      nvgTenths: Math.max(0, Math.trunc(asNumber(entry.nvgTenths, 0))),
      wxTenths: Math.max(0, Math.trunc(asNumber(entry.wxTenths, 0))),
      hoodTenths: Math.max(0, Math.trunc(asNumber(entry.hoodTenths, 0))),
      nvsTenths: Math.max(0, Math.trunc(asNumber(entry.nvsTenths, 0))),
      seatPosition: parseSeatPosition(asString(entry.seatPosition, 'NONE')),
      isExtension: asBoolean(entry.isExtension, false),
      iterations: parseIterationsObject(entry.iterations ?? entry.iterationsJson),
      departure: asString(entry.departure, ''),
      destination: asString(entry.destination, ''),
      remarks: asString(entry.remarks, ''),
    });
  }

  // 2. App Settings
  const defaultApp = createDefaultAppSettings();
  const rawApp = isRecord(raw.appSettings) ? raw.appSettings : {};
  const rawDefaultAcft = asString(rawApp.defaultAircraft);
  const resolvedDefaultAcft =
    parseAircraftCode(rawDefaultAcft, Array.from(customAircraftMap.values())) ??
    registerCustomAircraft(rawDefaultAcft) ??
    defaultApp.defaultAircraft;
  const appSettings: AppSettings = {
    id: 1,
    defaultAircraft: resolvedDefaultAcft,
    birthMonth: Math.min(12, Math.max(1, Math.trunc(asNumber(rawApp.birthMonth, defaultApp.birthMonth)))),
    defaultDuty: parseDutyPosition(asString(rawApp.defaultDuty)) ?? defaultApp.defaultDuty,
    homeAirport: asString(rawApp.homeAirport, defaultApp.homeAirport),
    defaultMissionSymbol: parseMissionSymbol(asString(rawApp.defaultMissionSymbol)) ?? defaultApp.defaultMissionSymbol,
    themeMode: normalizeThemeMode(rawApp.themeMode),
    grandTotalScope: normalizeGrandTotalScope(rawApp.grandTotalScope),
  };

  // 3. Requirement Settings
  const defaultReq = createDefaultRequirementSettings();
  const rawReq = isRecord(raw.requirementSettings) ? raw.requirementSettings : {};
  const requirementSettings: RequirementSettings = {
    id: 1,
    semiannualTotalHours: asNumber(rawReq.semiannualTotalHours, defaultReq.semiannualTotalHours),
    semiannualNightHours: asNumber(rawReq.semiannualNightHours, defaultReq.semiannualNightHours),
    nightTrackingPeriod: normalizeNightPeriod(rawReq.nightTrackingPeriod),
    semiannualNvgHours: asNumber(rawReq.semiannualNvgHours, defaultReq.semiannualNvgHours),
    semiannualWxHours: asNumber(rawReq.semiannualWxHours, defaultReq.semiannualWxHours),
    semiannualHoodHours: asNumber(rawReq.semiannualHoodHours, defaultReq.semiannualHoodHours),
    semiannualHWxHours: asNumber(rawReq.semiannualHWxHours, defaultReq.semiannualHWxHours),
    annualSimHours: rawReq.annualSimHours === undefined ? defaultReq.annualSimHours : asNullableNumber(rawReq.annualSimHours),
    semiannualSimHours:
      rawReq.semiannualSimHours === undefined ? defaultReq.semiannualSimHours : asNullableNumber(rawReq.semiannualSimHours),
    ah64FrontSeatHours: asNumber(rawReq.ah64FrontSeatHours, defaultReq.ah64FrontSeatHours),
    ah64BackSeatHours: asNumber(rawReq.ah64BackSeatHours, defaultReq.ah64BackSeatHours),
    ah64FrontSeatSimHours: asNumber(rawReq.ah64FrontSeatSimHours, defaultReq.ah64FrontSeatSimHours),
    ah64BackSeatSimHours: asNumber(rawReq.ah64BackSeatSimHours, defaultReq.ah64BackSeatSimHours),
    warningThresholdDays: Math.max(0, Math.trunc(asNumber(rawReq.warningThresholdDays, defaultReq.warningThresholdDays))),
  };

  // 4. Currencies
  const currencies: CurrencyDefinition[] =
    Array.isArray(raw.currencies) && raw.currencies.length > 0
      ? raw.currencies
          .filter(isRecord)
          .map((c) => ({
            name: asString(c.name, 'Custom Currency'),
            ruleType: normalizeRuleType(c.ruleType),
            lookbackDays: Math.max(1, Math.trunc(asNumber(c.lookbackDays, 60))),
            minimumHours: Math.max(0, asNumber(c.minimumHours, 0)),
            minimumIterations: Math.max(0, Math.trunc(asNumber(c.minimumIterations, 0))),
            targetCondition: normalizeCondition(c.targetCondition),
            targetIterationName: typeof c.targetIterationName === 'string' && c.targetIterationName.trim() ? c.targetIterationName.trim() : null,
            targetAircraft:
              parseAircraftCode(asString(c.targetAircraft), Array.from(customAircraftMap.values())) ??
              registerCustomAircraft(asString(c.targetAircraft)),
            targetDuty: parseDutyPosition(asString(c.targetDuty)),
            warningThresholdDays: Math.max(0, Math.trunc(asNumber(c.warningThresholdDays, 15))),
            isEnabled: asBoolean(c.isEnabled, true),
            isSystemDefault: asBoolean(c.isSystemDefault, false),
          }))
      : createDefaultCurrencies();

  // 5. Iteration Counters
  const iterationCounters: IterationCounterDefinition[] =
    Array.isArray(raw.iterationCounters) && raw.iterationCounters.length > 0
      ? raw.iterationCounters.filter(isRecord).map((ic) => ({
          name: asString(ic.name, 'Hoist'),
          isEnabled: asBoolean(ic.isEnabled, true),
        }))
      : [{ name: 'Hoist', isEnabled: true }];

  // 6. Academic Items (merge with defaults so no required item is ever missing)
  const academicMap = new Map<string, AcademicItem>(
    createDefaultAcademicItems().map((item) => [item.id, item])
  );
  if (Array.isArray(raw.academicItems)) {
    for (const entry of raw.academicItems) {
      if (!isRecord(entry)) continue;
      const id = asString(entry.id);
      if (!id) continue;
      const existing = academicMap.get(id);
      const category = asString(entry.category, existing?.category ?? 'ANNUAL_ACADEMICS') === 'APART'
        ? 'APART'
        : 'ANNUAL_ACADEMICS';
      academicMap.set(id, {
        id,
        category,
        title: asString(entry.title, existing?.title ?? id),
        completionDate: parseIsoOrEpochDay(entry.completionDate, entry.completionDateEpochDay),
        remarks: asString(entry.remarks, ''),
      });
    }
  }
  const academicItems = Array.from(academicMap.values());

  // 7. CBAT-O Items
  const cbatoItems: CBATOChecklistItem[] =
    Array.isArray(raw.cbatoItems) && raw.cbatoItems.length > 0
      ? raw.cbatoItems.filter(isRecord).map((c, idx) => ({
          id: Math.trunc(asNumber(c.id, idx + 1)),
          label: asString(c.label, `Item ${idx + 1}`),
          isChecked: asBoolean(c.isChecked, false),
        }))
      : createDefaultCBATOItems();

  // 8. Admin Requirements
  const adminRequirements: AdminRequirementItem[] =
    Array.isArray(raw.adminRequirements) && raw.adminRequirements.length > 0
      ? raw.adminRequirements.filter(isRecord).map((a, idx) => ({
          key: asString(a.key, `CUSTOM_${idx + 1}`),
          name: asString(a.name, 'Requirement'),
          description: asString(a.description, ''),
          completionDate: parseIsoOrEpochDay(a.completionDate, a.completionDateEpochDay),
          expirationDate: parseIsoOrEpochDay(a.expirationDate, a.expirationDateEpochDay),
          warningThresholdDays: Math.max(0, Math.trunc(asNumber(a.warningThresholdDays, 15))),
          remarks: asString(a.remarks, ''),
          isCustom: asBoolean(a.isCustom, false),
        }))
      : createDefaultAdminRequirements();

  // 9. OAATS Items (safely handles missing tabDescription from early Android v1 backups)
  const oaatsItems: OAATSChecklistItem[] =
    Array.isArray(raw.oaatsItems) && raw.oaatsItems.length > 0
      ? raw.oaatsItems.filter(isRecord).map((o, idx) => ({
          monthValue: Math.min(12, Math.max(1, Math.trunc(asNumber(o.monthValue, 10)))),
          sortOrder: Math.max(0, Math.trunc(asNumber(o.sortOrder, idx))),
          label: asString(o.label, ''),
          tabDescription: asString(o.tabDescription, ''),
          isChecked: asBoolean(o.isChecked, false),
        })).filter((o) => o.label.length > 0)
      : createDefaultOAATSItems();

  const customAircraft: CustomAircraftDefinition[] = Array.from(customAircraftMap.values())
    .filter((name) => !isBuiltInAircraft(name))
    .sort((a, b) => a.localeCompare(b))
    .map((name) => ({ name }));

  const totalTenths = flights.reduce((sum, f) => sum + f.totalTenths, 0);

  const normalized: PwaBackupContainerV2 = {
    schemaVersion: PWA_BACKUP_SCHEMA_VERSION,
    app: 'ArmyAviationFlightTrackerPWA',
    exportedAt,
    flights,
    requirementSettings,
    appSettings,
    currencies,
    iterationCounters,
    academicItems,
    cbatoItems,
    adminRequirements,
    oaatsItems,
    customAircraft,
  };

  return {
    ok: true,
    preview: {
      sourceSchemaVersion: isAndroidV1 ? 1 : 2,
      sourcePlatform: isAndroidV1 ? 'Android v1' : 'PWA v2',
      exportedAt,
      flightCount: flights.length,
      totalHours: tenthsToHours(totalTenths),
      defaultAircraft: appSettings.defaultAircraft,
      currencyCount: currencies.length,
      oaatsCount: oaatsItems.length,
      warnings,
      normalized,
    },
  };
}

/**
 * Atomically replaces all local IndexedDB tables with a previously validated backup preview,
 * then reads back committed flights to verify integrity.
 * If any error occurs inside the transaction, IndexedDB rolls back and leaves prior data intact.
 */
export async function commitBackupRestore(
  preview: ParsedBackupPreview,
  database: FlightTrackerDatabase = defaultDb
): Promise<BackupRestoreResult> {
  try {
    const data = preview.normalized;
    await database.transaction(
      'rw',
      [
        database.flightEntries,
        database.requirementSettings,
        database.appSettings,
        database.currencyDefinitions,
        database.iterationCounterDefinitions,
        database.academicItems,
        database.cbatoItems,
        database.adminRequirements,
        database.oaatsItems,
        database.customAircraft,
      ],
      async () => {
        await database.flightEntries.clear();
        if (data.flights.length > 0) {
          await database.flightEntries.bulkAdd(
            data.flights.map(({ id: _unused, ...rest }) => {
              void _unused;
              return rest as FlightRecord;
            })
          );
        }

        await database.requirementSettings.put({ ...data.requirementSettings, id: 1 });
        await database.appSettings.put({ ...data.appSettings, id: 1 });

        await database.currencyDefinitions.clear();
        if (data.currencies.length > 0) {
          await database.currencyDefinitions.bulkAdd(
            data.currencies.map(({ id: _unused, ...rest }) => {
              void _unused;
              return rest as CurrencyDefinition;
            })
          );
        }

        await database.iterationCounterDefinitions.clear();
        if (data.iterationCounters.length > 0) {
          await database.iterationCounterDefinitions.bulkAdd(
            data.iterationCounters.map(({ id: _unused, ...rest }) => {
              void _unused;
              return rest as IterationCounterDefinition;
            })
          );
        }

        await database.academicItems.clear();
        if (data.academicItems.length > 0) {
          await database.academicItems.bulkPut(data.academicItems);
        }

        await database.cbatoItems.clear();
        if (data.cbatoItems.length > 0) {
          await database.cbatoItems.bulkPut(data.cbatoItems);
        }

        await database.adminRequirements.clear();
        if (data.adminRequirements.length > 0) {
          await database.adminRequirements.bulkAdd(
            data.adminRequirements.map(({ id: _unused, ...rest }) => {
              void _unused;
              return rest as AdminRequirementItem;
            })
          );
        }

        await database.oaatsItems.clear();
        if (data.oaatsItems.length > 0) {
          await database.oaatsItems.bulkAdd(
            data.oaatsItems.map(({ id: _unused, ...rest }) => {
              void _unused;
              return rest as OAATSChecklistItem;
            })
          );
        }

        await database.customAircraft.clear();
        if (data.customAircraft && data.customAircraft.length > 0) {
          await database.customAircraft.bulkAdd(
            data.customAircraft.map(({ name }) => ({ name }))
          );
        }
      }
    );

    // Read back committed flights to verify restoration
    const committedFlights = await database.flightEntries.toArray();
    const committedTenths = committedFlights.reduce((sum, f) => sum + f.totalTenths, 0);

    return {
      ok: true,
      verifiedFlightCount: committedFlights.length,
      verifiedTotalHours: tenthsToHours(committedTenths),
      sourcePlatform: preview.sourcePlatform,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown database restore error';
    return { ok: false, message: `Restore failed (existing data preserved): ${message}` };
  }
}

export function getBackupFilename(): string {
  return `ArmyFlightTracker_Backup_${todayIsoDate()}.json`;
}
