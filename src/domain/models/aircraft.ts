export type BuiltInAircraftCode =
  | 'UH-60A'
  | 'UH-60L'
  | 'UH-60M'
  | 'UH-60V'
  | 'HH-60L'
  | 'HH-60M'
  | 'UH-72A'
  | 'UH-72B'
  | 'CH-47F'
  | 'AH-64D'
  | 'AH-64E'
  | 'MV-75'
  | 'C-12'
  | 'OH-58A/C'
  | 'TH-67A'
  | '2B60L'
  | '2B60M'
  | '2B72A'
  | '2B47F'
  | '2B64D'
  | '2B64E'
  | '2B38'
  | '2B-38/TH-67FS';

/**
 * Supports all built-in aircraft/simulator codes as well as user-defined custom aircraft designations.
 */
export type AircraftCode = BuiltInAircraftCode | (string & {});

export interface CustomAircraftDefinition {
  id?: number;
  name: string;
}

export const CUSTOM_AIRCRAFT_OPTION = '__CUSTOM_AIRCRAFT__';

export interface AircraftDefinition {
  code: AircraftCode;
  enumKey: string; // Android enum name for v1 backup compatibility
  displayName: string;
  defaultSimVariant: AircraftCode | null;
  isFlyable: boolean;
  isHistorical: boolean;
  isSimulatorOnly: boolean;
  isAH64: boolean;
}

export const AIRCRAFT_DEFINITIONS: readonly AircraftDefinition[] = [
  { code: 'UH-60A', enumKey: 'UH_60A', displayName: 'UH-60A', defaultSimVariant: '2B60L', isFlyable: true, isHistorical: false, isSimulatorOnly: false, isAH64: false },
  { code: 'UH-60L', enumKey: 'UH_60L', displayName: 'UH-60L', defaultSimVariant: '2B60L', isFlyable: true, isHistorical: false, isSimulatorOnly: false, isAH64: false },
  { code: 'UH-60M', enumKey: 'UH_60M', displayName: 'UH-60M', defaultSimVariant: '2B60M', isFlyable: true, isHistorical: false, isSimulatorOnly: false, isAH64: false },
  { code: 'UH-60V', enumKey: 'UH_60V', displayName: 'UH-60V', defaultSimVariant: '2B60M', isFlyable: true, isHistorical: false, isSimulatorOnly: false, isAH64: false },
  { code: 'HH-60L', enumKey: 'HH_60L', displayName: 'HH-60L', defaultSimVariant: '2B60L', isFlyable: true, isHistorical: false, isSimulatorOnly: false, isAH64: false },
  { code: 'HH-60M', enumKey: 'HH_60M', displayName: 'HH-60M', defaultSimVariant: '2B60M', isFlyable: true, isHistorical: false, isSimulatorOnly: false, isAH64: false },
  { code: 'UH-72A', enumKey: 'UH_72A', displayName: 'UH-72A', defaultSimVariant: '2B72A', isFlyable: true, isHistorical: false, isSimulatorOnly: false, isAH64: false },
  { code: 'UH-72B', enumKey: 'UH_72B', displayName: 'UH-72B', defaultSimVariant: null, isFlyable: true, isHistorical: false, isSimulatorOnly: false, isAH64: false },
  { code: 'CH-47F', enumKey: 'CH_47F', displayName: 'CH-47F', defaultSimVariant: '2B47F', isFlyable: true, isHistorical: false, isSimulatorOnly: false, isAH64: false },
  { code: 'AH-64D', enumKey: 'AH_64D', displayName: 'AH-64D', defaultSimVariant: '2B64D', isFlyable: true, isHistorical: false, isSimulatorOnly: false, isAH64: true },
  { code: 'AH-64E', enumKey: 'AH_64E', displayName: 'AH-64E', defaultSimVariant: '2B64E', isFlyable: true, isHistorical: false, isSimulatorOnly: false, isAH64: true },
  { code: 'MV-75', enumKey: 'MV_75', displayName: 'MV-75', defaultSimVariant: null, isFlyable: true, isHistorical: false, isSimulatorOnly: false, isAH64: false },
  { code: 'C-12', enumKey: 'C_12', displayName: 'C-12', defaultSimVariant: null, isFlyable: true, isHistorical: false, isSimulatorOnly: false, isAH64: false },

  // Historical aircraft (retained for historical records, not selectable as new flyable aircraft)
  { code: 'OH-58A/C', enumKey: 'OH_58A_C', displayName: 'OH-58A/C', defaultSimVariant: '2B38', isFlyable: false, isHistorical: true, isSimulatorOnly: false, isAH64: false },
  { code: 'TH-67A', enumKey: 'TH_67A', displayName: 'TH-67A', defaultSimVariant: '2B-38/TH-67FS', isFlyable: false, isHistorical: true, isSimulatorOnly: false, isAH64: false },

  // Dedicated simulator variants
  { code: '2B60L', enumKey: 'SIM_2B60L', displayName: '2B60L', defaultSimVariant: null, isFlyable: false, isHistorical: false, isSimulatorOnly: true, isAH64: false },
  { code: '2B60M', enumKey: 'SIM_2B60M', displayName: '2B60M', defaultSimVariant: null, isFlyable: false, isHistorical: false, isSimulatorOnly: true, isAH64: false },
  { code: '2B72A', enumKey: 'SIM_2B72A', displayName: '2B72A', defaultSimVariant: null, isFlyable: false, isHistorical: false, isSimulatorOnly: true, isAH64: false },
  { code: '2B47F', enumKey: 'SIM_2B47F', displayName: '2B47F', defaultSimVariant: null, isFlyable: false, isHistorical: false, isSimulatorOnly: true, isAH64: false },
  { code: '2B64D', enumKey: 'SIM_2B64D', displayName: '2B64D', defaultSimVariant: null, isFlyable: false, isHistorical: false, isSimulatorOnly: true, isAH64: true },
  { code: '2B64E', enumKey: 'SIM_2B64E', displayName: '2B64E', defaultSimVariant: null, isFlyable: false, isHistorical: false, isSimulatorOnly: true, isAH64: true },
  { code: '2B38', enumKey: 'SIM_2B38', displayName: '2B38', defaultSimVariant: null, isFlyable: false, isHistorical: false, isSimulatorOnly: true, isAH64: false },
  { code: '2B-38/TH-67FS', enumKey: 'SIM_2B_38_TH67FS', displayName: '2B-38/TH-67FS', defaultSimVariant: null, isFlyable: false, isHistorical: false, isSimulatorOnly: true, isAH64: false },
] as const;

export const AIRCRAFT_MAP: ReadonlyMap<AircraftCode, AircraftDefinition> = new Map(
  AIRCRAFT_DEFINITIONS.map((def) => [def.code, def])
);

export const FLYABLE_AIRCRAFT: readonly AircraftDefinition[] = AIRCRAFT_DEFINITIONS.filter((d) => d.isFlyable);
export const SIMULATOR_VARIANTS: readonly AircraftDefinition[] = AIRCRAFT_DEFINITIONS.filter((d) => d.isSimulatorOnly);

export function normalizeAircraftDesignation(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ');
}

export function isBuiltInAircraft(code: string): boolean {
  return AIRCRAFT_MAP.has(code);
}

export function getAircraftDefinition(code: AircraftCode): AircraftDefinition {
  const builtIn = AIRCRAFT_MAP.get(code);
  if (builtIn) return builtIn;
  const clean = normalizeAircraftDesignation(code) || code;
  return {
    code: clean,
    enumKey: clean,
    displayName: clean,
    defaultSimVariant: null,
    isFlyable: true,
    isHistorical: false,
    isSimulatorOnly: false,
    isAH64: false,
  };
}

export function isAH64Aircraft(code: AircraftCode): boolean {
  return AIRCRAFT_MAP.get(code)?.isAH64 ?? false;
}

export function isSimulatorOnlyAircraft(code: AircraftCode): boolean {
  return AIRCRAFT_MAP.get(code)?.isSimulatorOnly ?? false;
}

export function getPrimaryFlyableForSimulator(simCode: AircraftCode, fallback: AircraftCode): AircraftCode {
  const fallbackDef = AIRCRAFT_MAP.get(fallback);
  if (fallbackDef?.isFlyable && fallbackDef.defaultSimVariant === simCode) {
    return fallback;
  }
  const match = FLYABLE_AIRCRAFT.find((a) => a.defaultSimVariant === simCode);
  return match ? match.code : fallback;
}

export function getSeriesGroup(code: AircraftCode): { label: string; types: ReadonlySet<AircraftCode> } {
  switch (code) {
    case 'UH-60A':
    case 'UH-60L':
    case 'HH-60L':
      return { label: 'UH/HH-60A/L', types: new Set<AircraftCode>(['UH-60A', 'UH-60L', 'HH-60L']) };
    case 'UH-60M':
    case 'UH-60V':
    case 'HH-60M':
      return { label: 'UH/HH-60M/V', types: new Set<AircraftCode>(['UH-60M', 'UH-60V', 'HH-60M']) };
    case 'AH-64D':
    case 'AH-64E':
      return { label: 'AH-64D/E', types: new Set<AircraftCode>(['AH-64D', 'AH-64E']) };
    default:
      return { label: code, types: new Set<AircraftCode>([code]) };
  }
}

/**
 * Normalizes raw aircraft text from imports, backups, or Android enum names.
 * Optionally checks user-defined custom aircraft designations (case-insensitive).
 */
export function parseAircraftCode(
  raw: string | null | undefined,
  customAircraft?: readonly string[]
): AircraftCode | null {
  if (!raw) return null;
  const trimmed = normalizeAircraftDesignation(raw);
  if (!trimmed) return null;

  const upper = trimmed.toUpperCase();
  const compact = upper.replace(/[\s\-_]/g, '');

  // Exact match by code or Android enumKey first
  for (const def of AIRCRAFT_DEFINITIONS) {
    if (def.code.toUpperCase() === upper || def.enumKey.toUpperCase() === upper) {
      return def.code;
    }
  }

  // Known compact aliases (DA 2408-12 / CAFRS / PDF / Excel variants)
  if (compact.includes('2B38/TH67FS') || compact.includes('TH67FS')) return '2B-38/TH-67FS';
  if (compact.includes('2B60L')) return '2B60L';
  if (compact.includes('2B60M')) return '2B60M';
  if (compact.includes('2B72A')) return '2B72A';
  if (compact.includes('2B47F')) return '2B47F';
  if (compact.includes('2B64D')) return '2B64D';
  if (compact.includes('2B64E')) return '2B64E';
  if (compact.includes('2B38')) return '2B38';

  if (compact.includes('HH60L')) return 'HH-60L';
  if (compact.includes('HH60M')) return 'HH-60M';
  if (compact.includes('MV75')) return 'MV-75';

  if (compact.includes('UH60A') || compact === 'H60A') return 'UH-60A';
  if (compact.includes('UH60L') || compact === 'H60L') return 'UH-60L';
  if (compact.includes('UH60M') || compact === 'H60M') return 'UH-60M';
  if (compact.includes('UH60V') || compact === 'H60V') return 'UH-60V';
  if (compact.includes('UH72A') || compact === 'H72A') return 'UH-72A';
  if (compact.includes('UH72B') || compact === 'H72B') return 'UH-72B';
  if (compact.includes('CH47F') || compact === 'H47F') return 'CH-47F';
  if (compact.includes('AH64D') || compact === 'H64D') return 'AH-64D';
  if (compact.includes('AH64E') || compact === 'H64E') return 'AH-64E';
  if (compact.includes('C12')) return 'C-12';
  if (compact.includes('OH58') || compact.includes('H58')) return 'OH-58A/C';
  if (compact.includes('TH67') || compact.includes('H67')) return 'TH-67A';

  // Match against user-defined custom aircraft (case-insensitive)
  if (customAircraft && customAircraft.length > 0) {
    const customMatch = customAircraft.find(
      (name) => normalizeAircraftDesignation(name).toUpperCase() === upper
    );
    if (customMatch) {
      return normalizeAircraftDesignation(customMatch);
    }
  }

  return null;
}

export interface AirframeRequirementDefault {
  semiannualTotalHours: number;
  semiannualNightHours: number;
  nightTrackingPeriod: 'ANNUAL' | 'SEMI_ANNUAL';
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
}

export function getAirframeRequirementDefaults(code: AircraftCode): AirframeRequirementDefault {
  switch (code) {
    case 'UH-60A':
    case 'UH-60L':
    case 'UH-60M':
    case 'UH-60V':
    case 'HH-60L':
    case 'HH-60M':
      return {
        semiannualTotalHours: 48.0,
        semiannualNightHours: 2.0,
        nightTrackingPeriod: 'ANNUAL',
        semiannualNvgHours: 9.0,
        semiannualWxHours: 0.0,
        semiannualHoodHours: 0.0,
        semiannualHWxHours: 5.0,
        annualSimHours: 18.0,
        semiannualSimHours: null,
        ah64FrontSeatHours: 0.0,
        ah64BackSeatHours: 0.0,
        ah64FrontSeatSimHours: 0.0,
        ah64BackSeatSimHours: 0.0,
      };
    case 'UH-72A':
      return {
        semiannualTotalHours: 48.0,
        semiannualNightHours: 2.0,
        nightTrackingPeriod: 'ANNUAL',
        semiannualNvgHours: 9.0,
        semiannualWxHours: 0.0,
        semiannualHoodHours: 0.0,
        semiannualHWxHours: 5.0,
        annualSimHours: 12.0,
        semiannualSimHours: null,
        ah64FrontSeatHours: 0.0,
        ah64BackSeatHours: 0.0,
        ah64FrontSeatSimHours: 0.0,
        ah64BackSeatSimHours: 0.0,
      };
    case 'UH-72B':
      return {
        semiannualTotalHours: 48.0,
        semiannualNightHours: 2.0,
        nightTrackingPeriod: 'ANNUAL',
        semiannualNvgHours: 9.0,
        semiannualWxHours: 0.0,
        semiannualHoodHours: 0.0,
        semiannualHWxHours: 5.0,
        annualSimHours: null, // Explicitly unconfigured per specification
        semiannualSimHours: null,
        ah64FrontSeatHours: 0.0,
        ah64BackSeatHours: 0.0,
        ah64FrontSeatSimHours: 0.0,
        ah64BackSeatSimHours: 0.0,
      };
    case 'CH-47F':
      return {
        semiannualTotalHours: 45.0,
        semiannualNightHours: 2.0,
        nightTrackingPeriod: 'ANNUAL',
        semiannualNvgHours: 9.0,
        semiannualWxHours: 0.0,
        semiannualHoodHours: 0.0,
        semiannualHWxHours: 5.0,
        annualSimHours: 18.0,
        semiannualSimHours: null,
        ah64FrontSeatHours: 0.0,
        ah64BackSeatHours: 0.0,
        ah64FrontSeatSimHours: 0.0,
        ah64BackSeatSimHours: 0.0,
      };
    case 'AH-64D':
    case 'AH-64E':
      return {
        semiannualTotalHours: 70.0,
        semiannualNightHours: 2.0,
        nightTrackingPeriod: 'ANNUAL',
        semiannualNvgHours: 9.0,
        semiannualWxHours: 0.0,
        semiannualHoodHours: 0.0,
        semiannualHWxHours: 5.0,
        annualSimHours: null,
        semiannualSimHours: 15.0,
        ah64FrontSeatHours: 15.0,
        ah64BackSeatHours: 15.0,
        ah64FrontSeatSimHours: 4.5,
        ah64BackSeatSimHours: 4.5,
      };
    case 'C-12':
      return {
        semiannualTotalHours: 55.0,
        semiannualNightHours: 0.0,
        nightTrackingPeriod: 'ANNUAL',
        semiannualNvgHours: 0.0,
        semiannualWxHours: 0.0,
        semiannualHoodHours: 0.0,
        semiannualHWxHours: 0.0,
        annualSimHours: null,
        semiannualSimHours: null,
        ah64FrontSeatHours: 0.0,
        ah64BackSeatHours: 0.0,
        ah64FrontSeatSimHours: 0.0,
        ah64BackSeatSimHours: 0.0,
      };
    default:
      return {
        semiannualTotalHours: 0.0,
        semiannualNightHours: 0.0,
        nightTrackingPeriod: 'ANNUAL',
        semiannualNvgHours: 0.0,
        semiannualWxHours: 0.0,
        semiannualHoodHours: 0.0,
        semiannualHWxHours: 0.0,
        annualSimHours: null,
        semiannualSimHours: null,
        ah64FrontSeatHours: 0.0,
        ah64BackSeatHours: 0.0,
        ah64FrontSeatSimHours: 0.0,
        ah64BackSeatSimHours: 0.0,
      };
  }
}
