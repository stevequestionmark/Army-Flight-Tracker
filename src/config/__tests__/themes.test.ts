import { describe, expect, it } from 'vitest';
import {
  getThemeDefinition,
  isValidThemeMode,
  normalizeThemeMode,
  resolveEffectiveTheme,
  THEME_DEFINITIONS,
} from '../themes';

describe('Centralized Theme Registry', () => {
  it('registers System, Light, Dark, and all four new aviation themes with previews', () => {
    const ids = THEME_DEFINITIONS.map((t) => t.id);
    expect(ids).toEqual([
      'SYSTEM',
      'LIGHT',
      'DARK',
      'NVG',
      'COCKPIT',
      'TACTICAL',
      'TOPOGRAPHIC',
    ]);

    for (const def of THEME_DEFINITIONS) {
      expect(def.name.trim().length).toBeGreaterThan(0);
      expect(def.swatches).toHaveLength(4);
      expect(def.metaThemeColor).toMatch(/^#[0-9A-Fa-f]{6}$/);
    }
  });

  it('resolves SYSTEM dynamically and preserves explicit theme selections', () => {
    expect(resolveEffectiveTheme('SYSTEM', false)).toBe('LIGHT');
    expect(resolveEffectiveTheme('SYSTEM', true)).toBe('DARK');
    expect(resolveEffectiveTheme('NVG', false)).toBe('NVG');
    expect(resolveEffectiveTheme('COCKPIT', false)).toBe('COCKPIT');
    expect(resolveEffectiveTheme('TACTICAL', false)).toBe('TACTICAL');
    expect(resolveEffectiveTheme('TOPOGRAPHIC', true)).toBe('TOPOGRAPHIC');

    expect(getThemeDefinition('NVG').isDark).toBe(true);
    expect(getThemeDefinition('COCKPIT').isDark).toBe(true);
    expect(getThemeDefinition('TACTICAL').isDark).toBe(true);
    expect(getThemeDefinition('TOPOGRAPHIC').isDark).toBe(false);
  });

  it('validates and normalizes theme modes safely for backup migration', () => {
    expect(isValidThemeMode('NVG')).toBe(true);
    expect(isValidThemeMode('COCKPIT')).toBe(true);
    expect(isValidThemeMode('TACTICAL')).toBe(true);
    expect(isValidThemeMode('TOPOGRAPHIC')).toBe(true);
    expect(isValidThemeMode('UNKNOWN')).toBe(false);

    expect(normalizeThemeMode('nvg')).toBe('NVG');
    expect(normalizeThemeMode('  topographic  ')).toBe('TOPOGRAPHIC');
    expect(normalizeThemeMode('invalid')).toBe('SYSTEM');
    expect(normalizeThemeMode(null)).toBe('SYSTEM');
  });
});
