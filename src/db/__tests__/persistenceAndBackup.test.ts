import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FlightTrackerDatabase } from '../database';
import { ensureDatabaseSeeded, resetDatabase } from '../seed';
import {
  APART_FLIGHT_TITLES,
  OAATS_DEFAULT_ITEMS,
} from '../../domain/models/academics';
import {
  getMissionDisplayName,
  MISSION_SYMBOLS,
  type FlightRecord,
} from '../../domain/models/aviation';
import { isoToEpochDay } from '../../domain/services/dateUtils';
import {
  CSV_EXPORT_HEADERS,
  exportFlightsToCsvString,
} from '../../importexport/csvExportService';
import {
  commitBackupRestore,
  createJsonBackup,
  parseAndValidateBackupJson,
} from '../../importexport/jsonBackupService';
import {
  resetAcademicCategory,
  saveCBATOEntries,
  toggleCBATOCheckbox,
} from '../../repositories/academicsRepository';
import {
  addCustomAircraft,
  deleteCustomAircraft,
  getAllCustomAircraft,
} from '../../repositories/aircraftRepository';
import {
  addIterationCounter,
  renameIterationCounter,
} from '../../repositories/currencyRepository';
import {
  getAllFlights,
  insertFlightsAndVerify,
  saveFlight,
} from '../../repositories/flightRepository';
import {
  changeDefaultAircraft,
  getRequirementSettings,
  updateRequirementSettings,
} from '../../repositories/settingsRepository';

let testDb: FlightTrackerDatabase;
let dbSeq = 0;

beforeEach(async () => {
  dbSeq += 1;
  testDb = new FlightTrackerDatabase(`TestFlightTrackerDB_${Date.now()}_${dbSeq}`);
  await ensureDatabaseSeeded(testDb);
});

afterEach(async () => {
  testDb.close();
  await testDb.delete();
});

function sampleFlight(overrides: Partial<FlightRecord> = {}): FlightRecord {
  return {
    date: '2026-10-25',
    recordType: 'AIRCRAFT',
    aircraftType: 'UH-60L',
    customSimulatorName: '',
    tailNumber: '20-12345',
    dutyPosition: 'PI',
    missionSymbol: 'T',
    totalTenths: 20,
    dayTenths: 12,
    nightTenths: 8,
    nvgTenths: 0,
    wxTenths: 0,
    hoodTenths: 0,
    nvsTenths: 0,
    seatPosition: 'NONE',
    isExtension: false,
    iterations: { Hoist: 2 },
    departure: 'KFBG',
    destination: 'KPOB',
    remarks: 'Training flight',
    ...overrides,
  };
}

describe('Dexie Persistence, Seeding, Migrations, CSV & JSON Backup', () => {
  it('seeds complete authoritative defaults (UH-60M, Annual Night, 40 OAATS, 7 missions, no CBRN in APART)', async () => {
    const appSettings = await testDb.appSettings.get(1);
    const reqSettings = await testDb.requirementSettings.get(1);
    const currencies = await testDb.currencyDefinitions.toArray();
    const academics = await testDb.academicItems.toArray();
    const cbato = await testDb.cbatoItems.toArray();
    const admin = await testDb.adminRequirements.toArray();
    const oaats = await testDb.oaatsItems.toArray();

    expect(appSettings?.defaultAircraft).toBe('UH-60M');
    expect(appSettings?.birthMonth).toBe(4);
    expect(reqSettings?.nightTrackingPeriod).toBe('ANNUAL');
    expect(reqSettings?.semiannualNightHours).toBe(2.0);
    expect(reqSettings?.semiannualHWxHours).toBe(5.0);
    expect(currencies).toHaveLength(3);
    expect(cbato).toHaveLength(5);
    expect(admin).toHaveLength(2);
    expect(oaats).toHaveLength(40);
    expect(OAATS_DEFAULT_ITEMS).toHaveLength(40);

    // Verify CBRN is NOT in APART
    const apartItems = academics.filter((a) => a.category === 'APART');
    expect(apartItems).toHaveLength(6);
    expect(apartItems.some((a) => a.title.toUpperCase().includes('CBRN'))).toBe(false);
    expect(APART_FLIGHT_TITLES).toEqual(['Standardization', 'Instruments', 'NVG', 'AMS']);

    // Verify 7 authorized mission symbols
    expect(MISSION_SYMBOLS.map((m) => m.code)).toEqual(['A', 'C', 'D', 'F', 'S', 'T', 'X']);
    expect(getMissionDisplayName('C')).toBe('Combat');
    expect(getMissionDisplayName('F')).toBe('MTF');
  });

  it('persists custom simulator name for UH-72B/C-12 and preserves historical AH-64 seat/NVS on profile change', async () => {
    await saveFlight(
      sampleFlight({
        recordType: 'SIMULATOR',
        aircraftType: 'UH-72B',
        customSimulatorName: 'Lakota-B FTD',
        tailNumber: 'SIM',
      }),
      testDb
    );
    await saveFlight(
      sampleFlight({
        date: '2026-10-20',
        aircraftType: 'AH-64E',
        seatPosition: 'BACK_SEAT',
        nvsTenths: 10,
        dayTenths: 10,
        nightTenths: 0,
      }),
      testDb
    );

    // Switch default aircraft from UH-60L -> AH-64E -> UH-72B
    await changeDefaultAircraft('AH-64E', true, testDb);
    let reqs = await testDb.requirementSettings.get(1);
    expect(reqs?.semiannualTotalHours).toBe(70.0);
    expect(reqs?.semiannualSimHours).toBe(15.0);

    await changeDefaultAircraft('UH-72B', true, testDb);
    reqs = await testDb.requirementSettings.get(1);
    expect(reqs?.annualSimHours).toBeNull(); // UH-72B simulator stays unconfigured

    const flights = await getAllFlights(testDb);
    const simEntry = flights.find((f) => f.aircraftType === 'UH-72B');
    const ah64Entry = flights.find((f) => f.aircraftType === 'AH-64E');

    expect(simEntry?.customSimulatorName).toBe('Lakota-B FTD');
    expect(ah64Entry?.seatPosition).toBe('BACK_SEAT');
    expect(ah64Entry?.nvsTenths).toBe(10);
  });

  it('atomically migrates historical flight iteration keys when renaming an iteration counter', async () => {
    const counterId = await addIterationCounter('Rappel', testDb);
    expect(counterId).not.toBeNull();

    await saveFlight(sampleFlight({ iterations: { Hoist: 1, Rappel: 3 } }), testDb);

    const counter = await testDb.iterationCounterDefinitions.get(counterId!);
    await renameIterationCounter(counter!, 'Fast Rope', testDb);

    const updatedCounter = await testDb.iterationCounterDefinitions.get(counterId!);
    expect(updatedCounter?.name).toBe('Fast Rope');

    const currencies = await testDb.currencyDefinitions.toArray();
    expect(currencies.some((c) => c.targetIterationName === 'Fast Rope')).toBe(true);

    const flights = await getAllFlights(testDb);
    expect(flights[0].iterations['Fast Rope']).toBe(3);
    expect(flights[0].iterations['Rappel']).toBeUndefined();
    expect(flights[0].iterations['Hoist']).toBe(1);
  });

  it('handles CBAT-O auto-date, discrepancy preservation, and Annual Academics Reset All clearing CBAT-O checkboxes', async () => {
    for (let id = 1; id <= 5; id++) {
      await toggleCBATOCheckbox(id, true, '2026-10-25', testDb);
    }
    let cbatoRecord = await testDb.academicItems.get('ANNUAL_CBAT_O');
    expect(cbatoRecord?.completionDate).toBe('2026-10-25');

    // Unchecking one item preserves completionDate (triggers discrepancy)
    await toggleCBATOCheckbox(3, false, '2026-10-26', testDb);
    cbatoRecord = await testDb.academicItems.get('ANNUAL_CBAT_O');
    expect(cbatoRecord?.completionDate).toBe('2026-10-25');

    // Reset All Annual Academics clears both academic dates AND CBAT-O checkboxes
    await resetAcademicCategory('ANNUAL_ACADEMICS', testDb);
    cbatoRecord = await testDb.academicItems.get('ANNUAL_CBAT_O');
    const cbatoItems = await testDb.cbatoItems.toArray();
    expect(cbatoRecord?.completionDate).toBeNull();
    expect(cbatoItems.every((i) => !i.isChecked)).toBe(true);

    // Edit CBAT-O entries: add a new item, delete an existing item, preserve checked states
    await saveCBATOEntries(
      [
        { label: 'AVR-2B', isChecked: true },
        { label: 'CMWS Gen 3', isChecked: true },
        { label: 'CIRCM Overview', isChecked: false },
      ],
      null,
      'Custom CBAT-O list',
      '2026-10-27',
      testDb
    );
    const updatedCbato = await testDb.cbatoItems.orderBy('id').toArray();
    expect(updatedCbato.map((c) => c.label)).toEqual(['AVR-2B', 'CMWS Gen 3', 'CIRCM Overview']);
    expect(updatedCbato.map((c) => c.isChecked)).toEqual([true, true, false]);

    // Deleting the remaining unchecked item auto-populates completion date
    await saveCBATOEntries(
      [
        { label: 'AVR-2B', isChecked: true },
        { label: 'CMWS Gen 3', isChecked: true },
      ],
      null,
      'All remaining checked',
      '2026-10-28',
      testDb
    );
    cbatoRecord = await testDb.academicItems.get('ANNUAL_CBAT_O');
    expect(cbatoRecord?.completionDate).toBe('2026-10-28');
  });

  it('syncs Settings warningThresholdDays across all flight currencies and new iteration counters', async () => {
    const reqs = await getRequirementSettings(testDb);
    await updateRequirementSettings({ ...reqs, warningThresholdDays: 25 }, testDb);

    const currencies = await testDb.currencyDefinitions.toArray();
    expect(currencies.length).toBeGreaterThan(0);
    expect(currencies.every((c) => c.warningThresholdDays === 25)).toBe(true);

    // Newly added iteration counter inherits the configured warningThresholdDays
    await addIterationCounter('Sling', testDb);
    const slingCurr = (await testDb.currencyDefinitions.toArray()).find((c) => c.name === 'Sling');
    expect(slingCurr?.warningThresholdDays).toBe(25);
  });

  it('exports RFC 4180 CSV matching all 19 Android columns and properly escaping special chars', () => {
    const csv = exportFlightsToCsvString([
      sampleFlight({
        remarks: 'Hover, "auto"\nline2',
      }),
    ]);
    const headerLine = csv.split('\r\n')[0];
    expect(headerLine.split(',')).toEqual(CSV_EXPORT_HEADERS);
    expect(CSV_EXPORT_HEADERS).toHaveLength(19);
    expect(csv).toContain('"Hover, ""auto""\nline2"');
    expect(csv).toContain('25 OCT 2026');
    expect(csv).toContain('Hoist: 2');
  });

  it('supports PWA v2 JSON backup round trip, Android v1 migration, and preserves DB on failed restore', async () => {
    // 1. Seed a flight, set Olive & Brass theme, and export PWA v2 backup
    const verifyImport = await insertFlightsAndVerify([sampleFlight()], testDb);
    expect(verifyImport.committedCount).toBe(1);
    expect(verifyImport.committedTotalHours).toBe(2.0);
    await testDb.appSettings.update(1, { themeMode: 'OLIVE_BRASS' });

    const backupV2 = await createJsonBackup(testDb);
    expect(backupV2.schemaVersion).toBe(2);
    expect(backupV2.appSettings.themeMode).toBe('OLIVE_BRASS');

    // Wipe DB via resetDatabase
    await resetDatabase(testDb);
    expect(await testDb.flightEntries.count()).toBe(0);

    // Restore PWA v2 backup
    const parsedV2 = parseAndValidateBackupJson(JSON.stringify(backupV2));
    expect(parsedV2.ok).toBe(true);
    if (parsedV2.ok) {
      const resV2 = await commitBackupRestore(parsedV2.preview, testDb);
      expect(resV2.ok).toBe(true);
      if (resV2.ok) {
        expect(resV2.verifiedFlightCount).toBe(1);
        expect(resV2.verifiedTotalHours).toBe(2.0);
      }
      const restoredSettings = await testDb.appSettings.get(1);
      expect(restoredSettings?.themeMode).toBe('OLIVE_BRASS');
    }

    // 2. Migrate an Android v1 JSON backup (dateEpochDay, iterationsJson, missing tabDescription)
    const androidV1Json = JSON.stringify({
      schemaVersion: 1,
      exportedAt: '2026-10-28T12:00:00Z',
      flights: [
        {
          id: 10,
          dateEpochDay: isoToEpochDay('2026-09-15'),
          recordType: 'AIRCRAFT',
          aircraftType: 'UH-60M',
          tailNumber: '21-54321',
          dutyPosition: 'PC',
          missionSymbol: 'C',
          totalTenths: 25,
          dayTenths: 10,
          nightTenths: 5,
          nvgTenths: 10,
          wxTenths: 0,
          hoodTenths: 0,
          nvsTenths: 0,
          seatPosition: 'NONE',
          isExtension: false,
          iterationsJson: '{"Hoist":3}',
          departure: 'KFBG',
          destination: 'KFBG',
          remarks: 'Imported from Android v1',
        },
      ],
      appSettings: {
        id: 1,
        defaultAircraft: 'UH-60M',
        birthMonth: 7,
        defaultDuty: 'PC',
        homeAirport: 'KFBG',
        defaultMissionSymbol: 'T',
        themeMode: 'DARK',
        grandTotalScope: 'ALL_TIME',
      },
      requirementSettings: {
        id: 1,
        semiannualTotalHours: 48.0,
        semiannualNightHours: 2.0,
        nightTrackingPeriod: 'ANNUAL',
        semiannualNvgHours: 9.0,
        semiannualWxHours: 0.0,
        semiannualHoodHours: 0.0,
        semiannualHWxHours: 5.0,
        annualSimHours: 18.0,
        semiannualSimHours: null,
        ah64FrontSeatHours: 15.0,
        ah64BackSeatHours: 15.0,
        ah64FrontSeatSimHours: 4.5,
        ah64BackSeatSimHours: 4.5,
        warningThresholdDays: 15,
      },
      oaatsItems: [
        { id: 1, monthValue: 11, sortOrder: 0, label: 'Hazard Communications', isChecked: true },
      ],
    });

    const parsedV1 = parseAndValidateBackupJson(androidV1Json);
    expect(parsedV1.ok).toBe(true);
    if (parsedV1.ok) {
      expect(parsedV1.preview.sourcePlatform).toBe('Android v1');
      const resV1 = await commitBackupRestore(parsedV1.preview, testDb);
      expect(resV1.ok).toBe(true);
      if (resV1.ok) {
        expect(resV1.verifiedFlightCount).toBe(1);
        expect(resV1.verifiedTotalHours).toBe(2.5);
      }

      const migratedFlights = await getAllFlights(testDb);
      expect(migratedFlights[0].date).toBe('2026-09-15');
      expect(migratedFlights[0].iterations).toEqual({ Hoist: 3 });
      expect(migratedFlights[0].missionSymbol).toBe('C');

      const migratedOaats = await testDb.oaatsItems.toArray();
      expect(migratedOaats[0].tabDescription).toBe('');
      expect(migratedOaats[0].isChecked).toBe(true);
    }

    // 3. Invalid JSON backup is rejected cleanly without touching existing DB
    const invalid = parseAndValidateBackupJson('{"schemaVersion": 99}');
    expect(invalid.ok).toBe(false);
    expect(await testDb.flightEntries.count()).toBe(1);
  });

  it('stores deduplicated custom aircraft, preserves historical flights on removal, and round-trips custom/new aircraft in JSON backups', async () => {
    // Reject blank
    const emptyRes = await addCustomAircraft('   ', testDb);
    expect(emptyRes.ok).toBe(false);

    // Prevent duplicates against built-in aircraft (including HH-60L / MV-75)
    const builtInDup = await addCustomAircraft('  hh-60l ', testDb);
    expect(builtInDup).toEqual({ ok: true, code: 'HH-60L', created: false, duplicate: true });

    // Add a new custom aircraft with surrounding spaces
    const added = await addCustomAircraft('  Bell 407  ', testDb);
    expect(added).toEqual({ ok: true, code: 'Bell 407', created: true, duplicate: false });

    // Prevent case-insensitive duplicate custom aircraft
    const customDup = await addCustomAircraft('bell 407', testDb);
    expect(customDup).toEqual({ ok: true, code: 'Bell 407', created: false, duplicate: true });

    const list = await getAllCustomAircraft(testDb);
    expect(list.map((c) => c.name)).toEqual(['Bell 407']);

    // Save flights for HH-60M, MV-75, and Bell 407
    await saveFlight(sampleFlight({ aircraftType: 'HH-60M', totalTenths: 15, dayTenths: 15, nightTenths: 0 }), testDb);
    await saveFlight(sampleFlight({ aircraftType: 'MV-75', totalTenths: 20, dayTenths: 20, nightTenths: 0 }), testDb);
    await saveFlight(sampleFlight({ aircraftType: 'Bell 407', totalTenths: 12, dayTenths: 12, nightTenths: 0 }), testDb);

    // Export backup, reset DB, and restore
    const backup = await createJsonBackup(testDb);
    expect(backup.customAircraft?.map((c) => c.name)).toEqual(['Bell 407']);

    await resetDatabase(testDb);
    expect(await getAllCustomAircraft(testDb)).toHaveLength(0);

    const parsed = parseAndValidateBackupJson(JSON.stringify(backup));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      const restored = await commitBackupRestore(parsed.preview, testDb);
      expect(restored.ok).toBe(true);
    }

    expect((await getAllCustomAircraft(testDb)).map((c) => c.name)).toEqual(['Bell 407']);
    const restoredFlights = await getAllFlights(testDb);
    expect(restoredFlights.map((f) => f.aircraftType).sort()).toEqual(['Bell 407', 'HH-60M', 'MV-75']);

    // Removing custom aircraft from selector list preserves historical flight record
    const savedCustom = await getAllCustomAircraft(testDb);
    await deleteCustomAircraft(savedCustom[0].id!, testDb);
    expect(await getAllCustomAircraft(testDb)).toHaveLength(0);
    const flightsAfterDelete = await getAllFlights(testDb);
    expect(flightsAfterDelete.some((f) => f.aircraftType === 'Bell 407')).toBe(true);
  });
});
