import type { CurrencyStatus } from './currency';
import { addCalendarYears, daysBetween, todayIsoDate } from '../services/dateUtils';

export type AcademicCategory = 'APART' | 'ANNUAL_ACADEMICS';

export interface AcademicItem {
  id: string; // e.g., "APART_STANDARDIZATION", "ANNUAL_CBAT_O"
  category: AcademicCategory;
  title: string;
  completionDate: string | null; // YYYY-MM-DD
  remarks: string;
}

export interface CBATOChecklistItem {
  id: number;
  label: string;
  isChecked: boolean;
}

export type AnnualAcademicBadgeLabel = 'COMPLETE' | 'COMING DUE' | 'EXPIRED' | 'INCOMPLETE';

export interface AnnualAcademicEvaluation {
  status: CurrencyStatus;
  label: AnnualAcademicBadgeLabel;
  expirationDate: string | null;
  daysRemaining: number | null;
}

/**
 * Evaluates an Annual Academic class (including CBAT-O) against a 1-calendar-year
 * expiration period using the configured warning threshold in days.
 * - No completion date -> EXPIRED status color with INCOMPLETE label.
 * - Days remaining < 0 -> EXPIRED (red).
 * - 0 <= days remaining <= warningThresholdDays -> WARNING / COMING DUE (yellow).
 * - Days remaining > warningThresholdDays -> CURRENT / COMPLETE (green).
 */
export function evaluateAnnualAcademicStatus(
  completionDate: string | null,
  warningThresholdDays: number = 15,
  referenceDate: string = todayIsoDate()
): AnnualAcademicEvaluation {
  if (!completionDate) {
    return {
      status: 'EXPIRED',
      label: 'INCOMPLETE',
      expirationDate: null,
      daysRemaining: null,
    };
  }

  const expirationDate = addCalendarYears(completionDate, 1);
  const daysRemaining = daysBetween(referenceDate, expirationDate);
  const safeWarn = Math.max(0, Math.trunc(warningThresholdDays));

  if (daysRemaining < 0) {
    return {
      status: 'EXPIRED',
      label: 'EXPIRED',
      expirationDate,
      daysRemaining,
    };
  }

  if (daysRemaining <= safeWarn) {
    return {
      status: 'WARNING',
      label: 'COMING DUE',
      expirationDate,
      daysRemaining,
    };
  }

  return {
    status: 'CURRENT',
    label: 'COMPLETE',
    expirationDate,
    daysRemaining,
  };
}

export interface CBATOState {
  items: CBATOChecklistItem[];
  completionDate: string | null; // YYYY-MM-DD
  remarks: string;
  allChecked: boolean;
  hasDiscrepancy: boolean;
  isComplete: boolean;
}

export function buildCBATOState(
  items: CBATOChecklistItem[],
  completionDate: string | null,
  remarks: string
): CBATOState {
  const allChecked = items.length > 0 && items.every((i) => i.isChecked);
  const hasDiscrepancy = !allChecked && completionDate !== null;
  const isComplete = allChecked && completionDate !== null;
  return {
    items,
    completionDate,
    remarks,
    allChecked,
    hasDiscrepancy,
    isComplete,
  };
}

export interface AdminRequirementItem {
  id?: number;
  key: string; // "DD_FORM_2992", "ALSE_INSPECTION", "CUSTOM_<ts>"
  name: string;
  description: string;
  completionDate: string | null; // YYYY-MM-DD
  expirationDate: string | null; // YYYY-MM-DD
  warningThresholdDays: number;
  remarks: string;
  isCustom: boolean;
}

export function evaluateAdminStatus(
  item: AdminRequirementItem,
  referenceDate: string = todayIsoDate()
): CurrencyStatus {
  if (!item.expirationDate) return 'EXPIRED';
  const remaining = daysBetween(referenceDate, item.expirationDate);
  if (remaining < 0) return 'EXPIRED';
  if (remaining <= item.warningThresholdDays) return 'WARNING';
  return 'CURRENT';
}

export interface OAATSChecklistItem {
  id?: number;
  monthValue: number; // 1..12
  sortOrder: number;
  label: string;
  tabDescription: string;
  isChecked: boolean;
}

export interface OAATSMonthModule {
  monthValue: number; // 1..12
  monthName: string;
  items: OAATSChecklistItem[];
  isMonthComplete: boolean;
}

export const FISCAL_YEAR_MONTHS: readonly number[] = [10, 11, 12, 1, 2, 3, 4, 5, 6, 7, 8, 9];

export const MONTH_NAMES: readonly string[] = [
  '',
  'JANUARY',
  'FEBRUARY',
  'MARCH',
  'APRIL',
  'MAY',
  'JUNE',
  'JULY',
  'AUGUST',
  'SEPTEMBER',
  'OCTOBER',
  'NOVEMBER',
  'DECEMBER',
];

export const APART_FLIGHT_TITLES: readonly string[] = [
  'Standardization',
  'Instruments',
  'NVG',
  'AMS',
];

export const APART_ACADEMIC_TITLES: readonly string[] = [
  'Oral Evaluation',
  'Foundational Knowledge Exam',
];

export const ANNUAL_ACADEMIC_ORDER: readonly string[] = [
  'CBRN Flight',
  'ACT-E',
  'HIRTA',
  'ROC-V',
  'CBAT-C',
  'CBAT-O',
];

export function createDefaultAcademicItems(): AcademicItem[] {
  const apart: AcademicItem[] = [...APART_FLIGHT_TITLES, ...APART_ACADEMIC_TITLES].map((title) => ({
    id: `APART_${title.toUpperCase().replace(/\s+/g, '_')}`,
    category: 'APART',
    title,
    completionDate: null,
    remarks: '',
  }));

  const annual: AcademicItem[] = ANNUAL_ACADEMIC_ORDER.map((title) => ({
    id: `ANNUAL_${title.toUpperCase().replace(/\s+/g, '_').replace(/-/g, '_')}`,
    category: 'ANNUAL_ACADEMICS',
    title,
    completionDate: null,
    remarks: '',
  }));

  return [...apart, ...annual];
}

export function createDefaultCBATOItems(): CBATOChecklistItem[] {
  return [
    { id: 1, label: 'AVR-2B', isChecked: false },
    { id: 2, label: 'APR-39 (V)1/4', isChecked: false },
    { id: 3, label: 'CMWS Gen 3', isChecked: false },
    { id: 4, label: 'Laser Safety', isChecked: false },
    { id: 5, label: 'Fundamentals', isChecked: false },
  ];
}

export function createDefaultAdminRequirements(): Omit<AdminRequirementItem, 'id'>[] {
  return [
    {
      key: 'DD_FORM_2992',
      name: 'DD Form 2992 / Flight Physical',
      description: 'Annual Flight Physical Expiration',
      completionDate: null,
      expirationDate: null,
      warningThresholdDays: 15,
      remarks: '',
      isCustom: false,
    },
    {
      key: 'ALSE_INSPECTION',
      name: 'ALSE Inspection',
      description: 'Aviation Life Support Equipment periodic inspection',
      completionDate: null,
      expirationDate: null,
      warningThresholdDays: 15,
      remarks: '',
      isCustom: false,
    },
  ];
}

export interface OAATSDefaultDefinition {
  monthValue: number;
  sortOrder: number;
  label: string;
  tabDescription: string;
}

/**
 * Exact 40 default syllabus classes across the 12 Army fiscal year months
 * from AndroidApp/OAATS Defaults.xlsx & OAATSDefaults.kt.
 */
export const OAATS_DEFAULT_ITEMS: readonly OAATSDefaultDefinition[] = [
  // October (10)
  { monthValue: 10, sortOrder: 0, label: 'Bloodborne Pathogens', tabDescription: 'Safety-29 CFR & 1910' },
  { monthValue: 10, sortOrder: 1, label: 'Fort Pickett LAO', tabDescription: 'ATIS Website' },
  { monthValue: 10, sortOrder: 2, label: 'Altitude Physiology', tabDescription: 'Aeromedical' },
  { monthValue: 10, sortOrder: 3, label: 'Avn Pro Cloth & Equip', tabDescription: 'Avn Life Support Equipment' },

  // November (11)
  { monthValue: 11, sortOrder: 0, label: 'Hazard Communications', tabDescription: 'Safety-29 CFR & 1910' },
  { monthValue: 11, sortOrder: 1, label: 'Cold Weather Ops', tabDescription: 'Annual Aircrew' },
  { monthValue: 11, sortOrder: 2, label: 'Exogenous Factors', tabDescription: 'Aeromedical' },

  // December (12)
  { monthValue: 12, sortOrder: 0, label: 'Personal Pro Equip', tabDescription: 'Safety-29 CFR & 1910' },
  { monthValue: 12, sortOrder: 1, label: 'NVG Review', tabDescription: 'NVG Academics' },
  { monthValue: 12, sortOrder: 2, label: 'MBO and FMAA', tabDescription: 'Annual Aircrew' },

  // January (1)
  { monthValue: 1, sortOrder: 0, label: 'Respiratory Protection', tabDescription: 'Safety-Annual' },
  { monthValue: 1, sortOrder: 1, label: 'Stress and Fatigue', tabDescription: 'Aeromedical' },
  { monthValue: 1, sortOrder: 2, label: 'FAA Line up and Wait', tabDescription: 'Annual Aircrew' },

  // February (2)
  { monthValue: 2, sortOrder: 0, label: 'Aviation Fuel Opns', tabDescription: 'Safety-Annual' },
  { monthValue: 2, sortOrder: 1, label: 'Survival Vest', tabDescription: 'Avn Life Support Equipment' },
  { monthValue: 2, sortOrder: 2, label: 'Noise & Vibrations', tabDescription: 'Aeromedical' },

  // March (3)
  { monthValue: 3, sortOrder: 0, label: 'Accident Prevention', tabDescription: 'Safety-Annual' },
  { monthValue: 3, sortOrder: 1, label: 'Aviation Survival Kits', tabDescription: 'Avn Life Support Equipment' },
  { monthValue: 3, sortOrder: 2, label: 'Air Assault Ops', tabDescription: 'Annual Aircrew' },
  { monthValue: 3, sortOrder: 3, label: 'HIRTA', tabDescription: 'Annual Aircrew' },

  // April (4)
  { monthValue: 4, sortOrder: 0, label: 'Operational Haz Report', tabDescription: 'Safety-Annual' },
  { monthValue: 4, sortOrder: 1, label: 'Flight Helmets', tabDescription: 'Avn Life Support Equipment' },
  { monthValue: 4, sortOrder: 2, label: 'Spatial Disorientation', tabDescription: 'Aeromedical' },
  { monthValue: 4, sortOrder: 3, label: 'Forklift Safety', tabDescription: 'Safety-Annual' },

  // May (5)
  { monthValue: 5, sortOrder: 0, label: 'Laser & Radiation', tabDescription: 'Safety-Annual' },
  { monthValue: 5, sortOrder: 1, label: 'Aircrew Rest. Harness', tabDescription: 'Avn Life Support Equipment' },
  { monthValue: 5, sortOrder: 2, label: 'Desert Operations', tabDescription: 'Annual Aircrew' },

  // June (6)
  { monthValue: 6, sortOrder: 0, label: 'Hearing Conservation', tabDescription: 'Safety-Annual' },
  { monthValue: 6, sortOrder: 1, label: 'Hot Wx Ops', tabDescription: 'Annual Aircrew' },
  { monthValue: 6, sortOrder: 2, label: 'Flight Clothing', tabDescription: 'Avn Life Support Equipment' },

  // July (7)
  { monthValue: 7, sortOrder: 0, label: 'Corrosion Avn Refresh', tabDescription: 'Safety-Annual' },
  { monthValue: 7, sortOrder: 1, label: 'Airspace', tabDescription: 'Annual Aircrew' },
  { monthValue: 7, sortOrder: 2, label: 'Aviation Mission Planning', tabDescription: 'Aviation Mission Survivability' },

  // August (8)
  { monthValue: 8, sortOrder: 0, label: 'Air Mission Commander', tabDescription: 'Annual Aircrew' },
  { monthValue: 8, sortOrder: 1, label: 'Occupational Health', tabDescription: 'Safety-Annual' },
  { monthValue: 8, sortOrder: 2, label: 'NVG Mission Planning', tabDescription: 'NVG Academics' },
  { monthValue: 8, sortOrder: 3, label: 'Survival Transmitters', tabDescription: 'Avn Life Support Equipment' },

  // September (9)
  { monthValue: 9, sortOrder: 0, label: 'Confined Space Opns.', tabDescription: 'Safety-Annual' },
  { monthValue: 9, sortOrder: 1, label: 'DOD FLIP', tabDescription: 'Annual Aircrew' },
  { monthValue: 9, sortOrder: 2, label: 'First Aid Kit', tabDescription: 'Avn Life Support Equipment' },
];

export function createDefaultOAATSItems(): Omit<OAATSChecklistItem, 'id'>[] {
  return OAATS_DEFAULT_ITEMS.map((item) => ({
    monthValue: item.monthValue,
    sortOrder: item.sortOrder,
    label: item.label,
    tabDescription: item.tabDescription,
    isChecked: false,
  }));
}
