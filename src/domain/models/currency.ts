import type { AircraftCode } from './aircraft';
import type { DutyPositionCode, FlightConditionKey } from './aviation';

export type CurrencyRuleType = 'OVERALL_FLIGHT_DATE_BASED' | 'HOUR_BASED' | 'ITERATION_BASED';

export type CurrencyStatus = 'CURRENT' | 'WARNING' | 'EXPIRED';

export interface CurrencyDefinition {
  id?: number;
  name: string;
  ruleType: CurrencyRuleType;
  lookbackDays: number;
  minimumHours: number;
  minimumIterations: number;
  targetCondition: FlightConditionKey | null;
  targetIterationName: string | null;
  targetAircraft: AircraftCode | null;
  targetDuty: DutyPositionCode | null;
  warningThresholdDays: number;
  isEnabled: boolean;
  isSystemDefault: boolean;
}

export interface CurrencyEvaluation {
  definition: CurrencyDefinition;
  status: CurrencyStatus;
  lastQualifyingDate: string | null; // YYYY-MM-DD
  expirationDate: string | null; // YYYY-MM-DD
  daysRemaining: number;
  daysElapsed: number;
  qualifyingProgressTenths: number; // integer tenths for HOUR_BASED
  qualifyingProgress: number; // hours or iterations in window
}

export function createDefaultCurrencies(): Omit<CurrencyDefinition, 'id'>[] {
  return [
    {
      name: 'Overall Flight',
      ruleType: 'OVERALL_FLIGHT_DATE_BASED',
      lookbackDays: 60,
      minimumHours: 0,
      minimumIterations: 0,
      targetCondition: null,
      targetIterationName: null,
      targetAircraft: null,
      targetDuty: null,
      warningThresholdDays: 15,
      isEnabled: true,
      isSystemDefault: true,
    },
    {
      name: 'NVG',
      ruleType: 'HOUR_BASED',
      lookbackDays: 60,
      minimumHours: 1.0,
      minimumIterations: 0,
      targetCondition: 'NVG',
      targetIterationName: null,
      targetAircraft: null,
      targetDuty: null,
      warningThresholdDays: 15,
      isEnabled: true,
      isSystemDefault: true,
    },
    {
      name: 'Hoist',
      ruleType: 'ITERATION_BASED',
      lookbackDays: 120,
      minimumHours: 0,
      minimumIterations: 1,
      targetCondition: null,
      targetIterationName: 'Hoist',
      targetAircraft: null,
      targetDuty: null,
      warningThresholdDays: 15,
      isEnabled: true,
      isSystemDefault: true,
    },
  ];
}
