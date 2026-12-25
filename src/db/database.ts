import Dexie, { type EntityTable } from 'dexie';
import type {
  AcademicItem,
  AdminRequirementItem,
  CBATOChecklistItem,
  OAATSChecklistItem,
} from '../domain/models/academics';
import type { CustomAircraftDefinition } from '../domain/models/aircraft';
import type {
  AppSettings,
  FlightRecord,
  IterationCounterDefinition,
  RequirementSettings,
} from '../domain/models/aviation';
import type { CurrencyDefinition } from '../domain/models/currency';

export class FlightTrackerDatabase extends Dexie {
  flightEntries!: EntityTable<FlightRecord, 'id'>;
  requirementSettings!: EntityTable<RequirementSettings, 'id'>;
  appSettings!: EntityTable<AppSettings, 'id'>;
  currencyDefinitions!: EntityTable<CurrencyDefinition, 'id'>;
  iterationCounterDefinitions!: EntityTable<IterationCounterDefinition, 'id'>;
  academicItems!: EntityTable<AcademicItem, 'id'>;
  cbatoItems!: EntityTable<CBATOChecklistItem, 'id'>;
  adminRequirements!: EntityTable<AdminRequirementItem, 'id'>;
  oaatsItems!: EntityTable<OAATSChecklistItem, 'id'>;
  customAircraft!: EntityTable<CustomAircraftDefinition, 'id'>;

  constructor(name = 'ArmyFlightTrackerDB') {
    super(name);
    this.version(1).stores({
      flightEntries: '++id, date, aircraftType, recordType, dutyPosition, missionSymbol',
      requirementSettings: 'id',
      appSettings: 'id',
      currencyDefinitions: '++id, name, ruleType, isEnabled',
      iterationCounterDefinitions: '++id, name, isEnabled',
      academicItems: 'id, category',
      cbatoItems: 'id',
      adminRequirements: '++id, key, isCustom',
      oaatsItems: '++id, monthValue, [monthValue+sortOrder]',
    });
    // v2 adds user-defined custom aircraft designations without altering existing tables
    this.version(2).stores({
      customAircraft: '++id, &name',
    });
  }
}

export const db = new FlightTrackerDatabase();
