import { db as defaultDb, type FlightTrackerDatabase } from '../db/database';
import { createDefaultAppSettings, createDefaultRequirementSettings } from '../db/seed';
import { getAirframeRequirementDefaults, type AircraftCode } from '../domain/models/aircraft';
import type { AppSettings, RequirementSettings } from '../domain/models/aviation';

export async function getAppSettings(database: FlightTrackerDatabase = defaultDb): Promise<AppSettings> {
  return (await database.appSettings.get(1)) ?? createDefaultAppSettings();
}

export async function updateAppSettings(
  patch: Partial<AppSettings>,
  database: FlightTrackerDatabase = defaultDb
): Promise<AppSettings> {
  const current = await getAppSettings(database);
  const next: AppSettings = { ...current, ...patch, id: 1 };
  await database.appSettings.put(next);
  return next;
}

export async function getRequirementSettings(
  database: FlightTrackerDatabase = defaultDb
): Promise<RequirementSettings> {
  return (await database.requirementSettings.get(1)) ?? createDefaultRequirementSettings();
}

export async function updateRequirementSettings(
  settings: RequirementSettings,
  database: FlightTrackerDatabase = defaultDb
): Promise<void> {
  const normalizedWarn = Math.max(0, Math.trunc(settings.warningThresholdDays));
  await database.transaction(
    'rw',
    [database.requirementSettings, database.currencyDefinitions],
    async () => {
      await database.requirementSettings.put({
        ...settings,
        id: 1,
        warningThresholdDays: normalizedWarn,
      });

      const currencies = await database.currencyDefinitions.toArray();
      for (const curr of currencies) {
        if (curr.id !== undefined && curr.warningThresholdDays !== normalizedWarn) {
          await database.currencyDefinitions.update(curr.id, {
            warningThresholdDays: normalizedWarn,
          });
        }
      }
    }
  );
}

export async function changeDefaultAircraft(
  newAircraft: AircraftCode,
  applyAirframeDefaults: boolean,
  database: FlightTrackerDatabase = defaultDb
): Promise<void> {
  await database.transaction('rw', [database.appSettings, database.requirementSettings], async () => {
    const currentApp = await getAppSettings(database);
    await database.appSettings.put({ ...currentApp, defaultAircraft: newAircraft, id: 1 });

    if (applyAirframeDefaults) {
      const currentReqs = await getRequirementSettings(database);
      const defaults = getAirframeRequirementDefaults(newAircraft);
      await database.requirementSettings.put({
        ...currentReqs,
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
      });
    }
  });
}
