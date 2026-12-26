import { useEffect, useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  getThemeDefinition,
  resolveEffectiveTheme,
} from '../config/themes';
import { db } from '../db/database';
import { createDefaultAppSettings, createDefaultRequirementSettings } from '../db/seed';
import {
  buildCBATOState,
  type AcademicItem,
  type AdminRequirementItem,
  type CBATOState,
  type OAATSMonthModule,
} from '../domain/models/academics';
import type { CustomAircraftDefinition } from '../domain/models/aircraft';
import type {
  AppSettings,
  FlightRecord,
  IterationCounterDefinition,
  RequirementSettings,
  ThemeMode,
} from '../domain/models/aviation';
import type { CurrencyDefinition, CurrencyEvaluation } from '../domain/models/currency';
import {
  calculateAnnualCycle,
  getActiveSemiannualPeriod,
} from '../domain/services/birthMonthCycleCalculator';
import { evaluateCurrency } from '../domain/services/currencyCalculationService';
import { todayIsoDate } from '../domain/services/dateUtils';
import {
  calculateAH64SemiannualSimProgress,
  calculateAnnualProgress,
  calculateDutyMissionTotals,
  calculateGrandTotals,
  calculateSemiannualProgress,
} from '../domain/services/flightHourCalculator';
import { sortFlightsReverseChronological } from '../repositories/flightRepository';
import { buildOAATSModules } from '../repositories/oaatsRepository';

const DEFAULT_APP_SETTINGS = createDefaultAppSettings();
const DEFAULT_REQUIREMENT_SETTINGS = createDefaultRequirementSettings();

export function useAppSettings(): AppSettings {
  const settings = useLiveQuery(() => db.appSettings.get(1), []);
  return settings ?? DEFAULT_APP_SETTINGS;
}

export function useRequirementSettings(): RequirementSettings {
  const settings = useLiveQuery(() => db.requirementSettings.get(1), []);
  return settings ?? DEFAULT_REQUIREMENT_SETTINGS;
}

export function useAllFlights(): FlightRecord[] | undefined {
  return useLiveQuery(async () => {
    const rows = await db.flightEntries.toArray();
    return sortFlightsReverseChronological(rows);
  }, []);
}

export function useCurrencies(): CurrencyDefinition[] | undefined {
  return useLiveQuery(() => db.currencyDefinitions.orderBy('id').toArray(), []);
}

export function useIterationCounters(): IterationCounterDefinition[] | undefined {
  return useLiveQuery(() => db.iterationCounterDefinitions.orderBy('id').toArray(), []);
}

export function useCustomAircraft(): CustomAircraftDefinition[] | undefined {
  return useLiveQuery(() => db.customAircraft.orderBy('name').toArray(), []);
}

export function useDashboardData() {
  const flights = useAllFlights();
  const appSettings = useAppSettings();
  const reqSettings = useRequirementSettings();
  const currencies = useCurrencies();

  return useMemo(() => {
    if (flights === undefined || currencies === undefined) {
      return { isLoading: true as const };
    }

    const today = todayIsoDate();
    const activeAnnualCycle = calculateAnnualCycle(appSettings.birthMonth, today);
    const activeSemiannualPeriod = getActiveSemiannualPeriod(appSettings.birthMonth, today);

    const semiannualProgress = calculateSemiannualProgress(
      flights,
      activeSemiannualPeriod,
      reqSettings,
      appSettings.defaultAircraft
    );

    const annualProgress = calculateAnnualProgress(
      flights,
      activeAnnualCycle,
      reqSettings,
      appSettings.defaultAircraft
    );

    const ah64SimProgress = calculateAH64SemiannualSimProgress(
      flights,
      activeSemiannualPeriod,
      reqSettings,
      appSettings.defaultAircraft
    );

    const currencyEvaluations: CurrencyEvaluation[] = currencies
      .filter((c) => c.isEnabled)
      .map((c) => evaluateCurrency(c, flights, today));

    const grandTotals = calculateGrandTotals(flights, appSettings.defaultAircraft);
    const dutyMissionTotals = calculateDutyMissionTotals(flights);

    return {
      isLoading: false as const,
      appSettings,
      reqSettings,
      activeSemiannualPeriod,
      activeAnnualCycle,
      semiannualProgress,
      annualProgress,
      ah64SimProgress,
      currencyEvaluations,
      grandTotals,
      dutyMissionTotals,
    };
  }, [flights, appSettings, reqSettings, currencies]);
}

export function useAcademicsData(): {
  isLoading: boolean;
  apartItems: AcademicItem[];
  annualItems: AcademicItem[];
  cbatoState: CBATOState;
  adminRequirements: AdminRequirementItem[];
  oaatsModules: OAATSMonthModule[];
} {
  const academicItems = useLiveQuery(() => db.academicItems.toArray(), []);
  const cbatoItems = useLiveQuery(() => db.cbatoItems.orderBy('id').toArray(), []);
  const adminRequirements = useLiveQuery(() => db.adminRequirements.orderBy('id').toArray(), []);
  const oaatsItems = useLiveQuery(() => db.oaatsItems.toArray(), []);

  return useMemo(() => {
    if (
      academicItems === undefined ||
      cbatoItems === undefined ||
      adminRequirements === undefined ||
      oaatsItems === undefined
    ) {
      return {
        isLoading: true,
        apartItems: [],
        annualItems: [],
        cbatoState: buildCBATOState([], null, ''),
        adminRequirements: [],
        oaatsModules: [],
      };
    }

    const apartItems = academicItems.filter((i) => i.category === 'APART');
    const annualItems = academicItems.filter((i) => i.category === 'ANNUAL_ACADEMICS');
    const cbatoRecord = annualItems.find((i) => i.id === 'ANNUAL_CBAT_O');

    return {
      isLoading: false,
      apartItems,
      annualItems,
      cbatoState: buildCBATOState(
        cbatoItems,
        cbatoRecord?.completionDate ?? null,
        cbatoRecord?.remarks ?? ''
      ),
      adminRequirements,
      oaatsModules: buildOAATSModules(oaatsItems),
    };
  }, [academicItems, cbatoItems, adminRequirements, oaatsItems]);
}

/**
 * Applies the selected theme (System, Light, Dark, NVG, Cockpit, Tactical, Topographic)
 * and NVG scintillation attribute to documentElement and keeps browser theme-color synced.
 */
export function useThemeEffect(
  themeMode: ThemeMode,
  nvgScintillationEnabled = true
): void {
  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    const root = document.documentElement;
    const media = window.matchMedia?.('(prefers-color-scheme: dark)');

    const apply = () => {
      const effective = resolveEffectiveTheme(themeMode, media?.matches ?? false);
      const def = getThemeDefinition(effective);

      root.setAttribute('data-theme', def.dataTheme ?? 'light');
      root.classList.toggle('dark', def.isDark);

      if (effective === 'NVG') {
        root.setAttribute('data-nvg-scintillation', nvgScintillationEnabled ? 'on' : 'off');
      } else {
        root.removeAttribute('data-nvg-scintillation');
      }

      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) {
        meta.setAttribute('content', def.metaThemeColor);
      }
    };

    apply();

    if (themeMode === 'SYSTEM' && media) {
      media.addEventListener('change', apply);
      return () => media.removeEventListener('change', apply);
    }
    return undefined;
  }, [themeMode, nvgScintillationEnabled]);
}
