import { db as defaultDb, type FlightTrackerDatabase } from '../db/database';
import type { IterationCounterDefinition } from '../domain/models/aviation';
import type { CurrencyDefinition } from '../domain/models/currency';

export async function saveCurrency(
  currency: CurrencyDefinition,
  database: FlightTrackerDatabase = defaultDb
): Promise<number> {
  if (currency.id !== undefined && currency.id > 0) {
    await database.currencyDefinitions.put(currency);
    return currency.id;
  }
  const { id: _unused, ...withoutId } = currency;
  void _unused;
  const id = await database.currencyDefinitions.add(withoutId as CurrencyDefinition);
  return Number(id);
}

export async function toggleCurrencyEnabled(
  currency: CurrencyDefinition,
  database: FlightTrackerDatabase = defaultDb
): Promise<void> {
  if (currency.id === undefined) return;
  await database.currencyDefinitions.update(currency.id, { isEnabled: !currency.isEnabled });
}

export async function deleteCurrency(
  id: number,
  database: FlightTrackerDatabase = defaultDb
): Promise<void> {
  await database.currencyDefinitions.delete(id);
}

/**
 * Adds a new iteration counter and automatically creates a corresponding
 * 120-day / 1-iteration currency card if none exists for that counter name.
 */
export async function addIterationCounter(
  rawName: string,
  database: FlightTrackerDatabase = defaultDb
): Promise<number | null> {
  const name = rawName.trim();
  if (!name) return null;

  return database.transaction(
    'rw',
    [
      database.iterationCounterDefinitions,
      database.currencyDefinitions,
      database.requirementSettings,
    ],
    async () => {
      const existingCounters = await database.iterationCounterDefinitions.toArray();
      if (existingCounters.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
        return null;
      }

      const id = await database.iterationCounterDefinitions.add({ name, isEnabled: true });

      const allCurrencies = await database.currencyDefinitions.toArray();
      const hasMatchingCurrency = allCurrencies.some(
        (c) => c.targetIterationName?.toLowerCase() === name.toLowerCase()
      );
      if (!hasMatchingCurrency) {
        const reqSettings = await database.requirementSettings.get(1);
        const defaultWarnDays = reqSettings?.warningThresholdDays ?? 15;
        await database.currencyDefinitions.add({
          name,
          ruleType: 'ITERATION_BASED',
          lookbackDays: 120,
          minimumHours: 0,
          minimumIterations: 1,
          targetCondition: null,
          targetIterationName: name,
          targetAircraft: null,
          targetDuty: null,
          warningThresholdDays: defaultWarnDays,
          isEnabled: true,
          isSystemDefault: false,
        });
      }

      return id !== undefined ? Number(id) : null;
    }
  );
}

export async function toggleIterationCounterEnabled(
  counter: IterationCounterDefinition,
  database: FlightTrackerDatabase = defaultDb
): Promise<void> {
  if (counter.id === undefined) return;
  await database.iterationCounterDefinitions.update(counter.id, { isEnabled: !counter.isEnabled });
}

/**
 * Atomically renames an iteration counter across:
 * 1. iterationCounterDefinitions
 * 2. associated currencyDefinitions (targetIterationName + matching name)
 * 3. historical flightEntries.iterations keys
 */
export async function renameIterationCounter(
  counter: IterationCounterDefinition,
  rawNewName: string,
  database: FlightTrackerDatabase = defaultDb
): Promise<void> {
  const newName = rawNewName.trim();
  if (!newName || newName === counter.name || counter.id === undefined) return;
  const oldName = counter.name;

  await database.transaction(
    'rw',
    [database.iterationCounterDefinitions, database.currencyDefinitions, database.flightEntries],
    async () => {
      await database.iterationCounterDefinitions.update(counter.id!, { name: newName });

      const currencies = await database.currencyDefinitions.toArray();
      for (const curr of currencies) {
        if (curr.targetIterationName === oldName && curr.id !== undefined) {
          await database.currencyDefinitions.update(curr.id, {
            name: curr.name === oldName ? newName : curr.name,
            targetIterationName: newName,
          });
        }
      }

      const flights = await database.flightEntries.toArray();
      for (const flight of flights) {
        if (flight.id !== undefined && Object.prototype.hasOwnProperty.call(flight.iterations, oldName)) {
          const nextIterations = { ...flight.iterations };
          const oldVal = nextIterations[oldName] ?? 0;
          delete nextIterations[oldName];
          nextIterations[newName] = (nextIterations[newName] ?? 0) + oldVal;
          await database.flightEntries.update(flight.id, { iterations: nextIterations });
        }
      }
    }
  );
}

/**
 * Deletes an iteration counter and any non-system currency bound to it.
 * Historical flight records retain their logged iteration data.
 */
export async function deleteIterationCounter(
  counter: IterationCounterDefinition,
  database: FlightTrackerDatabase = defaultDb
): Promise<void> {
  if (counter.id === undefined) return;

  await database.transaction(
    'rw',
    [database.iterationCounterDefinitions, database.currencyDefinitions],
    async () => {
      await database.iterationCounterDefinitions.delete(counter.id!);
      const currencies = await database.currencyDefinitions.toArray();
      for (const curr of currencies) {
        if (!curr.isSystemDefault && curr.targetIterationName === counter.name && curr.id !== undefined) {
          await database.currencyDefinitions.delete(curr.id);
        }
      }
    }
  );
}
