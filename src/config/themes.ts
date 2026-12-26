import type { ThemeMode } from '../domain/models/aviation';

export type ResolvedThemeMode = Exclude<ThemeMode, 'SYSTEM'>;

export interface ThemeDefinition {
  id: ThemeMode;
  dataTheme: Lowercase<ResolvedThemeMode> | null;
  name: string;
  shortDescription: string;
  isDark: boolean;
  metaThemeColor: string;
  /** Four swatch hex colors for Settings preview: [surface, card, accent, text] */
  swatches: readonly [string, string, string, string];
}

export const THEME_DEFINITIONS: readonly ThemeDefinition[] = [
  {
    id: 'SYSTEM',
    dataTheme: null,
    name: 'System Default',
    shortDescription: 'Follows your device Light or Dark appearance',
    isDark: false,
    metaThemeColor: '#2C3E2D',
    swatches: ['#f7f9f7', '#1e2220', '#2c3e2d', '#d4af37'],
  },
  {
    id: 'LIGHT',
    dataTheme: 'light',
    name: 'Light',
    shortDescription: 'Crisp high-contrast daylight palette',
    isDark: false,
    metaThemeColor: '#2C3E2D',
    swatches: ['#f7f9f7', '#ffffff', '#2c3e2d', '#172118'],
  },
  {
    id: 'DARK',
    dataTheme: 'dark',
    name: 'Dark',
    shortDescription: 'Low-glare charcoal and Army gold',
    isDark: true,
    metaThemeColor: '#121413',
    swatches: ['#121413', '#1e2220', '#d4af37', '#f1f4f1'],
  },
  {
    id: 'NVG',
    dataTheme: 'nvg',
    name: 'NVG / Night Vision',
    shortDescription: 'Deep-black phosphor green with optional subtle grain',
    isDark: true,
    metaThemeColor: '#030804',
    swatches: ['#030804', '#08150b', '#4dff6b', '#86ff9a'],
  },
  {
    id: 'COCKPIT',
    dataTheme: 'cockpit',
    name: 'Cockpit / Avionics',
    shortDescription: 'MFD blue-black instrument panels with cyan & amber',
    isDark: true,
    metaThemeColor: '#080D14',
    swatches: ['#080d14', '#0f1723', '#38bdf8', '#f5b041'],
  },
  {
    id: 'TACTICAL',
    dataTheme: 'tactical',
    name: 'Tactical / Field',
    shortDescription: 'Matte olive drab, charcoal, tan & subdued gold',
    isDark: true,
    metaThemeColor: '#161915',
    swatches: ['#161915', '#21261f', '#c5a352', '#ece9df'],
  },
  {
    id: 'TOPOGRAPHIC',
    dataTheme: 'topographic',
    name: 'Topographic / Flight Planning',
    shortDescription: 'Warm chart sand, khaki & forest green with subtle contours',
    isDark: false,
    metaThemeColor: '#264D36',
    swatches: ['#ebe5d5', '#f7f3e9', '#264d36', '#1c241e'],
  },
] as const;

const THEME_MAP: ReadonlyMap<ThemeMode, ThemeDefinition> = new Map(
  THEME_DEFINITIONS.map((def) => [def.id, def])
);

export function isValidThemeMode(value: string): value is ThemeMode {
  return THEME_MAP.has(value as ThemeMode);
}

export function normalizeThemeMode(raw: unknown): ThemeMode {
  if (typeof raw !== 'string') return 'SYSTEM';
  const upper = raw.trim().toUpperCase();
  return isValidThemeMode(upper) ? upper : 'SYSTEM';
}

export function getThemeDefinition(mode: ThemeMode): ThemeDefinition {
  return THEME_MAP.get(mode) ?? THEME_DEFINITIONS[0];
}

export function resolveEffectiveTheme(
  mode: ThemeMode,
  systemPrefersDark: boolean
): ResolvedThemeMode {
  if (mode === 'SYSTEM') {
    return systemPrefersDark ? 'DARK' : 'LIGHT';
  }
  return mode;
}
