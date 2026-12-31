import { db as defaultDb, type FlightTrackerDatabase } from '../db/database';
import {
  FISCAL_YEAR_MONTHS,
  MONTH_NAMES,
  type OAATSChecklistItem,
  type OAATSMonthModule,
} from '../domain/models/academics';

export function buildOAATSModules(items: readonly OAATSChecklistItem[]): OAATSMonthModule[] {
  const byMonth = new Map<number, OAATSChecklistItem[]>();
  for (const item of items) {
    const list = byMonth.get(item.monthValue) ?? [];
    list.push(item);
    byMonth.set(item.monthValue, list);
  }

  return FISCAL_YEAR_MONTHS.map((monthValue) => {
    const monthItems = (byMonth.get(monthValue) ?? []).sort(
      (a, b) => a.sortOrder - b.sortOrder || (a.id ?? 0) - (b.id ?? 0)
    );
    return {
      monthValue,
      monthName: MONTH_NAMES[monthValue],
      items: monthItems,
      isMonthComplete: monthItems.length > 0 && monthItems.every((i) => i.isChecked),
    };
  });
}

export async function toggleOAATSItem(
  item: OAATSChecklistItem,
  database: FlightTrackerDatabase = defaultDb
): Promise<void> {
  if (item.id === undefined) return;
  await database.oaatsItems.update(item.id, { isChecked: !item.isChecked });
}

export async function saveOAATSMonthItems(
  monthValue: number,
  items: readonly OAATSChecklistItem[],
  database: FlightTrackerDatabase = defaultDb
): Promise<void> {
  await database.transaction('rw', database.oaatsItems, async () => {
    await database.oaatsItems.where('monthValue').equals(monthValue).delete();
    const cleaned = items
      .map((item) => ({
        monthValue,
        label: item.label.trim(),
        tabDescription: item.tabDescription.trim(),
        isChecked: item.isChecked,
      }))
      .filter((item) => item.label.length > 0)
      .map((item, idx) => ({ ...item, sortOrder: idx }));

    if (cleaned.length > 0) {
      await database.oaatsItems.bulkAdd(cleaned);
    }
  });
}

/**
 * Replaces the entire OAATS template atomically (used by Excel/PDF OAATS import).
 * Resets checkbox completion state per specification.
 */
export async function replaceAllOAATSDefinitions(
  newItems: ReadonlyArray<
    Omit<OAATSChecklistItem, 'id' | 'isChecked'> & { isChecked?: boolean }
  >,
  database: FlightTrackerDatabase = defaultDb
): Promise<void> {
  await database.transaction('rw', database.oaatsItems, async () => {
    await database.oaatsItems.clear();
    const seen = new Set<string>();
    const sortCounters = new Map<number, number>();
    const normalized: Omit<OAATSChecklistItem, 'id'>[] = [];

    for (const item of newItems) {
      const label = item.label.trim();
      if (!label) continue;
      const key = `${item.monthValue}::${label.toLowerCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);

      const sortOrder = sortCounters.get(item.monthValue) ?? 0;
      sortCounters.set(item.monthValue, sortOrder + 1);

      normalized.push({
        monthValue: item.monthValue,
        sortOrder,
        label,
        tabDescription: item.tabDescription.trim(),
        isChecked: Boolean(item.isChecked),
      });
    }

    if (normalized.length > 0) {
      await database.oaatsItems.bulkAdd(normalized);
    }
  });
}

export async function resetAllOAATSCheckboxes(
  database: FlightTrackerDatabase = defaultDb
): Promise<void> {
  await database.transaction('rw', database.oaatsItems, async () => {
    const all = await database.oaatsItems.toArray();
    for (const item of all) {
      if (item.id !== undefined) {
        await database.oaatsItems.update(item.id, { isChecked: false });
      }
    }
  });
}
