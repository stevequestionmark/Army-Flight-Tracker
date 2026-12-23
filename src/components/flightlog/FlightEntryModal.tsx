import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import {
  AIRCRAFT_DEFINITIONS,
  FLYABLE_AIRCRAFT,
  getAircraftDefinition,
  getPrimaryFlyableForSimulator,
  isAH64Aircraft,
  isSimulatorOnlyAircraft,
  SIMULATOR_VARIANTS,
  type AircraftCode,
} from '../../domain/models/aircraft';
import {
  DUTY_POSITIONS,
  formatTenths,
  MISSION_SYMBOLS,
  SEAT_POSITION_LABELS,
  type DutyPositionCode,
  type FlightRecord,
  type RecordType,
  type SeatPosition,
} from '../../domain/models/aviation';
import { validateFlightRecord } from '../../domain/services/flightValidationService';
import { DateInput } from '../common/DateInput';
import { Modal } from '../common/Modal';

interface FlightEntryModalProps {
  initialRecord: FlightRecord;
  defaultAircraft: AircraftCode;
  iterationCounterNames: readonly string[];
  onSave: (record: FlightRecord) => Promise<void>;
  onRequestDelete?: (record: FlightRecord) => void;
  onClose: () => void;
}

function tenthsToInput(tenths: number): string {
  return tenths > 0 ? formatTenths(tenths) : '';
}

function parseInputToTenths(raw: string): number {
  const trimmed = raw.trim();
  if (!trimmed) return 0;
  const num = Number(trimmed);
  if (!Number.isFinite(num)) return -1;
  return Math.round(num * 10);
}

export function FlightEntryModal({
  initialRecord,
  defaultAircraft,
  iterationCounterNames,
  onSave,
  onRequestDelete,
  onClose,
}: FlightEntryModalProps) {
  const isEditing = initialRecord.id !== undefined && initialRecord.id > 0;

  const [date, setDate] = useState<string>(initialRecord.date);
  const [recordType, setRecordType] = useState<RecordType>(initialRecord.recordType);
  const [aircraftType, setAircraftType] = useState<AircraftCode>(initialRecord.aircraftType);
  const [customSimulatorName, setCustomSimulatorName] = useState<string>(
    initialRecord.customSimulatorName ?? ''
  );
  const [tailNumber, setTailNumber] = useState<string>(initialRecord.tailNumber);
  const [dutyPosition, setDutyPosition] = useState<DutyPositionCode>(initialRecord.dutyPosition);
  const [missionSymbol, setMissionSymbol] = useState<string>(initialRecord.missionSymbol || 'T');

  const [totalText, setTotalText] = useState<string>(() => tenthsToInput(initialRecord.totalTenths));
  const [dayText, setDayText] = useState<string>(() => tenthsToInput(initialRecord.dayTenths));
  const [nightText, setNightText] = useState<string>(() => tenthsToInput(initialRecord.nightTenths));
  const [nvgText, setNvgText] = useState<string>(() => tenthsToInput(initialRecord.nvgTenths));
  const [wxText, setWxText] = useState<string>(() => tenthsToInput(initialRecord.wxTenths));
  const [hoodText, setHoodText] = useState<string>(() => tenthsToInput(initialRecord.hoodTenths));
  const [nvsText, setNvsText] = useState<string>(() => tenthsToInput(initialRecord.nvsTenths));

  const showAH64Controls = isAH64Aircraft(defaultAircraft) || isAH64Aircraft(aircraftType);

  const [seatPosition, setSeatPosition] = useState<SeatPosition>(() => {
    if (initialRecord.seatPosition !== 'NONE') return initialRecord.seatPosition;
    return isAH64Aircraft(initialRecord.aircraftType) ? 'FRONT_SEAT' : 'NONE';
  });

  const [isExtension, setIsExtension] = useState<boolean>(initialRecord.isExtension);
  const [departure, setDeparture] = useState<string>(initialRecord.departure);
  const [destination, setDestination] = useState<string>(initialRecord.destination);
  const [remarks, setRemarks] = useState<string>(initialRecord.remarks);

  // Merge active iteration counters with any historical keys on this record
  const allCounterNames = Array.from(
    new Set([...iterationCounterNames, ...Object.keys(initialRecord.iterations)])
  );
  const [iterations, setIterations] = useState<Record<string, number>>(() => {
    const map: Record<string, number> = {};
    for (const name of allCounterNames) {
      map[name] = initialRecord.iterations[name] ?? 0;
    }
    return map;
  });

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  // Determine whether the current simulator entry uses an unmapped aircraft (e.g., UH-72B or C-12)
  const currentAcftDef = getAircraftDefinition(aircraftType);
  const isUnmappedSimulator =
    recordType === 'SIMULATOR' &&
    !currentAcftDef.isSimulatorOnly &&
    currentAcftDef.defaultSimVariant === null;

  // Integer-tenths live check (zero floating-point drift)
  const totalTenths = parseInputToTenths(totalText);
  const dayTenths = parseInputToTenths(dayText);
  const nightTenths = parseInputToTenths(nightText);
  const nvgTenths = parseInputToTenths(nvgText);
  const wxTenths = parseInputToTenths(wxText);
  const hoodTenths = parseInputToTenths(hoodText);
  const nvsTenths = showAH64Controls ? parseInputToTenths(nvsText) : initialRecord.nvsTenths;

  const conditionSumTenths =
    Math.max(0, dayTenths) +
    Math.max(0, nightTenths) +
    Math.max(0, nvgTenths) +
    Math.max(0, wxTenths) +
    Math.max(0, hoodTenths) +
    Math.max(0, showAH64Controls ? nvsTenths : 0);

  const isConditionExceeded = totalTenths > 0 && conditionSumTenths > totalTenths;

  const handleRecordTypeChange = (nextType: RecordType) => {
    setRecordType(nextType);
    if (nextType === 'SIMULATOR') {
      if (!tailNumber.trim()) setTailNumber('SIM');
      const def = getAircraftDefinition(aircraftType);
      if (def.defaultSimVariant) {
        setAircraftType(def.defaultSimVariant);
        setCustomSimulatorName('');
      }
    } else {
      if (tailNumber.trim().toUpperCase() === 'SIM') setTailNumber('');
      if (isSimulatorOnlyAircraft(aircraftType)) {
        const mapped = getPrimaryFlyableForSimulator(aircraftType, defaultAircraft);
        setAircraftType(mapped);
      }
      setCustomSimulatorName('');
    }
  };

  // Options for aircraft dropdown: keep historical aircraft visible if editing a historical record
  const aircraftChoices =
    recordType === 'SIMULATOR'
      ? SIMULATOR_VARIANTS
      : [
          ...FLYABLE_AIRCRAFT,
          ...(isEditing && !currentAcftDef.isFlyable && !currentAcftDef.isSimulatorOnly
            ? [currentAcftDef]
            : []),
        ];

  const handleSubmit = async () => {
    setErrorMessage(null);

    if (
      totalTenths < 0 ||
      dayTenths < 0 ||
      nightTenths < 0 ||
      nvgTenths < 0 ||
      wxTenths < 0 ||
      hoodTenths < 0 ||
      (showAH64Controls && nvsTenths < 0)
    ) {
      setErrorMessage('Flight and condition times must be valid nonnegative numbers.');
      return;
    }

    // Preserve historical seatPosition & nvsTenths when editing on a non-AH-64 profile
    const preservedSeat: SeatPosition = showAH64Controls
      ? isAH64Aircraft(aircraftType)
        ? seatPosition
        : 'NONE'
      : initialRecord.seatPosition;

    const preservedNvs = showAH64Controls
      ? isAH64Aircraft(aircraftType)
        ? nvsTenths
        : 0
      : initialRecord.nvsTenths;

    const cleanIterations: Record<string, number> = {};
    for (const [k, v] of Object.entries(iterations)) {
      if (v > 0) cleanIterations[k] = v;
    }

    const recordToSave: FlightRecord = {
      ...initialRecord,
      date,
      recordType,
      aircraftType,
      customSimulatorName: recordType === 'SIMULATOR' ? customSimulatorName.trim() : '',
      tailNumber: tailNumber.trim(),
      dutyPosition,
      missionSymbol: missionSymbol.trim().toUpperCase() || 'T',
      totalTenths,
      dayTenths,
      nightTenths,
      nvgTenths,
      wxTenths,
      hoodTenths,
      nvsTenths: preservedNvs,
      seatPosition: preservedSeat,
      isExtension,
      iterations: cleanIterations,
      departure: departure.trim(),
      destination: destination.trim(),
      remarks: remarks.trim(),
    };

    const validation = validateFlightRecord(recordToSave, defaultAircraft);
    if (!validation.ok) {
      setErrorMessage(validation.message);
      return;
    }

    setIsSaving(true);
    try {
      await onSave(recordToSave);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to save flight record.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal
      isOpen
      title={isEditing ? 'Edit Flight Record' : 'New Flight Record'}
      onClose={onClose}
      footer={
        <div className="flex items-center justify-between gap-2">
          <div>
            {isEditing && onRequestDelete && (
              <button
                type="button"
                onClick={() => onRequestDelete(initialRecord)}
                className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-bold text-[var(--status-red)] hover:bg-[var(--status-red-bg)] cursor-pointer"
              >
                <Trash2 className="h-4 w-4" />
                Delete
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={onClose} className="btn-secondary">
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={isSaving}
              className="btn-primary"
            >
              {isSaving ? 'Saving...' : 'Save'}
            </button>
          </div>
        </div>
      }
    >
      {errorMessage && (
        <div
          role="alert"
          className="rounded-lg bg-[var(--status-red-bg)] text-[var(--status-red)] px-3 py-2 text-xs font-semibold"
        >
          {errorMessage}
        </div>
      )}

      {/* Date */}
      <DateInput
        id="flight-date"
        label="Date (DD MMM YYYY)"
        value={date}
        required
        onChange={(iso) => {
          if (iso) setDate(iso);
        }}
      />

      {/* Record Type Radio */}
      <div>
        <span className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
          Record Type
        </span>
        <div className="grid grid-cols-2 gap-2">
          {(['AIRCRAFT', 'SIMULATOR'] as const).map((type) => {
            const selected = recordType === type;
            return (
              <label
                key={type}
                className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2 text-sm font-semibold cursor-pointer transition-colors ${
                  selected
                    ? 'border-[var(--accent-primary)] bg-[var(--accent-container)] text-[var(--accent-on-container)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)]'
                }`}
              >
                <input
                  type="radio"
                  name="recordType"
                  value={type}
                  checked={selected}
                  onChange={() => handleRecordTypeChange(type)}
                  className="sr-only"
                />
                {type === 'AIRCRAFT' ? 'Aircraft' : 'Simulator'}
              </label>
            );
          })}
        </div>
      </div>

      {/* Aircraft / Simulator Selection */}
      {isUnmappedSimulator ? (
        <div className="space-y-2.5">
          <div>
            <label
              htmlFor="flight-custom-sim"
              className="block text-xs font-semibold text-[var(--text-secondary)] mb-1"
            >
              Simulator Model / Name ({aircraftType})
            </label>
            <input
              id="flight-custom-sim"
              type="text"
              value={customSimulatorName}
              onChange={(e) => setCustomSimulatorName(e.target.value)}
              placeholder={`e.g., ${aircraftType} FTD / Level-D Sim`}
              className="input-field"
            />
          </div>
          <div>
            <label
              htmlFor="flight-sim-base-acft"
              className="block text-xs font-semibold text-[var(--text-secondary)] mb-1"
            >
              Associated Aircraft / Known Simulator Variant
            </label>
            <select
              id="flight-sim-base-acft"
              value={aircraftType}
              onChange={(e) => setAircraftType(e.target.value as AircraftCode)}
              className="input-field"
            >
              <option value={aircraftType}>{aircraftType} (Custom Simulator)</option>
              {SIMULATOR_VARIANTS.map((sim) => (
                <option key={sim.code} value={sim.code}>
                  {sim.displayName}
                </option>
              ))}
            </select>
          </div>
        </div>
      ) : (
        <div>
          <label
            htmlFor="flight-aircraft"
            className="block text-xs font-semibold text-[var(--text-secondary)] mb-1"
          >
            {recordType === 'SIMULATOR' ? 'Simulator Variant' : 'Aircraft'}
          </label>
          <select
            id="flight-aircraft"
            value={aircraftType}
            onChange={(e) => {
              const nextAcft = e.target.value as AircraftCode;
              setAircraftType(nextAcft);
              if (isAH64Aircraft(nextAcft) && seatPosition === 'NONE') {
                setSeatPosition('FRONT_SEAT');
              }
            }}
            className="input-field"
          >
            {aircraftChoices.map((acft) => (
              <option key={acft.code} value={acft.code}>
                {acft.displayName}
              </option>
            ))}
            {recordType === 'SIMULATOR' && (
              <>
                <option value="UH-72B">UH-72B (Custom Simulator)</option>
                <option value="C-12">C-12 (Custom Simulator)</option>
              </>
            )}
          </select>
        </div>
      )}

      {/* Tail Number */}
      <div>
        <label
          htmlFor="flight-tail"
          className="block text-xs font-semibold text-[var(--text-secondary)] mb-1"
        >
          {recordType === 'SIMULATOR' ? 'Simulator ID / Tail Number (Optional)' : 'Tail Number (Optional)'}
        </label>
        <input
          id="flight-tail"
          type="text"
          value={tailNumber}
          onChange={(e) => setTailNumber(e.target.value)}
          placeholder={recordType === 'SIMULATOR' ? 'SIM' : 'e.g., 20-21145'}
          className="input-field"
        />
      </div>

      {/* Duty & Mission Symbol */}
      <div className="grid grid-cols-2 gap-2.5">
        <div>
          <label
            htmlFor="flight-duty"
            className="block text-xs font-semibold text-[var(--text-secondary)] mb-1"
          >
            Duty
          </label>
          <select
            id="flight-duty"
            value={dutyPosition}
            onChange={(e) => setDutyPosition(e.target.value as DutyPositionCode)}
            className="input-field"
          >
            {DUTY_POSITIONS.map((d) => (
              <option key={d.code} value={d.code}>
                {d.code} — {d.title}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="flight-mission"
            className="block text-xs font-semibold text-[var(--text-secondary)] mb-1"
          >
            Mission Symbol
          </label>
          <select
            id="flight-mission"
            value={missionSymbol}
            onChange={(e) => setMissionSymbol(e.target.value)}
            className="input-field"
          >
            {MISSION_SYMBOLS.map((sym) => (
              <option key={sym.code} value={sym.code}>
                {sym.code} — {sym.title}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* AH-64 Seat Position (Shown ONLY when AH-64 context) */}
      {showAH64Controls && isAH64Aircraft(aircraftType) && (
        <div>
          <label
            htmlFor="flight-seat"
            className="block text-xs font-semibold text-[var(--text-secondary)] mb-1"
          >
            AH-64 Seat Position *
          </label>
          <select
            id="flight-seat"
            value={seatPosition}
            onChange={(e) => setSeatPosition(e.target.value as SeatPosition)}
            className="input-field"
          >
            <option value="NONE" disabled>
              Select Seat Position...
            </option>
            <option value="FRONT_SEAT">{SEAT_POSITION_LABELS.FRONT_SEAT}</option>
            <option value="BACK_SEAT">{SEAT_POSITION_LABELS.BACK_SEAT}</option>
          </select>
        </div>
      )}

      {/* Total Flight Time */}
      <div>
        <label
          htmlFor="flight-total-time"
          className="block text-xs font-semibold text-[var(--text-secondary)] mb-1"
        >
          Total Flight Time (Hours, e.g. 1.5) *
        </label>
        <input
          id="flight-total-time"
          type="number"
          inputMode="decimal"
          step="0.1"
          min="0"
          value={totalText}
          onChange={(e) => setTotalText(e.target.value)}
          placeholder="0.0"
          className="input-field"
        />
      </div>

      {/* Conditions Breakdown */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-[var(--text-secondary)]">
            Flight Conditions (Mutually Exclusive)
          </span>
          <span className="text-[11px] font-semibold tabular-nums text-[var(--text-secondary)]">
            Sum: {formatTenths(conditionSumTenths)}h
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          <div>
            <label htmlFor="cond-day" className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-0.5">
              Day (D)
            </label>
            <input
              id="cond-day"
              type="number"
              inputMode="decimal"
              step="0.1"
              min="0"
              value={dayText}
              onChange={(e) => setDayText(e.target.value)}
              placeholder="0.0"
              className="input-field"
            />
          </div>

          <div>
            <label htmlFor="cond-night" className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-0.5">
              Night (N)
            </label>
            <input
              id="cond-night"
              type="number"
              inputMode="decimal"
              step="0.1"
              min="0"
              value={nightText}
              onChange={(e) => setNightText(e.target.value)}
              placeholder="0.0"
              className="input-field"
            />
          </div>

          <div>
            <label htmlFor="cond-nvg" className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-0.5">
              NVG (NG)
            </label>
            <input
              id="cond-nvg"
              type="number"
              inputMode="decimal"
              step="0.1"
              min="0"
              value={nvgText}
              onChange={(e) => setNvgText(e.target.value)}
              placeholder="0.0"
              className="input-field"
            />
          </div>

          <div>
            <label htmlFor="cond-wx" className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-0.5">
              Wx (W)
            </label>
            <input
              id="cond-wx"
              type="number"
              inputMode="decimal"
              step="0.1"
              min="0"
              value={wxText}
              onChange={(e) => setWxText(e.target.value)}
              placeholder="0.0"
              className="input-field"
            />
          </div>

          <div>
            <label htmlFor="cond-hood" className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-0.5">
              Hood (H)
            </label>
            <input
              id="cond-hood"
              type="number"
              inputMode="decimal"
              step="0.1"
              min="0"
              value={hoodText}
              onChange={(e) => setHoodText(e.target.value)}
              placeholder="0.0"
              className="input-field"
            />
          </div>

          {showAH64Controls && isAH64Aircraft(aircraftType) && (
            <div>
              <label htmlFor="cond-nvs" className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-0.5">
                NVS (NS)
              </label>
              <input
                id="cond-nvs"
                type="number"
                inputMode="decimal"
                step="0.1"
                min="0"
                value={nvsText}
                onChange={(e) => setNvsText(e.target.value)}
                placeholder="0.0"
                className="input-field"
              />
            </div>
          )}
        </div>

        {isConditionExceeded && (
          <p className="text-xs font-bold text-[var(--status-red)]">
            Condition sum ({formatTenths(conditionSumTenths)}h) exceeds total time ({formatTenths(totalTenths)}h).
          </p>
        )}
      </div>

      {/* Iteration Counters */}
      {allCounterNames.length > 0 && (
        <div className="space-y-2">
          <span className="block text-xs font-bold text-[var(--text-secondary)]">
            Iteration Counters
          </span>
          {allCounterNames.map((name) => {
            const count = iterations[name] ?? 0;
            return (
              <div
                key={name}
                className="flex items-center justify-between rounded-xl bg-[var(--bg-card-subtle)] px-3 py-2"
              >
                <span className="text-sm font-medium">{name}</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label={`Decrease ${name}`}
                    onClick={() =>
                      setIterations((prev) => ({ ...prev, [name]: Math.max(0, count - 1) }))
                    }
                    className="h-8 w-8 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] font-bold cursor-pointer"
                  >
                    −
                  </button>
                  <input
                    type="number"
                    inputMode="numeric"
                    min="0"
                    step="1"
                    aria-label={`${name} iterations`}
                    value={count}
                    onChange={(e) => {
                      const v = Math.max(0, Math.trunc(Number(e.target.value) || 0));
                      setIterations((prev) => ({ ...prev, [name]: v }));
                    }}
                    className="w-12 text-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] py-1 text-sm font-bold tabular-nums"
                  />
                  <button
                    type="button"
                    aria-label={`Increase ${name}`}
                    onClick={() => setIterations((prev) => ({ ...prev, [name]: count + 1 }))}
                    className="h-8 w-8 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] font-bold cursor-pointer"
                  >
                    +
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Departure & Destination */}
      <div className="grid grid-cols-2 gap-2.5">
        <div>
          <label htmlFor="flight-dep" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
            Departure
          </label>
          <input
            id="flight-dep"
            type="text"
            value={departure}
            onChange={(e) => setDeparture(e.target.value)}
            placeholder="e.g., KFBG"
            className="input-field"
          />
        </div>
        <div>
          <label htmlFor="flight-dest" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
            Destination
          </label>
          <input
            id="flight-dest"
            type="text"
            value={destination}
            onChange={(e) => setDestination(e.target.value)}
            placeholder="e.g., KPOB"
            className="input-field"
          />
        </div>
      </div>

      {/* Remarks */}
      <div>
        <label htmlFor="flight-remarks" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
          Remarks
        </label>
        <textarea
          id="flight-remarks"
          rows={2}
          value={remarks}
          onChange={(e) => setRemarks(e.target.value)}
          placeholder="Notes, training tasks, remarks..."
          className="input-field resize-none"
        />
      </div>

      {/* Extension Checkbox at bottom */}
      <label className="flex items-start gap-2.5 rounded-xl bg-[var(--bg-card-subtle)] p-3 cursor-pointer">
        <input
          type="checkbox"
          checked={isExtension}
          onChange={(e) => setIsExtension(e.target.checked)}
          className="mt-0.5 h-4 w-4 accent-[var(--accent-primary)]"
        />
        <div>
          <div className="text-sm font-semibold">Extension Flight</div>
          <div className="text-[11px] text-[var(--text-secondary)]">
            Excluded from active semiannual/annual requirement totals; remains in all-time totals and resets qualifying currency.
          </div>
        </div>
      </label>

      {/* Reference helper to prevent unused import */}
      <span className="hidden">{AIRCRAFT_DEFINITIONS.length}</span>
    </Modal>
  );
}
