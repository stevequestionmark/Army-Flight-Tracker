import { db as defaultDb, type FlightTrackerDatabase } from '../db/database';
import { tenthsToHours, type FlightRecord } from '../domain/models/aviation';

export interface CommittedImportVerification {
  committedCount: number;
  committedTotalHours: number;
  committedAircraftHours: number;
  committedSimulatorHours: number;
  committedIds: number[];
}

export function sortFlightsReverseChronological(records: FlightRecord[]): FlightRecord[] {
  return [...records].sort((a, b) => {
    const cmp = b.date.localeCompare(a.date);
    if (cmp !== 0) return cmp;
    return (b.id ?? 0) - (a.id ?? 0);
  });
}

export async function getAllFlights(database: FlightTrackerDatabase = defaultDb): Promise<FlightRecord[]> {
  const rows = await database.flightEntries.toArray();
  return sortFlightsReverseChronological(rows);
}

export async function saveFlight(
  record: FlightRecord,
  database: FlightTrackerDatabase = defaultDb
): Promise<number> {
  if (record.id !== undefined && record.id > 0) {
    await database.flightEntries.put(record);
    return record.id;
  }
  const { id: _unused, ...withoutId } = record;
  void _unused;
  const newId = await database.flightEntries.add(withoutId as FlightRecord);
  return Number(newId);
}

export async function deleteFlight(
  id: number,
  database: FlightTrackerDatabase = defaultDb
): Promise<void> {
  await database.flightEntries.delete(id);
}

/**
 * Inserts a batch of flight records in a single atomic transaction, then reads
 * the committed records back from IndexedDB to produce authoritative verification totals.
 */
export async function insertFlightsAndVerify(
  records: readonly FlightRecord[],
  database: FlightTrackerDatabase = defaultDb
): Promise<CommittedImportVerification> {
  const insertedIds = await database.transaction('rw', database.flightEntries, async () => {
    const sanitized = records.map((rec) => {
      const { id: _unused, ...rest } = rec;
      void _unused;
      return rest as FlightRecord;
    });
    const keys = await database.flightEntries.bulkAdd(sanitized, { allKeys: true });
    return keys.map((k) => Number(k));
  });

  // Read back committed records from IndexedDB
  const committed = (await database.flightEntries.bulkGet(insertedIds)).filter(
    (r): r is FlightRecord => r !== undefined
  );

  let totalTenths = 0;
  let acftTenths = 0;
  let simTenths = 0;
  for (const rec of committed) {
    totalTenths += rec.totalTenths;
    if (rec.recordType === 'AIRCRAFT') acftTenths += rec.totalTenths;
    else simTenths += rec.totalTenths;
  }

  return {
    committedCount: committed.length,
    committedTotalHours: tenthsToHours(totalTenths),
    committedAircraftHours: tenthsToHours(acftTenths),
    committedSimulatorHours: tenthsToHours(simTenths),
    committedIds: insertedIds,
  };
}
