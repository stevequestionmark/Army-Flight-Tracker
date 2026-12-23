import type { AircraftCode } from '../domain/models/aircraft';
import type {
  DutyPositionCode,
  FlightConditionKey,
  FlightRecord,
  SeatPosition,
} from '../domain/models/aviation';

export interface RawImportRow {
  rowNumber: number;
  dateStr: string;
  acftStr: string;
  dutyStr: string;
  conditionStr: string;
  missionStr: string;
  timeFlownStr: string;
  totalStr: string; // Kept for diagnostics only — ALWAYS ignored in calculations
}

export interface ParsedImportRow {
  rowNumber: number;
  raw: RawImportRow;
  date: string; // ISO YYYY-MM-DD
  aircraftType: AircraftCode;
  dutyPosition: DutyPositionCode;
  missionSymbol: string;
  usedMissionFallback: boolean;
  condition: FlightConditionKey | null;
  timeFlownTenths: number;
  isSimulator: boolean;
}

export interface PendingAH64SeatItem {
  recordIndex: number;
  date: string;
  aircraftType: AircraftCode;
  dutyPosition: DutyPositionCode;
  missionSymbol: string;
  totalHours: number;
  recordType: 'AIRCRAFT' | 'SIMULATOR';
  seatPosition: SeatPosition;
}

export interface ImportVerificationSummary {
  totalRowsProcessed: number;
  validRowsCount: number;
  recordsToCreateCount: number;
  totalHours: number;
  flightHours: number;
  simulatorHours: number;
  simulatorRecordCount: number;
  missionFallbackRecordCount: number;
  hoursByAircraft: Record<string, number>;
  hoursByCondition: Record<FlightConditionKey, number>;
  unparsedRows: string[];
  warnings: string[];
  validationErrors: string[];
  pendingAH64Seats: PendingAH64SeatItem[];
  groupedRecords: FlightRecord[];
  usedOcr?: boolean;
  ocrFailedPages?: number[];
  sourceSheetName?: string;
}

export interface ImportProgress {
  stage: 'reading' | 'extracting' | 'ocr' | 'grouping';
  message: string;
  currentPage?: number;
  totalPages?: number;
}
