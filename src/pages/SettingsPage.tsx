import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Download,
  Edit3,
  HardDrive,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import { THEME_DEFINITIONS } from '../config/themes';
import {
  requestPersistentStorage,
  resetDatabase,
  type StoragePersistenceStatus,
} from '../db/seed';
import { MONTH_NAMES } from '../domain/models/academics';
import {
  CUSTOM_AIRCRAFT_OPTION,
  FLYABLE_AIRCRAFT,
  getAirframeRequirementDefaults,
  isAH64Aircraft,
  isBuiltInAircraft,
  type AircraftCode,
  type CustomAircraftDefinition,
} from '../domain/models/aircraft';
import {
  DUTY_POSITIONS,
  formatHours,
  MISSION_SYMBOLS,
  type DutyPositionCode,
  type IterationCounterDefinition,
  type MissionSymbolCode,
  type RequirementTrackingPeriod,
  type SeatPosition,
  type ThemeMode,
} from '../domain/models/aviation';
import type { CurrencyDefinition } from '../domain/models/currency';
import { todayIsoDate } from '../domain/services/dateUtils';
import {
  useAppSettings,
  useCurrencies,
  useCustomAircraft,
  useIterationCounters,
  useRequirementSettings,
} from '../hooks/useTrackerData';
import {
  downloadTextFile,
  exportFlightsToCsvString,
} from '../importexport/csvExportService';
import type { ExcelHeaderMatch } from '../importexport/excelFlightExtractor';
import {
  applyAH64SeatsAndValidate,
  processAndGroupRows,
} from '../importexport/flightImportGrouper';
import type {
  ImportProgress,
  ImportVerificationSummary,
} from '../importexport/flightImportModels';
import {
  commitBackupRestore,
  createJsonBackup,
  getBackupFilename,
  parseAndValidateBackupJson,
  type ParsedBackupPreview,
} from '../importexport/jsonBackupService';
import type { OAATSImportPreview } from '../importexport/oaatsImporter';
import {
  addCustomAircraft,
  deleteCustomAircraft,
} from '../repositories/aircraftRepository';
import {
  addIterationCounter,
  deleteCurrency,
  deleteIterationCounter,
  renameIterationCounter,
  saveCurrency,
  toggleCurrencyEnabled,
  toggleIterationCounterEnabled,
} from '../repositories/currencyRepository';
import { getAllFlights, insertFlightsAndVerify } from '../repositories/flightRepository';
import { replaceAllOAATSDefinitions } from '../repositories/oaatsRepository';
import {
  changeDefaultAircraft,
  updateAppSettings,
  updateRequirementSettings,
} from '../repositories/settingsRepository';
import { ConfirmationDialog } from '../components/common/ConfirmationDialog';
import { Modal } from '../components/common/Modal';
import { CurrencyModal } from '../components/settings/CurrencyModal';
import {
  BackupRestoreConfirmModal,
  FlightImportVerificationModal,
  SheetSelectionModal,
} from '../components/settings/ImportAndBackupModals';
import { ShareAppSection } from '../components/settings/ShareAppSection';

export function SettingsPage() {
  const appSettings = useAppSettings();
  const reqSettings = useRequirementSettings();
  const currencies = useCurrencies() ?? [];
  const counters = useIterationCounters() ?? [];
  const customAircraft = useCustomAircraft() ?? [];
  const customAircraftNames = customAircraft.map((c) => c.name);

  const isAH64 = isAH64Aircraft(appSettings.defaultAircraft);

  // Requirement form drafts
  const [totalHrs, setTotalHrs] = useState(String(reqSettings.semiannualTotalHours));
  const [nvgHrs, setNvgHrs] = useState(String(reqSettings.semiannualNvgHours));
  const [hWxHrs, setHWxHrs] = useState(String(reqSettings.semiannualHWxHours));
  const [wxHrs, setWxHrs] = useState(String(reqSettings.semiannualWxHours));
  const [hoodHrs, setHoodHrs] = useState(String(reqSettings.semiannualHoodHours));
  const [nightHrs, setNightHrs] = useState(String(reqSettings.semiannualNightHours));
  const [nightPeriod, setNightPeriod] = useState<RequirementTrackingPeriod>(
    reqSettings.nightTrackingPeriod
  );
  const [simHrs, setSimHrs] = useState(
    (isAH64 ? reqSettings.semiannualSimHours : reqSettings.annualSimHours)?.toString() ?? ''
  );
  const [frontFlightHrs, setFrontFlightHrs] = useState(String(reqSettings.ah64FrontSeatHours));
  const [backFlightHrs, setBackFlightHrs] = useState(String(reqSettings.ah64BackSeatHours));
  const [frontSimHrs, setFrontSimHrs] = useState(String(reqSettings.ah64FrontSeatSimHours));
  const [backSimHrs, setBackSimHrs] = useState(String(reqSettings.ah64BackSeatSimHours));
  const [warnDays, setWarnDays] = useState(String(reqSettings.warningThresholdDays));

  useEffect(() => {
    setTotalHrs(String(reqSettings.semiannualTotalHours));
    setNvgHrs(String(reqSettings.semiannualNvgHours));
    setHWxHrs(String(reqSettings.semiannualHWxHours));
    setWxHrs(String(reqSettings.semiannualWxHours));
    setHoodHrs(String(reqSettings.semiannualHoodHours));
    setNightHrs(String(reqSettings.semiannualNightHours));
    setNightPeriod(reqSettings.nightTrackingPeriod);
    setSimHrs(
      (isAH64 ? reqSettings.semiannualSimHours : reqSettings.annualSimHours)?.toString() ?? ''
    );
    setFrontFlightHrs(String(reqSettings.ah64FrontSeatHours));
    setBackFlightHrs(String(reqSettings.ah64BackSeatHours));
    setFrontSimHrs(String(reqSettings.ah64FrontSeatSimHours));
    setBackSimHrs(String(reqSettings.ah64BackSeatSimHours));
    setWarnDays(String(reqSettings.warningThresholdDays));
  }, [
    reqSettings.semiannualTotalHours,
    reqSettings.semiannualNvgHours,
    reqSettings.semiannualHWxHours,
    reqSettings.semiannualWxHours,
    reqSettings.semiannualHoodHours,
    reqSettings.semiannualNightHours,
    reqSettings.nightTrackingPeriod,
    reqSettings.annualSimHours,
    reqSettings.semiannualSimHours,
    reqSettings.ah64FrontSeatHours,
    reqSettings.ah64BackSeatHours,
    reqSettings.ah64FrontSeatSimHours,
    reqSettings.ah64BackSeatSimHours,
    reqSettings.warningThresholdDays,
    isAH64,
  ]);

  // Storage persistence indicator
  const [storageStatus, setStorageStatus] = useState<StoragePersistenceStatus | null>(null);
  useEffect(() => {
    void requestPersistentStorage().then(setStorageStatus);
  }, []);

  // Aircraft change confirmation & custom aircraft management
  const [pendingAircraft, setPendingAircraft] = useState<AircraftCode | null>(null);
  const [showAddCustomAircraftModal, setShowAddCustomAircraftModal] = useState(false);
  const [selectCustomAsDefault, setSelectCustomAsDefault] = useState(false);
  const [newCustomAircraftName, setNewCustomAircraftName] = useState('');
  const [customAircraftModalError, setCustomAircraftModalError] = useState<string | null>(null);
  const [customAircraftToDelete, setCustomAircraftToDelete] =
    useState<CustomAircraftDefinition | null>(null);

  // Currency & iteration counter modals
  const [currencyModalState, setCurrencyModalState] = useState<
    { open: false } | { open: true; editing: CurrencyDefinition | null }
  >({ open: false });
  const [currencyToDelete, setCurrencyToDelete] = useState<CurrencyDefinition | null>(null);
  const [showAddCounter, setShowAddCounter] = useState(false);
  const [newCounterName, setNewCounterName] = useState('');
  const [counterToEdit, setCounterToEdit] = useState<IterationCounterDefinition | null>(null);
  const [editCounterName, setEditCounterName] = useState('');
  const [counterToDelete, setCounterToDelete] = useState<IterationCounterDefinition | null>(null);

  // Import / Export / Backup state
  const [statusBanner, setStatusBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const [importProgress, setImportProgress] = useState<ImportProgress | null>(null);
  const [pendingExcelBuf, setPendingExcelBuf] = useState<ArrayBuffer | null>(null);
  const [excelSheetsToChoose, setExcelSheetsToChoose] = useState<ExcelHeaderMatch[] | null>(null);
  const [importSummary, setImportSummary] = useState<ImportVerificationSummary | null>(null);
  const [oaatsPreview, setOaatsPreview] = useState<OAATSImportPreview | null>(null);
  const [backupPreview, setBackupPreview] = useState<ParsedBackupPreview | null>(null);
  const [showResetAppConfirm, setShowResetAppConfirm] = useState(false);

  const flightImportRef = useRef<HTMLInputElement | null>(null);
  const oaatsImportRef = useRef<HTMLInputElement | null>(null);
  const backupRestoreRef = useRef<HTMLInputElement | null>(null);

  const parseNumOr = (raw: string, fallback: number): number => {
    const n = Number(raw);
    return Number.isFinite(n) && n >= 0 ? Math.round(n * 10) / 10 : fallback;
  };

  const handleApplyRequirements = async () => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    const simTrimmed = simHrs.trim();
    const parsedSim =
      simTrimmed === '' ? null : Number.isFinite(Number(simTrimmed)) && Number(simTrimmed) >= 0
        ? Math.round(Number(simTrimmed) * 10) / 10
        : isAH64
          ? reqSettings.semiannualSimHours
          : reqSettings.annualSimHours;

    const parsedWarn = warnDays.trim() === '' ? 15 : Number(warnDays);
    const nextWarnDays = Number.isFinite(parsedWarn) && parsedWarn >= 0 ? Math.trunc(parsedWarn) : 15;

    await updateRequirementSettings({
      ...reqSettings,
      semiannualTotalHours: parseNumOr(totalHrs, reqSettings.semiannualTotalHours),
      semiannualNightHours: parseNumOr(nightHrs, reqSettings.semiannualNightHours),
      nightTrackingPeriod: nightPeriod,
      semiannualNvgHours: parseNumOr(nvgHrs, reqSettings.semiannualNvgHours),
      semiannualHWxHours: parseNumOr(hWxHrs, reqSettings.semiannualHWxHours),
      semiannualWxHours: parseNumOr(wxHrs, reqSettings.semiannualWxHours),
      semiannualHoodHours: parseNumOr(hoodHrs, reqSettings.semiannualHoodHours),
      annualSimHours: !isAH64 ? parsedSim : reqSettings.annualSimHours,
      semiannualSimHours: isAH64 ? parsedSim : reqSettings.semiannualSimHours,
      ah64FrontSeatHours: parseNumOr(frontFlightHrs, reqSettings.ah64FrontSeatHours),
      ah64BackSeatHours: parseNumOr(backFlightHrs, reqSettings.ah64BackSeatHours),
      ah64FrontSeatSimHours: parseNumOr(frontSimHrs, reqSettings.ah64FrontSeatSimHours),
      ah64BackSeatSimHours: parseNumOr(backSimHrs, reqSettings.ah64BackSeatSimHours),
      warningThresholdDays: nextWarnDays,
    });
    setStatusBanner({ type: 'success', text: 'Requirement settings updated.' });
  };

  const finalizeExcelSheet = async (buffer: ArrayBuffer, sheetName?: string) => {
    setImportProgress({ stage: 'grouping', message: 'Grouping and validating rows...' });
    try {
      const { extractFlightsFromExcel } = await import('../importexport/excelFlightExtractor');
      const { rows, sheetName: usedSheet } = extractFlightsFromExcel(buffer, sheetName);
      if (rows.length === 0) {
        setStatusBanner({
          type: 'error',
          text: 'No compatible flight rows found in the selected Excel worksheet.',
        });
        return;
      }
      const summary = processAndGroupRows(
        rows,
        appSettings.defaultMissionSymbol,
        customAircraftNames
      );
      summary.sourceSheetName = usedSheet;
      setImportSummary(summary);
    } finally {
      setImportProgress(null);
      setPendingExcelBuf(null);
      setExcelSheetsToChoose(null);
    }
  };

  const handleFlightImportFile = async (file: File) => {
    setStatusBanner(null);
    setImportProgress({ stage: 'reading', message: `Reading ${file.name}...` });
    try {
      const buf = await file.arrayBuffer();
      const lower = file.name.toLowerCase();

      if (lower.endsWith('.xlsx') || lower.endsWith('.xlsm') || lower.endsWith('.xls')) {
        const { inspectExcelWorkbook } = await import('../importexport/excelFlightExtractor');
        const inspection = inspectExcelWorkbook(buf);
        if (inspection.matchingSheets.length === 0) {
          setStatusBanner({
            type: 'error',
            text: 'No worksheet with flight-log headers (ACFT & DATE) was found in this Excel workbook.',
          });
          setImportProgress(null);
          return;
        }
        if (inspection.matchingSheets.length > 1) {
          setPendingExcelBuf(buf);
          setExcelSheetsToChoose(inspection.matchingSheets);
          setImportProgress(null);
          return;
        }
        await finalizeExcelSheet(buf, inspection.matchingSheets[0].sheetName);
        return;
      }

      // PDF extraction (digital + offline Tesseract OCR fallback)
      const { extractFlightsFromPdf } = await import('../importexport/pdfFlightExtractor');
      const pdfResult = await extractFlightsFromPdf(
        buf,
        setImportProgress,
        customAircraftNames
      );
      if (pdfResult.rows.length === 0) {
        const failedMsg =
          pdfResult.ocrFailedPages.length > 0
            ? ` OCR failed on page(s): ${pdfResult.ocrFailedPages.join(', ')}.`
            : '';
        setStatusBanner({
          type: 'error',
          text: `No compatible flight records could be extracted from ${file.name} (${pdfResult.totalPages} page(s)).${failedMsg}`,
        });
        setImportProgress(null);
        return;
      }

      const summary = processAndGroupRows(
        pdfResult.rows,
        appSettings.defaultMissionSymbol,
        customAircraftNames
      );
      summary.usedOcr = pdfResult.usedOcr;
      summary.ocrFailedPages = pdfResult.ocrFailedPages;
      setImportSummary(summary);
    } catch (err) {
      setStatusBanner({
        type: 'error',
        text: `Failed to parse import file: ${err instanceof Error ? err.message : 'Unknown error'}`,
      });
    } finally {
      setImportProgress(null);
    }
  };

  const handleCommitFlightImport = async (seatMap: Map<number, SeatPosition>) => {
    if (!importSummary) return;
    const validated = applyAH64SeatsAndValidate(importSummary.groupedRecords, seatMap);
    if (!validated.ok) {
      setStatusBanner({
        type: 'error',
        text: `Import blocked by validation: ${validated.errors[0]}`,
      });
      return;
    }

    try {
      const verified = await insertFlightsAndVerify(validated.records);
      setImportSummary(null);
      setStatusBanner({
        type: 'success',
        text: `Verified import: ${verified.committedCount} record(s) committed to local storage totaling ${formatHours(verified.committedTotalHours)} hrs (Aircraft: ${formatHours(verified.committedAircraftHours)} hrs, Sim: ${formatHours(verified.committedSimulatorHours)} hrs).`,
      });
    } catch (err) {
      setStatusBanner({
        type: 'error',
        text: `Database commit failed (transaction rolled back, 0 records added): ${err instanceof Error ? err.message : 'Unknown error'}`,
      });
    }
  };

  const handleOaatsImportFile = async (file: File) => {
    setStatusBanner(null);
    try {
      const buf = await file.arrayBuffer();
      const lower = file.name.toLowerCase();
      const { parseOaatsExcel, parseOaatsPdf } = await import('../importexport/oaatsImporter');
      const preview =
        lower.endsWith('.xlsx') || lower.endsWith('.xlsm') || lower.endsWith('.xls')
          ? parseOaatsExcel(buf)
          : await parseOaatsPdf(buf);

      if (preview.items.length === 0) {
        setStatusBanner({
          type: 'error',
          text: 'No OAATS monthly classes could be extracted from the file.',
        });
        return;
      }
      setOaatsPreview(preview);
    } catch (err) {
      setStatusBanner({
        type: 'error',
        text: `OAATS import failed: ${err instanceof Error ? err.message : 'Unknown error'}`,
      });
    }
  };

  const handleExportCsv = async () => {
    const flights = await getAllFlights();
    const csv = exportFlightsToCsvString(flights);
    downloadTextFile(csv, `FlightLog_Export_${todayIsoDate()}.csv`, 'text/csv;charset=utf-8');
    setStatusBanner({
      type: 'success',
      text: `Exported ${flights.length} flight record(s) to CSV.`,
    });
  };

  const handleExportJsonBackup = async () => {
    const backup = await createJsonBackup();
    downloadTextFile(
      JSON.stringify(backup, null, 2),
      getBackupFilename(),
      'application/json;charset=utf-8'
    );
    setStatusBanner({
      type: 'success',
      text: `JSON backup created (${backup.flights.length} flights, schema v${backup.schemaVersion}).`,
    });
  };

  const handleSelectRestoreFile = async (file: File) => {
    setStatusBanner(null);
    const text = await file.text();
    const parsed = parseAndValidateBackupJson(text);
    if (!parsed.ok) {
      setStatusBanner({ type: 'error', text: parsed.message });
      return;
    }
    setBackupPreview(parsed.preview);
  };

  const handleConfirmRestore = async () => {
    if (!backupPreview) return;
    const result = await commitBackupRestore(backupPreview);
    setBackupPreview(null);
    if (result.ok) {
      setStatusBanner({
        type: 'success',
        text: `Restored ${result.sourcePlatform} backup: verified ${result.verifiedFlightCount} flight record(s) (${formatHours(result.verifiedTotalHours)} hrs).`,
      });
    } else {
      setStatusBanner({ type: 'error', text: result.message });
    }
  };

  return (
    <div className="p-4 space-y-4">
      <h1 className="text-xl font-extrabold tracking-tight">Settings</h1>

      {/* Notification Banner */}
      {statusBanner && (
        <div
          role="status"
          className="rounded-xl p-3.5 text-xs font-semibold flex items-start justify-between gap-2"
          style={
            statusBanner.type === 'success'
              ? { backgroundColor: 'var(--status-green-bg)', color: 'var(--status-green)' }
              : { backgroundColor: 'var(--status-red-bg)', color: 'var(--status-red)' }
          }
        >
          <div className="flex items-start gap-2">
            {statusBanner.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            )}
            <span>{statusBanner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusBanner(null)}
            className="underline shrink-0 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Section 1: General Aviator Profile */}
      <section aria-label="General Aviator Profile" className="card-surface p-4 space-y-3">
        <h2 className="text-base font-bold">General Aviator Profile</h2>

        <div>
          <label htmlFor="set-birth-month" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
            Birth Month (Cycles Start Month + 1)
          </label>
          <select
            id="set-birth-month"
            value={appSettings.birthMonth}
            onChange={(e) => void updateAppSettings({ birthMonth: Number(e.target.value) })}
            className="input-field"
          >
            {MONTH_NAMES.slice(1).map((name, idx) => (
              <option key={name} value={idx + 1}>
                {name}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label htmlFor="set-acft" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Default Aircraft
            </label>
            <select
              id="set-acft"
              value={appSettings.defaultAircraft}
              onChange={(e) => {
                const chosen = e.target.value as AircraftCode;
                if (chosen === CUSTOM_AIRCRAFT_OPTION) {
                  setNewCustomAircraftName('');
                  setCustomAircraftModalError(null);
                  setSelectCustomAsDefault(true);
                  setShowAddCustomAircraftModal(true);
                  return;
                }
                if (chosen !== appSettings.defaultAircraft) {
                  setPendingAircraft(chosen);
                }
              }}
              className="input-field"
            >
              {FLYABLE_AIRCRAFT.map((a) => (
                <option key={a.code} value={a.code}>
                  {a.displayName}
                </option>
              ))}
              {Array.from(
                new Set([
                  ...customAircraftNames,
                  ...(!isBuiltInAircraft(appSettings.defaultAircraft)
                    ? [appSettings.defaultAircraft]
                    : []),
                ])
              )
                .sort((a, b) => a.localeCompare(b))
                .map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              <option value={CUSTOM_AIRCRAFT_OPTION}>Custom Aircraft...</option>
            </select>
          </div>

          <div>
            <label htmlFor="set-duty" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Duty Position
            </label>
            <select
              id="set-duty"
              value={appSettings.defaultDuty}
              onChange={(e) =>
                void updateAppSettings({ defaultDuty: e.target.value as DutyPositionCode })
              }
              className="input-field"
            >
              {DUTY_POSITIONS.map((d) => (
                <option key={d.code} value={d.code}>
                  {d.code}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label htmlFor="set-airport" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Home Airport
            </label>
            <input
              id="set-airport"
              type="text"
              value={appSettings.homeAirport}
              onChange={(e) => void updateAppSettings({ homeAirport: e.target.value })}
              placeholder="e.g., KFBG"
              className="input-field"
            />
          </div>

          <div>
            <label htmlFor="set-mission" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Default Mission
            </label>
            <select
              id="set-mission"
              value={appSettings.defaultMissionSymbol}
              onChange={(e) =>
                void updateAppSettings({
                  defaultMissionSymbol: e.target.value as MissionSymbolCode,
                })
              }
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

        <div className="space-y-2.5">
          <div>
            <label htmlFor="set-theme" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Theme
            </label>
            <select
              id="set-theme"
              value={appSettings.themeMode}
              onChange={(e) =>
                void updateAppSettings({ themeMode: e.target.value as ThemeMode })
              }
              className="input-field"
            >
              {THEME_DEFINITIONS.map((theme) => (
                <option key={theme.id} value={theme.id}>
                  {theme.name}
                </option>
              ))}
            </select>
          </div>

          {/* Visual Theme Swatches */}
          <div
            role="radiogroup"
            aria-label="Theme visual previews"
            className="grid grid-cols-1 sm:grid-cols-2 gap-2"
          >
            {THEME_DEFINITIONS.map((theme) => {
              const selected = appSettings.themeMode === theme.id;
              return (
                <button
                  key={theme.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => void updateAppSettings({ themeMode: theme.id })}
                  className={`flex items-center justify-between gap-2.5 rounded-xl border px-3 py-2 text-left transition-colors cursor-pointer ${
                    selected
                      ? 'border-[var(--accent-primary)] bg-[var(--accent-container)] text-[var(--accent-on-container)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-card-subtle)] text-[var(--text-primary)] hover:border-[var(--accent-primary)]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      aria-hidden="true"
                      className="inline-flex h-6 w-12 shrink-0 overflow-hidden rounded-md border border-black/20"
                    >
                      {theme.swatches.map((hex, idx) => (
                        <span
                          key={idx}
                          className="h-full flex-1"
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-bold leading-tight truncate">
                        {theme.name}
                      </div>
                      <div
                        className={`text-[10px] leading-tight truncate mt-0.5 ${
                          selected ? 'opacity-85' : 'text-[var(--text-secondary)]'
                        }`}
                      >
                        {theme.shortDescription}
                      </div>
                    </div>
                  </div>
                  {selected && <Check className="h-4 w-4 shrink-0" aria-hidden="true" />}
                </button>
              );
            })}
          </div>

          {appSettings.themeMode === 'NVG' && (
            <div className="flex items-center justify-between gap-3 rounded-xl bg-[var(--bg-card-subtle)] border border-[var(--border-subtle)] px-3 py-2.5">
              <div className="min-w-0">
                <div className="text-xs font-bold text-[var(--text-primary)]">
                  NVG Scintillation Effect
                </div>
                <div className="text-[11px] text-[var(--text-secondary)]">
                  Subtle phosphor grain overlay (animation automatically pauses with Reduce Motion).
                </div>
              </div>
              <input
                type="checkbox"
                role="switch"
                aria-label="Enable NVG Scintillation Effect"
                checked={appSettings.nvgScintillationEnabled ?? true}
                onChange={(e) =>
                  void updateAppSettings({ nvgScintillationEnabled: e.target.checked })
                }
                className="h-4 w-4 accent-[var(--accent-primary)] shrink-0 cursor-pointer"
              />
            </div>
          )}
        </div>

        {/* Custom Aircraft Management (shown on card only after custom aircraft have been added) */}
        {customAircraft.length > 0 && (
          <div className="pt-2 border-t border-[var(--border-subtle)] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold">Custom Aircraft</h3>
              <button
                type="button"
                onClick={() => {
                  setNewCustomAircraftName('');
                  setCustomAircraftModalError(null);
                  setSelectCustomAsDefault(false);
                  setShowAddCustomAircraftModal(true);
                }}
                className="btn-secondary text-xs px-3 py-1.5"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Aircraft
              </button>
            </div>
            <div className="space-y-1.5">
              {customAircraft.map((acft) => {
                const isActiveDefault = acft.name === appSettings.defaultAircraft;
                return (
                  <div
                    key={acft.id ?? acft.name}
                    className="flex items-center justify-between rounded-xl bg-[var(--bg-card-subtle)] px-3 py-2"
                  >
                    <div className="min-w-0">
                      <span className="text-sm font-medium">{acft.name}</span>
                      {isActiveDefault && (
                        <span className="ml-2 text-[11px] font-semibold text-[var(--accent-primary)]">
                          (Default)
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={isActiveDefault}
                      aria-label={`Remove ${acft.name}`}
                      title={
                        isActiveDefault
                          ? 'Change Default Aircraft before removing this custom aircraft'
                          : `Remove ${acft.name}`
                      }
                      onClick={() => setCustomAircraftToDelete(acft)}
                      className="p-1.5 rounded-lg text-[var(--status-red)] hover:bg-[var(--status-red-bg)] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* Section 2: Configurable Requirements */}
      <section aria-label="Configurable Requirements" className="card-surface p-4 space-y-3">
        <h2 className="text-base font-bold">Configurable Requirements</h2>

        <div className="grid grid-cols-3 gap-2">
          <div>
            <label htmlFor="req-total" className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
              Semiannual Total
            </label>
            <input
              id="req-total"
              type="number"
              inputMode="decimal"
              step="0.5"
              min="0"
              value={totalHrs}
              onChange={(e) => setTotalHrs(e.target.value)}
              className="input-field"
            />
          </div>

          <div>
            <label htmlFor="req-nvg" className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
              NVG Min
            </label>
            <input
              id="req-nvg"
              type="number"
              inputMode="decimal"
              step="0.5"
              min="0"
              value={nvgHrs}
              onChange={(e) => setNvgHrs(e.target.value)}
              className="input-field"
            />
          </div>

          <div>
            <label htmlFor="req-hwx" className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
              H/Wx Min
            </label>
            <input
              id="req-hwx"
              type="number"
              inputMode="decimal"
              step="0.5"
              min="0"
              value={hWxHrs}
              onChange={(e) => setHWxHrs(e.target.value)}
              className="input-field"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label htmlFor="req-night" className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
              {nightPeriod === 'ANNUAL' ? 'Annual Night Min' : 'Semiannual Night Min'}
            </label>
            <input
              id="req-night"
              type="number"
              inputMode="decimal"
              step="0.5"
              min="0"
              value={nightHrs}
              onChange={(e) => setNightHrs(e.target.value)}
              className="input-field"
            />
          </div>

          <div>
            <label htmlFor="req-sim" className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
              {isAH64 ? 'AH-64 Semiannual Sim Min' : 'Annual Sim Min (blank = none)'}
            </label>
            <input
              id="req-sim"
              type="number"
              inputMode="decimal"
              step="0.5"
              min="0"
              value={simHrs}
              onChange={(e) => setSimHrs(e.target.value)}
              placeholder="Unconfigured"
              className="input-field"
            />
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div>
            <label htmlFor="req-wx" className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
              Separate Wx Min
            </label>
            <input
              id="req-wx"
              type="number"
              inputMode="decimal"
              step="0.5"
              min="0"
              value={wxHrs}
              onChange={(e) => setWxHrs(e.target.value)}
              className="input-field"
            />
          </div>
          <div>
            <label htmlFor="req-hood" className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
              Separate Hood Min
            </label>
            <input
              id="req-hood"
              type="number"
              inputMode="decimal"
              step="0.5"
              min="0"
              value={hoodHrs}
              onChange={(e) => setHoodHrs(e.target.value)}
              className="input-field"
            />
          </div>
          <div>
            <label htmlFor="req-warn" className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
              Warning (Days)
            </label>
            <input
              id="req-warn"
              type="number"
              inputMode="numeric"
              min="0"
              value={warnDays}
              onChange={(e) => setWarnDays(e.target.value)}
              className="input-field"
            />
          </div>
        </div>

        {isAH64 && (
          <div className="space-y-2 pt-1 border-t border-[var(--border-subtle)]">
            <div className="text-xs font-bold text-[var(--accent-primary)]">
              AH-64 Seat Minimums
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label htmlFor="req-front-flt" className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                  Front Seat Flight Min
                </label>
                <input
                  id="req-front-flt"
                  type="number"
                  inputMode="decimal"
                  step="0.5"
                  min="0"
                  value={frontFlightHrs}
                  onChange={(e) => setFrontFlightHrs(e.target.value)}
                  className="input-field"
                />
              </div>
              <div>
                <label htmlFor="req-back-flt" className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                  Back Seat Flight Min
                </label>
                <input
                  id="req-back-flt"
                  type="number"
                  inputMode="decimal"
                  step="0.5"
                  min="0"
                  value={backFlightHrs}
                  onChange={(e) => setBackFlightHrs(e.target.value)}
                  className="input-field"
                />
              </div>
              <div>
                <label htmlFor="req-front-sim" className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                  Front Seat Sim Min
                </label>
                <input
                  id="req-front-sim"
                  type="number"
                  inputMode="decimal"
                  step="0.5"
                  min="0"
                  value={frontSimHrs}
                  onChange={(e) => setFrontSimHrs(e.target.value)}
                  className="input-field"
                />
              </div>
              <div>
                <label htmlFor="req-back-sim" className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                  Back Seat Sim Min
                </label>
                <input
                  id="req-back-sim"
                  type="number"
                  inputMode="decimal"
                  step="0.5"
                  min="0"
                  value={backSimHrs}
                  onChange={(e) => setBackSimHrs(e.target.value)}
                  className="input-field"
                />
              </div>
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2.5 items-end pt-1">
          <div>
            <label htmlFor="req-night-period" className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
              Night Tracking Period
            </label>
            <select
              id="req-night-period"
              value={nightPeriod}
              onChange={(e) => setNightPeriod(e.target.value as RequirementTrackingPeriod)}
              className="input-field"
            >
              <option value="ANNUAL">Annual</option>
              <option value="SEMI_ANNUAL">Semiannual</option>
            </select>
          </div>

          <button
            type="button"
            onClick={handleApplyRequirements}
            className="btn-primary w-full"
          >
            Apply Changes
          </button>
        </div>
      </section>

      {/* Section 3: Currencies & Iteration Counters */}
      <section aria-label="Currencies and Iteration Counters" className="card-surface p-4 space-y-4">
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold">Currency Cards</h2>
            <button
              type="button"
              onClick={() => setCurrencyModalState({ open: true, editing: null })}
              className="btn-primary text-xs px-3 py-1.5"
            >
              <Plus className="h-4 w-4" />
              Add Currency
            </button>
          </div>

          <div className="divide-y divide-[var(--border-subtle)]">
            {currencies.map((curr) => {
              const ruleDesc =
                curr.ruleType === 'OVERALL_FLIGHT_DATE_BASED'
                  ? `${curr.lookbackDays}d lookback (Flight date-based)`
                  : curr.ruleType === 'HOUR_BASED'
                    ? `${curr.lookbackDays}d · ${formatHours(curr.minimumHours)}h min (${curr.targetCondition ?? 'Any'})`
                    : `${curr.lookbackDays}d · ${curr.minimumIterations} iter (${curr.targetIterationName ?? curr.name})`;

              const filterTags = [curr.targetAircraft, curr.targetDuty].filter(Boolean).join(' · ');

              return (
                <div key={curr.id ?? curr.name} className="py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[var(--text-primary)]">{curr.name}</div>
                    <div className="text-[11px] text-[var(--text-secondary)]">
                      {ruleDesc}
                      {filterTags ? ` · ${filterTags}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      aria-label={`Edit ${curr.name}`}
                      onClick={() => setCurrencyModalState({ open: true, editing: curr })}
                      className="p-1.5 rounded-lg text-[var(--accent-primary)] hover:bg-[var(--bg-card-subtle)] cursor-pointer"
                    >
                      <Edit3 className="h-4 w-4" />
                    </button>
                    <input
                      type="checkbox"
                      role="switch"
                      aria-label={`Enable ${curr.name}`}
                      checked={curr.isEnabled}
                      onChange={() => void toggleCurrencyEnabled(curr)}
                      className="h-4 w-4 accent-[var(--accent-primary)] cursor-pointer"
                    />
                    {!curr.isSystemDefault && curr.id !== undefined && (
                      <button
                        type="button"
                        aria-label={`Delete ${curr.name}`}
                        onClick={() => setCurrencyToDelete(curr)}
                        className="p-1.5 rounded-lg text-[var(--status-red)] hover:bg-[var(--status-red-bg)] cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Iteration Counters */}
        <div className="pt-2 border-t border-[var(--border-subtle)] space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold">Iteration Counters</h3>
            <button
              type="button"
              onClick={() => {
                setNewCounterName('');
                setShowAddCounter(true);
              }}
              className="btn-secondary text-xs px-3 py-1.5"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Counter
            </button>
          </div>

          {counters.length === 0 ? (
            <p className="text-xs text-[var(--text-secondary)]">No iteration counters defined.</p>
          ) : (
            <div className="space-y-1.5">
              {counters.map((counter) => (
                <div
                  key={counter.id ?? counter.name}
                  className="flex items-center justify-between rounded-xl bg-[var(--bg-card-subtle)] px-3 py-2"
                >
                  <span className="text-sm font-medium">{counter.name}</span>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      role="switch"
                      aria-label={`Enable ${counter.name} counter`}
                      checked={counter.isEnabled}
                      onChange={() => void toggleIterationCounterEnabled(counter)}
                      className="h-4 w-4 accent-[var(--accent-primary)] cursor-pointer"
                    />
                    <button
                      type="button"
                      aria-label={`Rename ${counter.name}`}
                      onClick={() => {
                        setCounterToEdit(counter);
                        setEditCounterName(counter.name);
                      }}
                      className="p-1.5 rounded-lg text-[var(--accent-primary)] hover:bg-[var(--bg-card)] cursor-pointer"
                    >
                      <Edit3 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Remove ${counter.name}`}
                      onClick={() => setCounterToDelete(counter)}
                      className="p-1.5 rounded-lg text-[var(--status-red)] hover:bg-[var(--status-red-bg)] cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Section 4: Data Management, Backup & Local Storage Protection */}
      <section aria-label="Data Management" className="card-surface p-4 space-y-3">
        <h2 className="text-base font-bold">Data Management &amp; Backups</h2>

        {/* Hidden file inputs */}
        <input
          ref={flightImportRef}
          type="file"
          accept=".pdf,.xlsx,.xlsm,.xls"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void handleFlightImportFile(f);
            e.target.value = '';
          }}
        />
        <input
          ref={oaatsImportRef}
          type="file"
          accept=".xlsx,.xlsm,.pdf"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void handleOaatsImportFile(f);
            e.target.value = '';
          }}
        />
        <input
          ref={backupRestoreRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void handleSelectRestoreFile(f);
            e.target.value = '';
          }}
        />

        {importProgress && (
          <div className="rounded-xl bg-[var(--accent-container)] text-[var(--accent-on-container)] px-3.5 py-2.5 text-xs font-semibold">
            {importProgress.message}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => flightImportRef.current?.click()}
            disabled={importProgress !== null}
            className="btn-primary"
          >
            <Upload className="h-4 w-4" />
            Import Flights (PDF / Excel)
          </button>

          <button
            type="button"
            onClick={() => oaatsImportRef.current?.click()}
            className="btn-secondary"
          >
            <Upload className="h-4 w-4" />
            Import OAATS Checklist
          </button>

          <button type="button" onClick={handleExportCsv} className="btn-secondary">
            <Download className="h-4 w-4" />
            Export CSV
          </button>

          <button type="button" onClick={handleExportJsonBackup} className="btn-primary">
            <Download className="h-4 w-4" />
            Export JSON Backup
          </button>

          <button
            type="button"
            onClick={() => backupRestoreRef.current?.click()}
            className="btn-secondary sm:col-span-2"
          >
            <Upload className="h-4 w-4" />
            Restore JSON Backup (PWA v2 or Android v1)
          </button>
        </div>

        {/* Local Storage Notice */}
        <div className="rounded-xl bg-[var(--bg-card-subtle)] p-3 text-xs text-[var(--text-secondary)] space-y-1">
          <div className="flex items-center gap-1.5 font-bold text-[var(--text-primary)]">
            <HardDrive className="h-4 w-4" />
            Local Device Storage{' '}
            {storageStatus
              ? storageStatus.persisted
                ? '(Persistent Storage Granted)'
                : storageStatus.supported
                  ? '(Standard Browser Storage)'
                  : '(Persistence API Not Supported)'
              : ''}
          </div>
          <p className="leading-relaxed">
            All records stay exclusively on this device in IndexedDB with zero cloud sync. Uninstalling this PWA, clearing browser/site data, or browser storage eviction can permanently erase local data. Export regular manual JSON backups as your recovery mechanism.
          </p>
        </div>

        <hr className="border-[var(--border-subtle)]" />

        <button
          type="button"
          onClick={() => setShowResetAppConfirm(true)}
          className="btn-danger-outline w-full"
        >
          <AlertTriangle className="h-4 w-4" />
          App Reset
        </button>
      </section>

      {/* Section 5: Share App (Local Offline QR Code & Production URL) */}
      <ShareAppSection />

      {/* Default Aircraft Change Confirmation */}
      <Modal
        isOpen={pendingAircraft !== null}
        title={`Change Default Aircraft to ${pendingAircraft ?? ''}?`}
        onClose={() => setPendingAircraft(null)}
        maxWidthClass="max-w-md"
        footer={
          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={() => setPendingAircraft(null)}
              className="btn-secondary"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={async () => {
                if (pendingAircraft) {
                  await changeDefaultAircraft(pendingAircraft, false);
                }
                setPendingAircraft(null);
              }}
              className="btn-secondary"
            >
              Keep Current Values
            </button>
            <button
              type="button"
              onClick={async () => {
                if (pendingAircraft) {
                  await changeDefaultAircraft(pendingAircraft, true);
                }
                setPendingAircraft(null);
              }}
              className="btn-primary"
            >
              Apply Airframe Defaults
            </button>
          </div>
        }
      >
        <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
          {pendingAircraft && getAirframeRequirementDefaults(pendingAircraft).semiannualTotalHours === 0 ? (
            <>
              <span className="font-bold text-[var(--text-primary)]">{pendingAircraft}</span> has no preset minimum hour requirements. Choose <span className="font-semibold text-[var(--text-primary)]">Keep Current Values</span> to keep your existing requirements, or <span className="font-semibold text-[var(--text-primary)]">Apply Airframe Defaults</span> to clear preset minimums and configure them manually. Historical flight logs are always preserved.
            </>
          ) : (
            <>
              Would you like to load the standard default requirements for{' '}
              <span className="font-bold text-[var(--text-primary)]">{pendingAircraft}</span>, or retain your current customized requirement values? Historical flight logs (including AH-64 seat and NVS data) are always preserved.
            </>
          )}
        </p>
      </Modal>

      {/* Add Custom Aircraft Modal */}
      <Modal
        isOpen={showAddCustomAircraftModal}
        title="Add Custom Aircraft"
        onClose={() => setShowAddCustomAircraftModal(false)}
        maxWidthClass="max-w-sm"
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddCustomAircraftModal(false)}
              className="btn-secondary"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!newCustomAircraftName.trim()}
              onClick={async () => {
                setCustomAircraftModalError(null);
                const result = await addCustomAircraft(newCustomAircraftName);
                if (!result.ok) {
                  setCustomAircraftModalError(result.message);
                  return;
                }
                setShowAddCustomAircraftModal(false);
                setNewCustomAircraftName('');
                if (selectCustomAsDefault) {
                  if (result.code !== appSettings.defaultAircraft) {
                    setPendingAircraft(result.code);
                  }
                } else {
                  setStatusBanner({
                    type: 'success',
                    text: result.duplicate
                      ? `'${result.code}' already exists in your aircraft list.`
                      : `Added custom aircraft '${result.code}'.`,
                  });
                }
              }}
              className="btn-primary"
            >
              Save Aircraft
            </button>
          </div>
        }
      >
        <label
          htmlFor="settings-custom-aircraft-name"
          className="block text-xs font-semibold text-[var(--text-secondary)] mb-1"
        >
          Aircraft Designation
        </label>
        <input
          id="settings-custom-aircraft-name"
          type="text"
          value={newCustomAircraftName}
          onChange={(e) => {
            setNewCustomAircraftName(e.target.value);
            if (customAircraftModalError) setCustomAircraftModalError(null);
          }}
          placeholder="e.g., UH-1H, Bell 407, C-172"
          className="input-field"
        />
        <p className="text-[11px] text-[var(--text-secondary)]">
          Custom aircraft are saved locally for future selection and do not automatically inherit minimums from other airframes.
        </p>
        {customAircraftModalError && (
          <p className="text-xs font-semibold text-[var(--status-red)]">
            {customAircraftModalError}
          </p>
        )}
      </Modal>

      {/* Delete Custom Aircraft Confirmation */}
      <ConfirmationDialog
        isOpen={customAircraftToDelete !== null}
        title="Remove Custom Aircraft"
        message={`Remove '${customAircraftToDelete?.name ?? ''}' from your saved aircraft selector list? Existing historical flight records will keep their aircraft designation unchanged.`}
        confirmText="Remove"
        isDestructive
        onConfirm={async () => {
          if (customAircraftToDelete?.id !== undefined) {
            await deleteCustomAircraft(customAircraftToDelete.id);
          }
          setCustomAircraftToDelete(null);
        }}
        onCancel={() => setCustomAircraftToDelete(null)}
      />

      {/* Add / Edit Currency Modal */}
      {currencyModalState.open && (
        <CurrencyModal
          initial={currencyModalState.editing}
          customAircraftNames={customAircraftNames}
          iterationCounterNames={counters.map((c) => c.name)}
          onSave={async (curr) => {
            await saveCurrency(curr);
          }}
          onClose={() => setCurrencyModalState({ open: false })}
        />
      )}

      {/* Add Counter Modal */}
      <Modal
        isOpen={showAddCounter}
        title="New Iteration Counter"
        onClose={() => setShowAddCounter(false)}
        maxWidthClass="max-w-sm"
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddCounter(false)}
              className="btn-secondary"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!newCounterName.trim()}
              onClick={async () => {
                await addIterationCounter(newCounterName);
                setShowAddCounter(false);
              }}
              className="btn-primary"
            >
              Add
            </button>
          </div>
        }
      >
        <label htmlFor="new-counter-name" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
          Counter Name (e.g., Hoist, Rappel, Sling)
        </label>
        <input
          id="new-counter-name"
          type="text"
          value={newCounterName}
          onChange={(e) => setNewCounterName(e.target.value)}
          className="input-field"
        />
        <p className="text-[11px] text-[var(--text-secondary)]">
          Automatically creates a matching 120-day / 1-iteration currency card.
        </p>
      </Modal>

      {/* Rename Counter Modal */}
      <Modal
        isOpen={counterToEdit !== null}
        title="Rename Iteration Counter"
        onClose={() => setCounterToEdit(null)}
        maxWidthClass="max-w-sm"
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCounterToEdit(null)}
              className="btn-secondary"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!editCounterName.trim()}
              onClick={async () => {
                if (counterToEdit) {
                  await renameIterationCounter(counterToEdit, editCounterName);
                }
                setCounterToEdit(null);
              }}
              className="btn-primary"
            >
              Save
            </button>
          </div>
        }
      >
        <label htmlFor="edit-counter-name" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
          Counter Name
        </label>
        <input
          id="edit-counter-name"
          type="text"
          value={editCounterName}
          onChange={(e) => setEditCounterName(e.target.value)}
          className="input-field"
        />
        <p className="text-[11px] text-[var(--text-secondary)]">
          Atomically updates this counter, its linked currency, and matching keys in historical flight records.
        </p>
      </Modal>

      {/* Delete Custom Currency Confirmation */}
      <ConfirmationDialog
        isOpen={currencyToDelete !== null}
        title="Delete Currency Card"
        message={`Permanently delete custom currency '${currencyToDelete?.name ?? ''}'? This action cannot be undone.`}
        confirmText="Delete"
        isDestructive
        onConfirm={async () => {
          if (currencyToDelete?.id !== undefined) {
            await deleteCurrency(currencyToDelete.id);
          }
          setCurrencyToDelete(null);
        }}
        onCancel={() => setCurrencyToDelete(null)}
      />

      {/* Delete Counter Confirmation */}
      <ConfirmationDialog
        isOpen={counterToDelete !== null}
        title="Remove Iteration Counter"
        message={`Remove counter '${counterToDelete?.name ?? ''}' and its custom currency card? Historical flight records will retain their logged iterations.`}
        confirmText="Remove"
        isDestructive
        onConfirm={async () => {
          if (counterToDelete) {
            await deleteIterationCounter(counterToDelete);
          }
          setCounterToDelete(null);
        }}
        onCancel={() => setCounterToDelete(null)}
      />

      {/* Multi-Sheet Excel Selection */}
      {excelSheetsToChoose && pendingExcelBuf && (
        <SheetSelectionModal
          sheets={excelSheetsToChoose}
          onSelect={(sheetName) => void finalizeExcelSheet(pendingExcelBuf, sheetName)}
          onCancel={() => {
            setExcelSheetsToChoose(null);
            setPendingExcelBuf(null);
          }}
        />
      )}

      {/* Flight Import Verification Modal */}
      {importSummary && (
        <FlightImportVerificationModal
          summary={importSummary}
          onConfirm={handleCommitFlightImport}
          onCancel={() => setImportSummary(null)}
        />
      )}

      {/* OAATS Import Preview & Replacement Confirmation */}
      <Modal
        isOpen={oaatsPreview !== null}
        title="Confirm OAATS Checklist Replacement"
        onClose={() => setOaatsPreview(null)}
        maxWidthClass="max-w-md"
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setOaatsPreview(null)}
              className="btn-secondary"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={async () => {
                if (oaatsPreview) {
                  await replaceAllOAATSDefinitions(oaatsPreview.items);
                  setStatusBanner({
                    type: 'success',
                    text: `Replaced OAATS checklist with ${oaatsPreview.items.length} classes.`,
                  });
                }
                setOaatsPreview(null);
              }}
              className="btn-danger"
            >
              Replace Checklist
            </button>
          </div>
        }
      >
        {oaatsPreview && (
          <div className="space-y-2.5 text-xs">
            <div className="rounded-lg bg-[var(--status-yellow-bg)] text-[var(--status-yellow)] p-3 font-semibold">
              Importing will replace all existing OAATS definitions and clear current checkbox state.
            </div>
            <div className="font-bold text-sm text-[var(--text-primary)]">
              {oaatsPreview.items.length} classes across {oaatsPreview.monthsCovered.length} month(s)
            </div>
          </div>
        )}
      </Modal>

      {/* JSON Backup Restore Confirmation */}
      {backupPreview && (
        <BackupRestoreConfirmModal
          preview={backupPreview}
          onConfirm={handleConfirmRestore}
          onCancel={() => setBackupPreview(null)}
        />
      )}

      {/* Destructive App Reset Confirmation */}
      <ConfirmationDialog
        isOpen={showResetAppConfirm}
        title="Reset Entire Application?"
        message={
          'This will permanently delete all flight entries, reset all requirements and settings to defaults (UH-60M, birth month April, Annual night tracking), restore default currencies and iteration counters, reset academics, and reload all 40 default OAATS classes.\n\nThis action cannot be undone.'
        }
        confirmText="Reset App"
        isDestructive
        onConfirm={async () => {
          await resetDatabase();
          setShowResetAppConfirm(false);
          setStatusBanner({
            type: 'success',
            text: 'Application reset to factory defaults.',
          });
        }}
        onCancel={() => setShowResetAppConfirm(false)}
      />
    </div>
  );
}
