import { getAirframeRequirementDefaults } from '../domain/models/aircraft';
import {
  createDefaultAcademicItems,
  createDefaultAdminRequirements,
  createDefaultCBATOItems,
  createDefaultOAATSItems,
} from '../domain/models/academics';
import type { AppSettings, RequirementSettings } from '../domain/models/aviation';
import { createDefaultCurrencies } from '../domain/models/currency';
import { db as defaultDb, type FlightTrackerDatabase } from './database';

export function createDefaultAppSettings(): AppSettings {
  return {
    id: 1,
    defaultAircraft: 'UH-60M',
    birthMonth: 4, // April
    defaultDuty: 'PI',
    homeAirport: '',
    defaultMissionSymbol: 'T',
    themeMode: 'SYSTEM',
    nvgScintillationEnabled: true,
    grandTotalScope: 'ALL_TIME',
  };
}

export function createDefaultRequirementSettings(): RequirementSettings {
  const defaults = getAirframeRequirementDefaults('UH-60M');
  return {
    id: 1,
    semiannualTotalHours: defaults.semiannualTotalHours,
    semiannualNightHours: defaults.semiannualNightHours,
    nightTrackingPeriod: defaults.nightTrackingPeriod,
    semiannualNvgHours: defaults.semiannualNvgHours,
    semiannualWxHours: defaults.semiannualWxHours,
    semiannualHoodHours: defaults.semiannualHoodHours,
    semiannualHWxHours: defaults.semiannualHWxHours,
    annualSimHours: defaults.annualSimHours,
    semiannualSimHours: defaults.semiannualSimHours,
    ah64FrontSeatHours: defaults.ah64FrontSeatHours,
    ah64BackSeatHours: defaults.ah64BackSeatHours,
    ah64FrontSeatSimHours: defaults.ah64FrontSeatSimHours,
    ah64BackSeatSimHours: defaults.ah64BackSeatSimHours,
    warningThresholdDays: 15,
  };
}

export async function seedDatabase(database: FlightTrackerDatabase = defaultDb): Promise<void> {
  await database.transaction(
    'rw',
    [
      database.appSettings,
      database.requirementSettings,
      database.currencyDefinitions,
      database.iterationCounterDefinitions,
      database.academicItems,
      database.cbatoItems,
      database.adminRequirements,
      database.oaatsItems,
    ],
    async () => {
      await database.appSettings.put(createDefaultAppSettings());
      await database.requirementSettings.put(createDefaultRequirementSettings());
      await database.currencyDefinitions.bulkAdd(createDefaultCurrencies());
      await database.iterationCounterDefinitions.add({ name: 'Hoist', isEnabled: true });
      await database.academicItems.bulkPut(createDefaultAcademicItems());
      await database.cbatoItems.bulkPut(createDefaultCBATOItems());
      await database.adminRequirements.bulkAdd(createDefaultAdminRequirements());
      await database.oaatsItems.bulkAdd(createDefaultOAATSItems());
    }
  );
}

/**
 * Ensures initial seed data exists on first launch without ever overwriting existing user data.
 */
export async function ensureDatabaseSeeded(database: FlightTrackerDatabase = defaultDb): Promise<void> {
  const existingSettings = await database.appSettings.get(1);
  if (!existingSettings) {
    await seedDatabase(database);
  }
}

/**
 * Atomically clears all application tables and restores complete factory defaults.
 */
export async function resetDatabase(database: FlightTrackerDatabase = defaultDb): Promise<void> {
  await database.transaction(
    'rw',
    [
      database.flightEntries,
      database.appSettings,
      database.requirementSettings,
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
      await database.appSettings.clear();
      await database.requirementSettings.clear();
      await database.currencyDefinitions.clear();
      await database.iterationCounterDefinitions.clear();
      await database.academicItems.clear();
      await database.cbatoItems.clear();
      await database.adminRequirements.clear();
      await database.oaatsItems.clear();
      await database.customAircraft.clear();

      await database.appSettings.put(createDefaultAppSettings());
      await database.requirementSettings.put(createDefaultRequirementSettings());
      await database.currencyDefinitions.bulkAdd(createDefaultCurrencies());
      await database.iterationCounterDefinitions.add({ name: 'Hoist', isEnabled: true });
      await database.academicItems.bulkPut(createDefaultAcademicItems());
      await database.cbatoItems.bulkPut(createDefaultCBATOItems());
      await database.adminRequirements.bulkAdd(createDefaultAdminRequirements());
      await database.oaatsItems.bulkAdd(createDefaultOAATSItems());
    }
  );
}

export interface StoragePersistenceStatus {
  supported: boolean;
  persisted: boolean;
}

export async function requestPersistentStorage(): Promise<StoragePersistenceStatus> {
  if (typeof navigator === 'undefined' || !navigator.storage?.persist) {
    return { supported: false, persisted: false };
  }
  try {
    const already = (await navigator.storage.persisted?.()) ?? false;
    if (already) return { supported: true, persisted: true };
    const granted = await navigator.storage.persist();
    return { supported: true, persisted: granted };
  } catch {
    return { supported: true, persisted: false };
  }
}
