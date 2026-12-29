import { useState } from 'react';
import {
  AIRCRAFT_DEFINITIONS,
  isBuiltInAircraft,
  type AircraftCode,
} from '../../domain/models/aircraft';
import {
  DUTY_POSITIONS,
  FLIGHT_CONDITIONS,
  type DutyPositionCode,
  type FlightConditionKey,
} from '../../domain/models/aviation';
import type { CurrencyDefinition, CurrencyRuleType } from '../../domain/models/currency';
import { Modal } from '../common/Modal';

interface CurrencyModalProps {
  initial: CurrencyDefinition | null; // null => Add new custom currency
  customAircraftNames: readonly string[];
  iterationCounterNames: readonly string[];
  defaultWarningDays?: number;
  onSave: (currency: CurrencyDefinition) => Promise<void>;
  onClose: () => void;
}

export function CurrencyModal({
  initial,
  customAircraftNames,
  iterationCounterNames,
  defaultWarningDays = 15,
  onSave,
  onClose,
}: CurrencyModalProps) {
  const isEditing = initial !== null;
  const isSystem = initial?.isSystemDefault ?? false;

  const [name, setName] = useState(initial?.name ?? '');
  const [ruleType, setRuleType] = useState<CurrencyRuleType>(
    initial?.ruleType ?? 'HOUR_BASED'
  );
  const [lookbackDays, setLookbackDays] = useState(String(initial?.lookbackDays ?? 60));
  const [minimumHours, setMinimumHours] = useState(
    initial ? initial.minimumHours.toFixed(1) : '1.0'
  );
  const [minimumIterations, setMinimumIterations] = useState(
    String(initial?.minimumIterations ?? 1)
  );
  const [warningDays, setWarningDays] = useState(
    String(initial?.warningThresholdDays ?? defaultWarningDays)
  );
  const [targetCondition, setTargetCondition] = useState<FlightConditionKey | ''>(
    initial?.targetCondition ?? ''
  );
  const [targetIterationName, setTargetIterationName] = useState<string>(
    initial?.targetIterationName ?? iterationCounterNames[0] ?? 'Hoist'
  );
  const [targetAircraft, setTargetAircraft] = useState<AircraftCode | ''>(
    initial?.targetAircraft ?? ''
  );
  const [targetDuty, setTargetDuty] = useState<DutyPositionCode | ''>(
    initial?.targetDuty ?? ''
  );
  const [error, setError] = useState<string | null>(null);

  const handleSave = async () => {
    setError(null);
    const trimmedName = isSystem && initial ? initial.name : name.trim();
    if (!trimmedName) {
      setError('Currency name is required.');
      return;
    }

    const parsedLookback = Math.trunc(Number(lookbackDays));
    if (!Number.isFinite(parsedLookback) || parsedLookback < 1) {
      setError('Lookback period must be at least 1 day.');
      return;
    }

    const parsedWarning = Math.trunc(Number(warningDays));
    if (!Number.isFinite(parsedWarning) || parsedWarning < 0) {
      setError('Warning threshold must be 0 or greater.');
      return;
    }

    const parsedHours = Number(minimumHours);
    const parsedIters = Math.trunc(Number(minimumIterations));

    if (ruleType === 'HOUR_BASED' && (!Number.isFinite(parsedHours) || parsedHours <= 0)) {
      setError('Minimum hours must be greater than 0.0.');
      return;
    }
    if (ruleType === 'ITERATION_BASED' && (!Number.isFinite(parsedIters) || parsedIters < 1)) {
      setError('Minimum iterations must be at least 1.');
      return;
    }

    const definition: CurrencyDefinition = {
      id: initial?.id,
      name: trimmedName,
      ruleType,
      lookbackDays: parsedLookback,
      minimumHours: ruleType === 'HOUR_BASED' ? Math.round(parsedHours * 10) / 10 : 0,
      minimumIterations: ruleType === 'ITERATION_BASED' ? parsedIters : 0,
      targetCondition: ruleType === 'HOUR_BASED' ? (targetCondition || null) : null,
      targetIterationName:
        ruleType === 'ITERATION_BASED' ? targetIterationName.trim() || trimmedName : null,
      targetAircraft: targetAircraft || null,
      targetDuty: targetDuty || null,
      warningThresholdDays: parsedWarning,
      isEnabled: initial?.isEnabled ?? true,
      isSystemDefault: isSystem,
    };

    await onSave(definition);
    onClose();
  };

  return (
    <Modal
      isOpen
      title={
        isEditing
          ? isSystem
            ? `Edit Lookback Rules: ${initial.name}`
            : `Edit Currency: ${initial.name}`
          : 'Add Custom Currency'
      }
      onClose={onClose}
      maxWidthClass="max-w-md"
      footer={
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="btn-secondary">
            Cancel
          </button>
          <button type="button" onClick={handleSave} className="btn-primary">
            Save
          </button>
        </div>
      }
    >
      {error && (
        <div
          role="alert"
          className="rounded-lg bg-[var(--status-red-bg)] text-[var(--status-red)] px-3 py-2 text-xs font-semibold"
        >
          {error}
        </div>
      )}

      {!isSystem && (
        <div>
          <label htmlFor="curr-name" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
            Currency Name *
          </label>
          <input
            id="curr-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g., Hood Currency, Rappel"
            className="input-field"
          />
        </div>
      )}

      {!isEditing && (
        <div>
          <span className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
            Rule Type (Hours OR Iterations)
          </span>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                { id: 'HOUR_BASED', label: 'Hour-based' },
                { id: 'ITERATION_BASED', label: 'Iteration-based' },
              ] as const
            ).map((opt) => (
              <label
                key={opt.id}
                className={`flex items-center justify-center rounded-xl border px-3 py-2 text-xs font-bold cursor-pointer ${
                  ruleType === opt.id
                    ? 'border-[var(--accent-primary)] bg-[var(--accent-container)] text-[var(--accent-on-container)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-card)]'
                }`}
              >
                <input
                  type="radio"
                  name="currRuleType"
                  value={opt.id}
                  checked={ruleType === opt.id}
                  onChange={() => setRuleType(opt.id)}
                  className="sr-only"
                />
                {opt.label}
              </label>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-2.5">
        <div>
          <label htmlFor="curr-lookback" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
            Lookback Period (Days)
          </label>
          <input
            id="curr-lookback"
            type="number"
            inputMode="numeric"
            min="1"
            value={lookbackDays}
            onChange={(e) => setLookbackDays(e.target.value)}
            className="input-field"
          />
        </div>

        <div>
          <label htmlFor="curr-warning" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
            Warning Threshold (Days)
          </label>
          <input
            id="curr-warning"
            type="number"
            inputMode="numeric"
            min="0"
            value={warningDays}
            onChange={(e) => setWarningDays(e.target.value)}
            className="input-field"
          />
        </div>
      </div>

      {ruleType === 'HOUR_BASED' && (
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label htmlFor="curr-min-hours" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Minimum Hours
            </label>
            <input
              id="curr-min-hours"
              type="number"
              inputMode="decimal"
              step="0.1"
              min="0.1"
              value={minimumHours}
              onChange={(e) => setMinimumHours(e.target.value)}
              className="input-field"
            />
          </div>

          <div>
            <label htmlFor="curr-cond" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Target Condition
            </label>
            <select
              id="curr-cond"
              value={targetCondition}
              onChange={(e) => setTargetCondition(e.target.value as FlightConditionKey | '')}
              className="input-field"
            >
              <option value="">Any Flight Time</option>
              {FLIGHT_CONDITIONS.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.displayName} ({c.code})
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {ruleType === 'ITERATION_BASED' && (
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label htmlFor="curr-min-iter" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Minimum Iterations
            </label>
            <input
              id="curr-min-iter"
              type="number"
              inputMode="numeric"
              min="1"
              value={minimumIterations}
              onChange={(e) => setMinimumIterations(e.target.value)}
              className="input-field"
            />
          </div>

          <div>
            <label htmlFor="curr-iter-name" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Iteration Counter
            </label>
            <select
              id="curr-iter-name"
              value={targetIterationName}
              onChange={(e) => setTargetIterationName(e.target.value)}
              className="input-field"
            >
              {Array.from(new Set([...iterationCounterNames, targetIterationName].filter(Boolean))).map(
                (counterName) => (
                  <option key={counterName} value={counterName}>
                    {counterName}
                  </option>
                )
              )}
            </select>
          </div>
        </div>
      )}

      {/* Optional Aircraft & Duty Filters */}
      <div className="grid grid-cols-2 gap-2.5 pt-1">
        <div>
          <label htmlFor="curr-acft" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
            Aircraft Filter (Optional)
          </label>
          <select
            id="curr-acft"
            value={targetAircraft}
            onChange={(e) => setTargetAircraft(e.target.value as AircraftCode | '')}
            className="input-field"
          >
            <option value="">All Aircraft</option>
            {AIRCRAFT_DEFINITIONS.filter((a) => !a.isSimulatorOnly).map((a) => (
              <option key={a.code} value={a.code}>
                {a.displayName}
              </option>
            ))}
            {Array.from(
              new Set([
                ...customAircraftNames,
                ...(targetAircraft && !isBuiltInAircraft(targetAircraft) ? [targetAircraft] : []),
              ])
            )
              .sort((a, b) => a.localeCompare(b))
              .map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
          </select>
        </div>

        <div>
          <label htmlFor="curr-duty" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
            Duty Filter (Optional)
          </label>
          <select
            id="curr-duty"
            value={targetDuty}
            onChange={(e) => setTargetDuty(e.target.value as DutyPositionCode | '')}
            className="input-field"
          >
            <option value="">All Duties</option>
            {DUTY_POSITIONS.filter((d) => d.code !== 'CP' || targetDuty === 'CP').map((d) => (
              <option key={d.code} value={d.code}>
                {d.code} — {d.title}
              </option>
            ))}
          </select>
        </div>
      </div>
    </Modal>
  );
}
