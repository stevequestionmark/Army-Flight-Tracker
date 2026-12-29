import { db as defaultDb, type FlightTrackerDatabase } from '../db/database';
import type {
  AcademicCategory,
  AcademicItem,
  AdminRequirementItem,
} from '../domain/models/academics';
import { todayIsoDate } from '../domain/services/dateUtils';

export async function updateAcademicItem(
  item: AcademicItem,
  database: FlightTrackerDatabase = defaultDb
): Promise<void> {
  await database.academicItems.put(item);
}

export async function resetAcademicItem(
  item: AcademicItem,
  database: FlightTrackerDatabase = defaultDb
): Promise<void> {
  await database.academicItems.put({
    ...item,
    completionDate: null,
    remarks: '',
  });
}

/**
 * Resets an entire academic category.
 * For ANNUAL_ACADEMICS, atomically clears CBAT-O checkboxes as well.
 */
export async function resetAcademicCategory(
  category: AcademicCategory,
  database: FlightTrackerDatabase = defaultDb
): Promise<void> {
  await database.transaction('rw', [database.academicItems, database.cbatoItems], async () => {
    const items = await database.academicItems.where('category').equals(category).toArray();
    for (const item of items) {
      await database.academicItems.put({
        ...item,
        completionDate: null,
        remarks: '',
      });
    }

    if (category === 'ANNUAL_ACADEMICS') {
      const cbato = await database.cbatoItems.toArray();
      for (const c of cbato) {
        await database.cbatoItems.update(c.id, { isChecked: false });
      }
    }
  });
}

/**
 * Toggles a CBAT-O checklist item.
 * When all items become checked and no completion date is set, auto-populates today's date.
 * When an item is unchecked, preserves any existing completion date (triggering discrepancy indicator).
 */
export async function toggleCBATOCheckbox(
  id: number,
  isChecked: boolean,
  currentDate: string = todayIsoDate(),
  database: FlightTrackerDatabase = defaultDb
): Promise<void> {
  await database.transaction('rw', [database.cbatoItems, database.academicItems], async () => {
    await database.cbatoItems.update(id, { isChecked });
    const updated = await database.cbatoItems.toArray();
    const allChecked = updated.length > 0 && updated.every((i) => i.isChecked);

    if (allChecked) {
      const record = await database.academicItems.get('ANNUAL_CBAT_O');
      if (!record || record.completionDate === null) {
        await database.academicItems.put({
          id: 'ANNUAL_CBAT_O',
          category: 'ANNUAL_ACADEMICS',
          title: 'CBAT-O',
          completionDate: currentDate,
          remarks: record?.remarks ?? '',
        });
      }
    }
  });
}

export async function updateCBATOLabels(
  labels: Array<{ id: number; label: string }>,
  database: FlightTrackerDatabase = defaultDb
): Promise<void> {
  await database.transaction('rw', database.cbatoItems, async () => {
    for (const entry of labels) {
      const trimmed = entry.label.trim();
      if (trimmed) {
        await database.cbatoItems.update(entry.id, { label: trimmed });
      }
    }
  });
}

export async function updateCBATOMetadata(
  completionDate: string | null,
  remarks: string,
  database: FlightTrackerDatabase = defaultDb
): Promise<void> {
  const existing = await database.academicItems.get('ANNUAL_CBAT_O');
  await database.academicItems.put({
    id: 'ANNUAL_CBAT_O',
    category: 'ANNUAL_ACADEMICS',
    title: existing?.title ?? 'CBAT-O',
    completionDate,
    remarks: remarks.trim(),
  });
}

/**
 * Atomically replaces CBAT-O checklist entries (supporting add, rename, and delete)
 * along with completion date and remarks.
 * Preserves checked state for retained items and auto-populates today's date if
 * completionDate is null and all saved items are checked.
 */
export async function saveCBATOEntries(
  entries: Array<{ label: string; isChecked: boolean }>,
  completionDate: string | null,
  remarks: string,
  currentDate: string = todayIsoDate(),
  database: FlightTrackerDatabase = defaultDb
): Promise<void> {
  const cleaned = entries
    .map((entry) => ({
      label: entry.label.trim(),
      isChecked: entry.isChecked,
    }))
    .filter((entry) => entry.label.length > 0);

  await database.transaction('rw', [database.cbatoItems, database.academicItems], async () => {
    await database.cbatoItems.clear();
    if (cleaned.length > 0) {
      await database.cbatoItems.bulkPut(
        cleaned.map((entry, idx) => ({
          id: idx + 1,
          label: entry.label,
          isChecked: entry.isChecked,
        }))
      );
    }

    const allChecked = cleaned.length > 0 && cleaned.every((i) => i.isChecked);
    const nextDate =
      completionDate === null && allChecked ? currentDate : completionDate;

    const existing = await database.academicItems.get('ANNUAL_CBAT_O');
    await database.academicItems.put({
      id: 'ANNUAL_CBAT_O',
      category: 'ANNUAL_ACADEMICS',
      title: existing?.title ?? 'CBAT-O',
      completionDate: nextDate,
      remarks: remarks.trim(),
    });
  });
}

export async function resetCBATO(database: FlightTrackerDatabase = defaultDb): Promise<void> {
  await database.transaction('rw', [database.cbatoItems, database.academicItems], async () => {
    const items = await database.cbatoItems.toArray();
    for (const item of items) {
      await database.cbatoItems.update(item.id, { isChecked: false });
    }
    const existing = await database.academicItems.get('ANNUAL_CBAT_O');
    if (existing) {
      await database.academicItems.put({
        ...existing,
        completionDate: null,
        remarks: '',
      });
    }
  });
}

// Admin Requirements
export async function saveAdminRequirement(
  item: AdminRequirementItem,
  database: FlightTrackerDatabase = defaultDb
): Promise<number> {
  if (item.id !== undefined && item.id > 0) {
    await database.adminRequirements.put(item);
    return item.id;
  }
  const { id: _unused, ...withoutId } = item;
  void _unused;
  const id = await database.adminRequirements.add(withoutId as AdminRequirementItem);
  return Number(id);
}

export async function resetAdminRequirement(
  item: AdminRequirementItem,
  database: FlightTrackerDatabase = defaultDb
): Promise<void> {
  if (item.id === undefined) return;
  await database.adminRequirements.update(item.id, {
    completionDate: null,
    expirationDate: null,
    remarks: '',
  });
}

export async function deleteAdminRequirement(
  id: number,
  database: FlightTrackerDatabase = defaultDb
): Promise<void> {
  await database.adminRequirements.delete(id);
}
