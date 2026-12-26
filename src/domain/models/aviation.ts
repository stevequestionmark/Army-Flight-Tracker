import type { AircraftCode } from './aircraft';

export type RecordType = 'AIRCRAFT' | 'SIMULATOR';

export type SeatPosition = 'FRONT_SEAT' | 'BACK_SEAT' | 'NONE';

export const SEAT_POSITION_LABELS: Record<SeatPosition, string> = {
  FRONT_SEAT: 'Front Seat',
  BACK_SEAT: 'Back Seat',
  NONE: 'None',
};

export function parseSeatPosition(value: string | null | undefined): SeatPosition {
  if (!value) return 'NONE';
  const clean = value.trim().toUpperCase();
  if (clean.includes('FRONT') || clean === 'FS') return 'FRONT_SEAT';
  if (clean.includes('BACK') || clean === 'BS' || clean.includes('REAR')) return 'BACK_SEAT';
  return 'NONE';
}

export type DutyPositionCode = 'PC' | 'PI' | 'IP' | 'SP' | 'CP' | 'UT' | 'IE' | 'MP' | 'ME';

export interface DutyPositionDefinition {
  code: DutyPositionCode;
  title: string;
}

export const DUTY_POSITIONS: readonly DutyPositionDefinition[] = [
  { code: 'PC', title: 'Pilot in Command' },
  { code: 'PI', title: 'Pilot' },
  { code: 'IP', title: 'Instructor Pilot' },
  { code: 'SP', title: 'Standardization Pilot' },
  { code: 'CP', title: 'Co-Pilot' },
  { code: 'UT', title: 'Unit Trainer' },
  { code: 'IE', title: 'Instrument Examiner' },
  { code: 'MP', title: 'Maintenance Pilot' },
  { code: 'ME', title: 'Maintenance Evaluator' },
] as const;

export const DUTY_POSITION_MAP: ReadonlyMap<DutyPositionCode, DutyPositionDefinition> = new Map(
  DUTY_POSITIONS.map((d) => [d.code, d])
);

export function parseDutyPosition(raw: string | null | undefined): DutyPositionCode | null {
  if (!raw) return null;
  const clean = raw.trim().toUpperCase();
  if (clean === 'P') return 'PI';
  if (clean === 'C') return 'CP';
  const found = DUTY_POSITIONS.find((d) => d.code === clean);
  return found ? found.code : null;
}

export type MissionSymbolCode = 'A' | 'C' | 'D' | 'F' | 'S' | 'T' | 'X';

export interface MissionSymbolDefinition {
  code: MissionSymbolCode;
  title: string;
}

export const MISSION_SYMBOLS: readonly MissionSymbolDefinition[] = [
  { code: 'A', title: 'Acceptance Flight' },
  { code: 'C', title: 'Combat' },
  { code: 'D', title: 'Imminent Danger' },
  { code: 'F', title: 'MTF' },
  { code: 'S', title: 'Service' },
  { code: 'T', title: 'Training' },
  { code: 'X', title: 'Experimental' },
] as const;

export function parseMissionSymbol(raw: string | null | undefined): MissionSymbolCode | null {
  if (!raw) return null;
  const clean = raw.trim().toUpperCase();
  const found = MISSION_SYMBOLS.find((m) => m.code === clean);
  return found ? found.code : null;
}

export function getMissionDisplayName(code: string): string {
  const trimmed = code.trim();
  const found = parseMissionSymbol(trimmed);
  if (found) {
    return MISSION_SYMBOLS.find((m) => m.code === found)!.title;
  }
  return trimmed ? `Mission ${trimmed}` : 'Unknown';
}

export type FlightConditionKey = 'DAY' | 'NIGHT' | 'NVG' | 'WX' | 'HOOD' | 'NVS';

export interface FlightConditionDefinition {
  key: FlightConditionKey;
  code: string;
  displayName: string;
  ah64Only: boolean;
}

export const FLIGHT_CONDITIONS: readonly FlightConditionDefinition[] = [
  { key: 'DAY', code: 'D', displayName: 'Day', ah64Only: false },
  { key: 'NIGHT', code: 'N', displayName: 'Night', ah64Only: false },
  { key: 'NVG', code: 'NG', displayName: 'NVG', ah64Only: false },
  { key: 'WX', code: 'W', displayName: 'Wx', ah64Only: false },
  { key: 'HOOD', code: 'H', displayName: 'Hood', ah64Only: false },
  { key: 'NVS', code: 'NS', displayName: 'NVS', ah64Only: true },
] as const;

export function parseImportCondition(raw: string | null | undefined): FlightConditionKey | null {
  if (!raw) return null;
  const clean = raw.trim().toUpperCase();
  switch (clean) {
    case 'D':
    case 'DAY':
      return 'DAY';
    case 'N':
    case 'NIGHT':
      return 'NIGHT';
    case 'NG':
    case 'NVG':
      return 'NVG';
    case 'W':
    case 'WX':
    case 'WEATHER':
      return 'WX';
    case 'H':
    case 'HD':
    case 'HOOD':
      return 'HOOD';
    case 'NS':
    case 'NVS':
      return 'NVS';
    default:
      return null;
  }
}

export type RequirementTrackingPeriod = 'SEMI_ANNUAL' | 'ANNUAL';

export type ThemeMode =
  | 'SYSTEM'
  | 'LIGHT'
  | 'DARK'
  | 'NVG'
  | 'COCKPIT'
  | 'TACTICAL'
  | 'TOPOGRAPHIC';

export type GrandTotalScope = 'ALL_TIME' | 'DUTY_MISSION';

export type PeriodType = 'SEMI_ANNUAL_1' | 'SEMI_ANNUAL_2' | 'ANNUAL';

export interface RequirementPeriod {
  type: PeriodType;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  label: string;
}

export interface FlightRecord {
  id?: number;
  date: string; // ISO YYYY-MM-DD
  recordType: RecordType;
  aircraftType: AircraftCode;
  customSimulatorName: string; // Persisted custom sim model for UH-72B, C-12, etc.
  tailNumber: string;
  dutyPosition: DutyPositionCode;
  missionSymbol: string; // Authorized MissionSymbolCode (or legacy string preserved)
  totalTenths: number;
  dayTenths: number;
  nightTenths: number;
  nvgTenths: number;
  wxTenths: number;
  hoodTenths: number;
  nvsTenths: number;
  seatPosition: SeatPosition;
  isExtension: boolean;
  iterations: Record<string, number>;
  departure: string;
  destination: string;
  remarks: string;
}

export interface RequirementSettings {
  id: number; // singleton 1
  semiannualTotalHours: number;
  semiannualNightHours: number;
  nightTrackingPeriod: RequirementTrackingPeriod;
  semiannualNvgHours: number;
  semiannualWxHours: number;
  semiannualHoodHours: number;
  semiannualHWxHours: number;
  annualSimHours: number | null;
  semiannualSimHours: number | null;
  ah64FrontSeatHours: number;
  ah64BackSeatHours: number;
  ah64FrontSeatSimHours: number;
  ah64BackSeatSimHours: number;
  warningThresholdDays: number;
}

export interface AppSettings {
  id: number; // singleton 1
  defaultAircraft: AircraftCode;
  birthMonth: number; // 1..12
  defaultDuty: DutyPositionCode;
  homeAirport: string;
  defaultMissionSymbol: MissionSymbolCode;
  themeMode: ThemeMode;
  nvgScintillationEnabled?: boolean;
  grandTotalScope: GrandTotalScope;
}

export interface IterationCounterDefinition {
  id?: number;
  name: string;
  isEnabled: boolean;
}

export function hoursToTenths(hours: number): number {
  if (!Number.isFinite(hours)) return 0;
  return Math.round(hours * 10);
}

export function tenthsToHours(tenths: number): number {
  return tenths / 10;
}

export function formatTenths(tenths: number): string {
  return (tenths / 10).toFixed(1);
}

export function formatHours(hours: number): string {
  return (Math.round(hours * 10) / 10).toFixed(1);
}

export function getConditionTenthsSum(record: Pick<FlightRecord, 'dayTenths' | 'nightTenths' | 'nvgTenths' | 'wxTenths' | 'hoodTenths' | 'nvsTenths'>): number {
  return (
    record.dayTenths +
    record.nightTenths +
    record.nvgTenths +
    record.wxTenths +
    record.hoodTenths +
    record.nvsTenths
  );
}
