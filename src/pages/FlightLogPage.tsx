import { useEffect, useMemo, useState } from 'react';
import {
  ArrowUp,
  Filter,
  Plus,
  Search,
  X,
} from 'lucide-react';
import {
  AIRCRAFT_DEFINITIONS,
  isAH64Aircraft,
  isBuiltInAircraft,
  type AircraftCode,
} from '../domain/models/aircraft';
import {
  DUTY_POSITIONS,
  formatTenths,
  getMissionDisplayName,
  MISSION_SYMBOLS,
  SEAT_POSITION_LABELS,
  type DutyPositionCode,
  type FlightRecord,
  type RecordType,
  type SeatPosition,
} from '../domain/models/aviation';
import { formatMilitaryDate, todayIsoDate } from '../domain/services/dateUtils';
import {
  useAllFlights,
  useAppSettings,
  useCustomAircraft,
  useIterationCounters,
} from '../hooks/useTrackerData';
import { deleteFlight, saveFlight } from '../repositories/flightRepository';
import { ConfirmationDialog } from '../components/common/ConfirmationDialog';
import { DateInput } from '../components/common/DateInput';
import { FlightEntryModal } from '../components/flightlog/FlightEntryModal';

interface FlightLogFilterState {
  searchQuery: string;
  aircraftType: AircraftCode | '';
  missionSymbol: string;
  dutyPosition: DutyPositionCode | '';
  recordType: RecordType | '';
  extensionMode: '' | 'EXTENSION' | 'STANDARD';
  seatPosition: SeatPosition | '';
  startDate: string | null;
  endDate: string | null;
}

const EMPTY_FILTER: FlightLogFilterState = {
  searchQuery: '',
  aircraftType: '',
  missionSymbol: '',
  dutyPosition: '',
  recordType: '',
  extensionMode: '',
  seatPosition: '',
  startDate: null,
  endDate: null,
};

function ConditionChip({ text }: { text: string }) {
  return (
    <span className="inline-block rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-[var(--text-primary)]">
      {text}
    </span>
  );
}

export function FlightLogPage() {
  const flights = useAllFlights();
  const appSettings = useAppSettings();
  const counters = useIterationCounters();
  const customAircraft = useCustomAircraft();

  const [filter, setFilter] = useState<FlightLogFilterState>(EMPTY_FILTER);
  const [showFilters, setShowFilters] = useState(false);
  const [editingRecord, setEditingRecord] = useState<FlightRecord | null>(null);
  const [recordToDelete, setRecordToDelete] = useState<FlightRecord | null>(null);
  const [showBackToTop, setShowBackToTop] = useState(false);

  const isAH64Default = isAH64Aircraft(appSettings.defaultAircraft);

  useEffect(() => {
    const onScroll = () => {
      setShowBackToTop(window.scrollY > 320);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const enabledCounterNames = useMemo(() => {
    if (counters === undefined) return ['Hoist'];
    return counters.filter((c) => c.isEnabled).map((c) => c.name);
  }, [counters]);

  const customAircraftNames = useMemo(
    () => (customAircraft ?? []).map((c) => c.name),
    [customAircraft]
  );

  // Include saved custom aircraft + any non-built-in aircraft present on historical flight records
  const filterCustomAircraft = useMemo(() => {
    const set = new Set<string>(customAircraftNames);
    for (const f of flights ?? []) {
      if (!isBuiltInAircraft(f.aircraftType)) {
        set.add(f.aircraftType);
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [customAircraftNames, flights]);

  const availableMissionSymbols = useMemo(() => {
    const set = new Set<string>(MISSION_SYMBOLS.map((m) => m.code));
    for (const f of flights ?? []) {
      const sym = f.missionSymbol.trim().toUpperCase();
      if (sym) set.add(sym);
    }
    return Array.from(set).sort();
  }, [flights]);

  const hasActiveFilters = Boolean(
    filter.aircraftType ||
      filter.missionSymbol ||
      filter.dutyPosition ||
      filter.recordType ||
      filter.extensionMode ||
      filter.seatPosition ||
      filter.startDate ||
      filter.endDate
  );

  const filteredFlights = useMemo(() => {
    if (!flights) return [];
    const q = filter.searchQuery.trim().toLowerCase();

    return flights.filter((rec) => {
      if (q) {
        const matchesText =
          rec.tailNumber.toLowerCase().includes(q) ||
          rec.departure.toLowerCase().includes(q) ||
          rec.destination.toLowerCase().includes(q) ||
          rec.remarks.toLowerCase().includes(q) ||
          rec.customSimulatorName.toLowerCase().includes(q);
        if (!matchesText) return false;
      }

      if (filter.aircraftType && rec.aircraftType !== filter.aircraftType) return false;
      if (
        filter.missionSymbol &&
        rec.missionSymbol.trim().toUpperCase() !== filter.missionSymbol.toUpperCase()
      ) {
        return false;
      }
      if (filter.dutyPosition && rec.dutyPosition !== filter.dutyPosition) return false;
      if (filter.recordType && rec.recordType !== filter.recordType) return false;
      if (filter.extensionMode === 'EXTENSION' && !rec.isExtension) return false;
      if (filter.extensionMode === 'STANDARD' && rec.isExtension) return false;
      if (filter.seatPosition && rec.seatPosition !== filter.seatPosition) return false;
      if (filter.startDate && rec.date < filter.startDate) return false;
      if (filter.endDate && rec.date > filter.endDate) return false;

      return true;
    });
  }, [flights, filter]);

  const filteredTotalTenths = useMemo(
    () => filteredFlights.reduce((sum, rec) => sum + rec.totalTenths, 0),
    [filteredFlights]
  );

  const openNewFlight = () => {
    setEditingRecord({
      date: todayIsoDate(),
      recordType: 'AIRCRAFT',
      aircraftType: appSettings.defaultAircraft,
      customSimulatorName: '',
      tailNumber: '',
      dutyPosition: appSettings.defaultDuty,
      missionSymbol: appSettings.defaultMissionSymbol,
      totalTenths: 0,
      dayTenths: 0,
      nightTenths: 0,
      nvgTenths: 0,
      wxTenths: 0,
      hoodTenths: 0,
      nvsTenths: 0,
      seatPosition: isAH64Default ? 'FRONT_SEAT' : 'NONE',
      isExtension: false,
      iterations: {},
      departure: appSettings.homeAirport,
      destination: '',
      remarks: '',
    });
  };

  return (
    <div className="p-4 space-y-3 pb-24">
      <header className="flex items-center justify-between gap-2">
        <h1 className="text-xl font-extrabold tracking-tight">Flight Log</h1>
        <button
          type="button"
          onClick={openNewFlight}
          className="hidden sm:inline-flex btn-primary"
        >
          <Plus className="h-4 w-4" />
          Add Flight
        </button>
      </header>

      {/* Search & Filter Trigger Row */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-[var(--text-secondary)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={filter.searchQuery}
            onChange={(e) => setFilter((f) => ({ ...f, searchQuery: e.target.value }))}
            placeholder="Search tail, airport, remarks..."
            aria-label="Search flights"
            className="input-field pl-10 pr-9"
          />
          {filter.searchQuery && (
            <button
              type="button"
              onClick={() => setFilter((f) => ({ ...f, searchQuery: '' }))}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-[var(--text-secondary)] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => setShowFilters((v) => !v)}
          aria-expanded={showFilters}
          aria-label="Toggle filters"
          className={`btn-secondary px-3 ${
            showFilters || hasActiveFilters
              ? '!border-[var(--accent-primary)] !text-[var(--accent-primary)]'
              : ''
          }`}
        >
          <Filter className="h-4 w-4" />
          <span className="hidden sm:inline">Filters</span>
        </button>
      </div>

      {/* Collapsible Filter Panel */}
      {showFilters && (
        <section
          aria-label="Filter Flights"
          className="card-surface p-3.5 space-y-3 bg-[var(--bg-card-subtle)]"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold">Filter Flights</h2>
            <button
              type="button"
              onClick={() =>
                setFilter((f) => ({ ...EMPTY_FILTER, searchQuery: f.searchQuery }))
              }
              className="text-xs font-bold text-[var(--accent-primary)] hover:underline cursor-pointer"
            >
              Reset Filters
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            <div>
              <label htmlFor="filter-acft" className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                Aircraft / Simulator
              </label>
              <select
                id="filter-acft"
                value={filter.aircraftType}
                onChange={(e) =>
                  setFilter((f) => ({ ...f, aircraftType: e.target.value as AircraftCode | '' }))
                }
                className="input-field"
              >
                <option value="">All Aircraft &amp; Simulators</option>
                {AIRCRAFT_DEFINITIONS.map((a) => (
                  <option key={a.code} value={a.code}>
                    {a.displayName}
                  </option>
                ))}
                {filterCustomAircraft.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="filter-mission" className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                Mission Symbol
              </label>
              <select
                id="filter-mission"
                value={filter.missionSymbol}
                onChange={(e) => setFilter((f) => ({ ...f, missionSymbol: e.target.value }))}
                className="input-field"
              >
                <option value="">All Missions</option>
                {availableMissionSymbols.map((sym) => (
                  <option key={sym} value={sym}>
                    {sym} — {getMissionDisplayName(sym)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="filter-duty" className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                Duty Position
              </label>
              <select
                id="filter-duty"
                value={filter.dutyPosition}
                onChange={(e) =>
                  setFilter((f) => ({ ...f, dutyPosition: e.target.value as DutyPositionCode | '' }))
                }
                className="input-field"
              >
                <option value="">All Duties</option>
                {DUTY_POSITIONS.map((d) => (
                  <option key={d.code} value={d.code}>
                    {d.code} — {d.title}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="filter-type" className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                Record Type
              </label>
              <select
                id="filter-type"
                value={filter.recordType}
                onChange={(e) =>
                  setFilter((f) => ({ ...f, recordType: e.target.value as RecordType | '' }))
                }
                className="input-field"
              >
                <option value="">Aircraft &amp; Simulator</option>
                <option value="AIRCRAFT">Aircraft Only</option>
                <option value="SIMULATOR">Simulator Only</option>
              </select>
            </div>

            <div>
              <label htmlFor="filter-ext" className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                Extension Status
              </label>
              <select
                id="filter-ext"
                value={filter.extensionMode}
                onChange={(e) =>
                  setFilter((f) => ({
                    ...f,
                    extensionMode: e.target.value as '' | 'EXTENSION' | 'STANDARD',
                  }))
                }
                className="input-field"
              >
                <option value="">All Records</option>
                <option value="STANDARD">Standard Only</option>
                <option value="EXTENSION">Extension Only</option>
              </select>
            </div>

            {isAH64Default && (
              <div>
                <label htmlFor="filter-seat" className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                  Seat Position (AH-64)
                </label>
                <select
                  id="filter-seat"
                  value={filter.seatPosition}
                  onChange={(e) =>
                    setFilter((f) => ({ ...f, seatPosition: e.target.value as SeatPosition | '' }))
                  }
                  className="input-field"
                >
                  <option value="">All Seats</option>
                  <option value="FRONT_SEAT">Front Seat</option>
                  <option value="BACK_SEAT">Back Seat</option>
                </select>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <DateInput
              id="filter-start-date"
              label="Start Date"
              value={filter.startDate}
              allowClear
              placeholder="Any"
              onChange={(iso) => setFilter((f) => ({ ...f, startDate: iso }))}
            />
            <DateInput
              id="filter-end-date"
              label="End Date"
              value={filter.endDate}
              allowClear
              placeholder="Any"
              onChange={(iso) => setFilter((f) => ({ ...f, endDate: iso }))}
            />
          </div>
        </section>
      )}

      {/* Record Count & Filtered Total Hours Summary */}
      <div
        data-testid="flight-log-summary"
        className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-[var(--text-secondary)] px-0.5"
      >
        <span>
          {filteredFlights.length} {filteredFlights.length === 1 ? 'Record' : 'Records'} |{' '}
          <span className="text-[var(--text-primary)] tabular-nums">
            {formatTenths(filteredTotalTenths)} Hours
          </span>
        </span>
        {(hasActiveFilters || filter.searchQuery.trim().length > 0) && flights && (
          <span className="text-[11px] font-medium">
            Filtered from {flights.length} total
          </span>
        )}
      </div>

      {/* Flight List */}
      {flights === undefined ? (
        <div className="py-12 text-center text-sm text-[var(--text-secondary)]">
          Loading flight log...
        </div>
      ) : filteredFlights.length === 0 ? (
        <div className="card-surface p-8 text-center space-y-2">
          <p className="text-sm font-semibold text-[var(--text-primary)]">No flight records found.</p>
          <p className="text-xs text-[var(--text-secondary)]">
            {flights.length === 0
              ? 'Tap the + button to log your first flight or import flight history in Settings.'
              : 'Try adjusting or resetting your search and filters.'}
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {filteredFlights.map((rec) => {
            const acftLabel =
              rec.recordType === 'SIMULATOR' && rec.customSimulatorName
                ? `${rec.customSimulatorName} (${rec.aircraftType})`
                : rec.aircraftType;
            const iterEntries = Object.entries(rec.iterations).filter(([, count]) => count > 0);

            return (
              <article
                key={rec.id}
                onClick={() => setEditingRecord(rec)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setEditingRecord(rec);
                  }
                }}
                tabIndex={0}
                role="button"
                aria-label={`Edit ${acftLabel} ${rec.recordType.toLowerCase()} entry on ${formatMilitaryDate(rec.date)}`}
                className="card-surface px-3.5 py-2.5 cursor-pointer hover:border-[var(--accent-primary)] transition-colors space-y-1.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm font-bold text-[var(--text-primary)]">
                        {formatMilitaryDate(rec.date)}
                      </span>
                      <span
                        className="rounded px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide"
                        style={
                          rec.recordType === 'SIMULATOR'
                            ? {
                                backgroundColor: 'var(--sim-badge-bg)',
                                color: 'var(--sim-badge-text)',
                              }
                            : {
                                backgroundColor: 'var(--accent-container)',
                                color: 'var(--accent-on-container)',
                              }
                        }
                      >
                        {rec.recordType}
                      </span>
                      {rec.isExtension && (
                        <span
                          className="rounded px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide"
                          style={{
                            backgroundColor: 'var(--status-yellow-bg)',
                            color: 'var(--status-yellow)',
                          }}
                        >
                          EXTENSION
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-[var(--text-secondary)] mt-0.5 truncate">
                      {acftLabel} · Tail: {rec.tailNumber || 'N/A'} · Duty: {rec.dutyPosition} · Mission:{' '}
                      {rec.missionSymbol}
                    </div>
                  </div>

                  <div className="text-lg font-extrabold tabular-nums text-[var(--accent-primary)] shrink-0">
                    {formatTenths(rec.totalTenths)} hrs
                  </div>
                </div>

                {/* Condition Chips */}
                <div className="flex flex-wrap gap-1">
                  {rec.dayTenths > 0 && <ConditionChip text={`D: ${formatTenths(rec.dayTenths)}`} />}
                  {rec.nightTenths > 0 && <ConditionChip text={`N: ${formatTenths(rec.nightTenths)}`} />}
                  {rec.nvgTenths > 0 && <ConditionChip text={`NG: ${formatTenths(rec.nvgTenths)}`} />}
                  {rec.wxTenths > 0 && <ConditionChip text={`W: ${formatTenths(rec.wxTenths)}`} />}
                  {rec.hoodTenths > 0 && <ConditionChip text={`H: ${formatTenths(rec.hoodTenths)}`} />}
                  {isAH64Default && rec.nvsTenths > 0 && (
                    <ConditionChip text={`NS: ${formatTenths(rec.nvsTenths)}`} />
                  )}
                </div>

                {/* Conditional Seat Position (displayed only when AH-64 default profile) */}
                {isAH64Default && rec.seatPosition !== 'NONE' && (
                  <div className="text-[11px] font-semibold text-[var(--accent-primary)]">
                    Seat: {SEAT_POSITION_LABELS[rec.seatPosition]}
                  </div>
                )}

                {iterEntries.length > 0 && (
                  <div className="text-[11px] text-[var(--text-secondary)]">
                    Iterations: {iterEntries.map(([k, v]) => `${k}: ${v}`).join(', ')}
                  </div>
                )}

                {(rec.departure || rec.destination) && (
                  <div className="text-xs text-[var(--text-primary)]">
                    Route: {rec.departure || '—'} → {rec.destination || '—'}
                  </div>
                )}

                {rec.remarks && (
                  <div className="text-xs text-[var(--text-secondary)] line-clamp-2">
                    Remarks: {rec.remarks}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Floating Action Buttons (Back to Top + Add Flight) */}
      <div className="fixed right-4 bottom-20 md:bottom-6 z-20 flex flex-col items-end gap-2.5">
        {showBackToTop && (
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            aria-label="Back to top"
            className="h-10 w-10 rounded-full shadow-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)] flex items-center justify-center cursor-pointer"
          >
            <ArrowUp className="h-5 w-5" />
          </button>
        )}
        <button
          type="button"
          onClick={openNewFlight}
          aria-label="Add Flight"
          className="h-14 w-14 rounded-2xl shadow-xl bg-[var(--accent-primary)] text-[var(--accent-on-primary)] flex items-center justify-center cursor-pointer hover:opacity-95"
        >
          <Plus className="h-6 w-6" />
        </button>
      </div>

      {/* Add / Edit Flight Modal */}
      {editingRecord && (
        <FlightEntryModal
          initialRecord={editingRecord}
          defaultAircraft={appSettings.defaultAircraft}
          customAircraftNames={customAircraftNames}
          iterationCounterNames={enabledCounterNames}
          onSave={async (rec) => {
            await saveFlight(rec);
            setEditingRecord(null);
          }}
          onRequestDelete={(rec) => {
            setEditingRecord(null);
            setRecordToDelete(rec);
          }}
          onClose={() => setEditingRecord(null)}
        />
      )}

      {/* Permanent Delete Confirmation */}
      <ConfirmationDialog
        isOpen={recordToDelete !== null}
        title="Delete Flight Record"
        message={
          recordToDelete
            ? `Permanently delete ${recordToDelete.aircraftType} record from ${formatMilitaryDate(recordToDelete.date)} (${formatTenths(recordToDelete.totalTenths)} hrs)? This action cannot be undone.`
            : ''
        }
        confirmText="Delete"
        isDestructive
        onConfirm={async () => {
          if (recordToDelete?.id !== undefined) {
            await deleteFlight(recordToDelete.id);
          }
          setRecordToDelete(null);
        }}
        onCancel={() => setRecordToDelete(null)}
      />
    </div>
  );
}
