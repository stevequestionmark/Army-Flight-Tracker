import { db as defaultDb, type FlightTrackerDatabase } from '../db/database';
import {
  AIRCRAFT_DEFINITIONS,
  normalizeAircraftDesignation,
  type AircraftCode,
  type CustomAircraftDefinition,
} from '../domain/models/aircraft';

export type AddCustomAircraftResult =
  | { ok: true; code: AircraftCode; created: boolean; duplicate: boolean }
  | { ok: false; message: string };

export async function getAllCustomAircraft(
  database: FlightTrackerDatabase = defaultDb
): Promise<CustomAircraftDefinition[]> {
  return database.customAircraft.orderBy('name').toArray();
}

/**
 * Adds a custom aircraft designation if it does not already exist (case-insensitive)
 * in either the built-in aircraft list or saved custom aircraft table.
 */
export async function addCustomAircraft(
  rawName: string,
  database: FlightTrackerDatabase = defaultDb
): Promise<AddCustomAircraftResult> {
  const cleaned = normalizeAircraftDesignation(rawName);
  if (!cleaned) {
    return { ok: false, message: 'Aircraft designation cannot be empty.' };
  }

  const upper = cleaned.toUpperCase();

  // Check built-in aircraft list (exact code match, case-insensitive)
  const builtInMatch = AIRCRAFT_DEFINITIONS.find(
    (def) => def.code.toUpperCase() === upper || def.enumKey.toUpperCase() === upper
  );
  if (builtInMatch) {
    return { ok: true, code: builtInMatch.code, created: false, duplicate: true };
  }

  return database.transaction('rw', database.customAircraft, async () => {
    const existing = await database.customAircraft.toArray();
    const customMatch = existing.find(
      (item) => normalizeAircraftDesignation(item.name).toUpperCase() === upper
    );
    if (customMatch) {
      return { ok: true, code: customMatch.name, created: false, duplicate: true };
    }

    await database.customAircraft.add({ name: cleaned });
    return { ok: true, code: cleaned, created: true, duplicate: false };
  });
}

/**
 * Removes a custom aircraft designation from the saved selector list.
 * Historical flight records keep their stored aircraftType intact.
 */
export async function deleteCustomAircraft(
  id: number,
  database: FlightTrackerDatabase = defaultDb
): Promise<void> {
  await database.customAircraft.delete(id);
}
