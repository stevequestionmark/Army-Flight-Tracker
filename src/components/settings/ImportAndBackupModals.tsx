import { useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import {
  FISCAL_YEAR_MONTHS,
  MONTH_NAMES,
} from '../../domain/models/academics';
import {
  FLIGHT_CONDITIONS,
  formatHours,
  type SeatPosition,
} from '../../domain/models/aviation';
import { formatMilitaryDate } from '../../domain/services/dateUtils';
import type { ExcelHeaderMatch } from '../../importexport/excelFlightExtractor';
import type { ImportVerificationSummary } from '../../importexport/flightImportModels';
import type { ParsedBackupPreview } from '../../importexport/jsonBackupService';
import type { OAATSImportPreview } from '../../importexport/oaatsImporter';
import { Modal } from '../common/Modal';

export function SheetSelectionModal({
  sheets,
  onSelect,
  onCancel,
}: {
  sheets: readonly ExcelHeaderMatch[];
  onSelect: (sheetName: string) => void;
  onCancel: () => void;
}) {
  return (
    <Modal
      isOpen
      title="Select Excel Worksheet"
      onClose={onCancel}
      maxWidthClass="max-w-md"
      footer={
        <div className="flex justify-end">
          <button type="button" onClick={onCancel} className="btn-secondary">
            Cancel
          </button>
        </div>
      }
    >
      <p className="text-xs text-[var(--text-secondary)]">
        Multiple worksheets contain flight log headers. Select the worksheet to import:
      </p>
      <div className="space-y-2">
        {sheets.map((sheet) => (
          <button
            key={sheet.sheetName}
            type="button"
            onClick={() => onSelect(sheet.sheetName)}
            className="w-full text-left card-surface p-3 hover:border-[var(--accent-primary)] transition-colors cursor-pointer"
          >
            <div className="text-sm font-bold text-[var(--text-primary)]">{sheet.sheetName}</div>
            <div className="text-xs text-[var(--text-secondary)]">
              Header row #{sheet.headerRowIndex + 1} · ~{sheet.estimatedDataRows} data rows
            </div>
          </button>
        ))}
      </div>
    </Modal>
  );
}

export function FlightImportVerificationModal({
  summary,
  onConfirm,
  onCancel,
}: {
  summary: ImportVerificationSummary;
  onConfirm: (seatAssignments: Map<number, SeatPosition>) => Promise<void>;
  onCancel: () => void;
}) {
  const [seatMap, setSeatMap] = useState<Map<number, SeatPosition>>(() => new Map());
  const [isCommitting, setIsCommitting] = useState(false);

  const unresolvedAH64Count = summary.pendingAH64Seats.filter((item) => {
    const chosen = seatMap.get(item.recordIndex) ?? 'NONE';
    return chosen !== 'FRONT_SEAT' && chosen !== 'BACK_SEAT';
  }).length;

  const canCommit =
    summary.recordsToCreateCount > 0 &&
    summary.validationErrors.length === 0 &&
    unresolvedAH64Count === 0;

  return (
    <Modal
      isOpen
      title="Flight Import Verification"
      onClose={onCancel}
      maxWidthClass="max-w-xl"
      footer={
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs text-[var(--text-secondary)]">
            {unresolvedAH64Count > 0
              ? `Assign seat for ${unresolvedAH64Count} AH-64 record(s) to continue.`
              : 'Grouped by Date + Aircraft + Duty + Mission.'}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button type="button" onClick={onCancel} className="btn-secondary">
              Cancel
            </button>
            <button
              type="button"
              disabled={!canCommit || isCommitting}
              onClick={async () => {
                setIsCommitting(true);
                try {
                  await onConfirm(seatMap);
                } finally {
                  setIsCommitting(false);
                }
              }}
              className="btn-primary"
            >
              {isCommitting ? 'Importing...' : 'Confirm & Import'}
            </button>
          </div>
        </div>
      }
    >
      {/* Core Totals */}
      <div className="rounded-xl bg-[var(--accent-container)] text-[var(--accent-on-container)] p-3.5 space-y-1">
        <div className="text-sm font-extrabold">
          {summary.recordsToCreateCount} flight record(s) to create · {formatHours(summary.totalHours)} total hrs
        </div>
        <div className="text-xs opacity-90">
          Source rows processed: {summary.totalRowsProcessed} ({summary.validRowsCount} valid) · Aircraft:{' '}
          {formatHours(summary.flightHours)} hrs · Simulator: {formatHours(summary.simulatorHours)} hrs (
          {summary.simulatorRecordCount} sim record{summary.simulatorRecordCount === 1 ? '' : 's'})
        </div>
        {summary.sourceSheetName && (
          <div className="text-xs opacity-90">Worksheet: {summary.sourceSheetName}</div>
        )}
        {summary.usedOcr && (
          <div className="text-xs font-semibold">Extracted via offline OCR fallback.</div>
        )}
      </div>

      {/* Breakdown by Aircraft & Condition */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
        <div className="rounded-xl bg-[var(--bg-card-subtle)] p-3 space-y-1">
          <div className="font-bold text-[var(--text-primary)]">Hours by Aircraft</div>
          {Object.entries(summary.hoursByAircraft).map(([acft, hrs]) => (
            <div key={acft} className="flex justify-between">
              <span className="text-[var(--text-secondary)]">{acft}</span>
              <span className="font-bold tabular-nums">{formatHours(hrs)} hrs</span>
            </div>
          ))}
        </div>

        <div className="rounded-xl bg-[var(--bg-card-subtle)] p-3 space-y-1">
          <div className="font-bold text-[var(--text-primary)]">Hours by Condition</div>
          {FLIGHT_CONDITIONS.filter((c) => summary.hoursByCondition[c.key] > 0).map((c) => (
            <div key={c.key} className="flex justify-between">
              <span className="text-[var(--text-secondary)]">{c.displayName}</span>
              <span className="font-bold tabular-nums">
                {formatHours(summary.hoursByCondition[c.key])} hrs
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Mission Fallback / Warnings */}
      {summary.warnings.length > 0 && (
        <div className="rounded-xl bg-[var(--status-yellow-bg)] text-[var(--status-yellow)] p-3 text-xs space-y-1">
          <div className="font-bold flex items-center gap-1.5">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            Warnings
          </div>
          {summary.warnings.map((w, i) => (
            <div key={i}>• {w}</div>
          ))}
        </div>
      )}

      {/* OCR Failed Pages */}
      {summary.ocrFailedPages && summary.ocrFailedPages.length > 0 && (
        <div className="rounded-xl bg-[var(--status-red-bg)] text-[var(--status-red)] p-3 text-xs font-semibold">
          OCR could not process page(s): {summary.ocrFailedPages.join(', ')}. Review source PDF before committing.
        </div>
      )}

      {/* AH-64 Seat Resolution */}
      {summary.pendingAH64Seats.length > 0 && (
        <div className="rounded-xl border border-[var(--status-yellow)] p-3 space-y-2">
          <div className="text-xs font-bold text-[var(--text-primary)]">
            Required Action: Assign Seat Position for AH-64 Records
          </div>
          <p className="text-[11px] text-[var(--text-secondary)]">
            Source documents do not specify AH-64 seat position. Select Front Seat or Back Seat for each record below before importing:
          </p>
          <div className="max-h-48 overflow-y-auto space-y-2">
            {summary.pendingAH64Seats.map((item) => {
              const selected = seatMap.get(item.recordIndex) ?? 'NONE';
              return (
                <div
                  key={item.recordIndex}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[var(--bg-card-subtle)] p-2 text-xs"
                >
                  <div>
                    <div className="font-bold">
                      {formatMilitaryDate(item.date)} · {item.aircraftType} ({item.recordType})
                    </div>
                    <div className="text-[var(--text-secondary)]">
                      Duty: {item.dutyPosition} · Mission: {item.missionSymbol} · {formatHours(item.totalHours)} hrs
                    </div>
                  </div>
                  <select
                    aria-label={`Seat position for ${item.date} ${item.aircraftType}`}
                    value={selected}
                    onChange={(e) => {
                      const next = new Map(seatMap);
                      next.set(item.recordIndex, e.target.value as SeatPosition);
                      setSeatMap(next);
                    }}
                    className="input-field !w-auto !py-1 text-xs"
                  >
                    <option value="NONE">Select seat...</option>
                    <option value="FRONT_SEAT">Front Seat</option>
                    <option value="BACK_SEAT">Back Seat</option>
                  </select>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Validation Errors */}
      {summary.validationErrors.length > 0 && (
        <div className="rounded-xl bg-[var(--status-red-bg)] text-[var(--status-red)] p-3 text-xs space-y-1">
          <div className="font-bold">Validation Errors (Blocking Import):</div>
          {summary.validationErrors.slice(0, 8).map((err, i) => (
            <div key={i}>• {err}</div>
          ))}
        </div>
      )}

      {/* Unparsed Rows */}
      {summary.unparsedRows.length > 0 && (
        <div className="rounded-xl bg-[var(--status-red-bg)] text-[var(--status-red)] p-3 text-xs space-y-1">
          <div className="font-bold">
            Flagged / Unparsed Source Rows ({summary.unparsedRows.length}):
          </div>
          <div className="max-h-32 overflow-y-auto space-y-0.5">
            {summary.unparsedRows.slice(0, 15).map((u, i) => (
              <div key={i}>• {u}</div>
            ))}
            {summary.unparsedRows.length > 15 && (
              <div className="italic">...and {summary.unparsedRows.length - 15} more</div>
            )}
          </div>
        </div>
      )}

      <p className="text-[11px] text-[var(--text-secondary)]">
        Confirming will atomically save these records to your local database and immediately recalculate Dashboard totals, requirements, and currencies.
      </p>
    </Modal>
  );
}

export function BackupRestoreConfirmModal({
  preview,
  onConfirm,
  onCancel,
}: {
  preview: ParsedBackupPreview;
  onConfirm: () => Promise<void>;
  onCancel: () => void;
}) {
  const [isRestoring, setIsRestoring] = useState(false);

  return (
    <Modal
      isOpen
      title="Confirm Backup Restore"
      onClose={onCancel}
      maxWidthClass="max-w-md"
      footer={
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onCancel} className="btn-secondary">
            Cancel
          </button>
          <button
            type="button"
            disabled={isRestoring}
            onClick={async () => {
              setIsRestoring(true);
              try {
                await onConfirm();
              } finally {
                setIsRestoring(false);
              }
            }}
            className="btn-danger"
          >
            {isRestoring ? 'Restoring...' : 'Replace Local Data & Restore'}
          </button>
        </div>
      }
    >
      <div className="rounded-lg bg-[var(--status-red-bg)] text-[var(--status-red)] p-3 text-xs font-semibold">
        Restoring this backup will replace all current local flight logs, settings, currencies, academics, and OAATS data on this device.
      </div>

      <div className="rounded-xl bg-[var(--bg-card-subtle)] p-3 text-xs space-y-1">
        <div className="font-bold text-sm text-[var(--text-primary)]">
          Source Format: {preview.sourcePlatform} (Schema v{preview.sourceSchemaVersion})
        </div>
        <div>Exported: {preview.exportedAt}</div>
        <div>
          Flight records: <span className="font-bold">{preview.flightCount}</span> ({formatHours(preview.totalHours)} hrs)
        </div>
        <div>
          Default aircraft: <span className="font-bold">{preview.defaultAircraft}</span>
        </div>
        <div>
          Currencies: {preview.currencyCount} · OAATS items: {preview.oaatsCount}
        </div>
      </div>

      {preview.warnings.length > 0 && (
        <div className="rounded-lg bg-[var(--status-yellow-bg)] text-[var(--status-yellow)] p-2.5 text-xs space-y-0.5">
          {preview.warnings.slice(0, 6).map((w, i) => (
            <div key={i}>• {w}</div>
          ))}
        </div>
      )}
    </Modal>
  );
}

export function OaatsImportReviewModal({
  preview,
  onConfirm,
  onCancel,
}: {
  preview: OAATSImportPreview;
  onConfirm: () => Promise<void>;
  onCancel: () => void;
}) {
  const [isImporting, setIsImporting] = useState(false);

  const groupedByMonth = FISCAL_YEAR_MONTHS.map((monthValue) => ({
    monthValue,
    monthName: MONTH_NAMES[monthValue],
    items: preview.items.filter((i) => i.monthValue === monthValue),
  })).filter((g) => g.items.length > 0);

  const sourceLabel =
    preview.sourceFormat === 'PDF_OCR'
      ? 'Offline OCR (Scanned/Image PDF)'
      : preview.sourceFormat === 'PDF_DIGITAL'
        ? 'Digital PDF'
        : preview.sourceFormat === 'EXCEL'
          ? 'Excel Workbook'
          : null;

  const layoutLabel =
    preview.detectedLayout === 'CALENDAR_GRID'
      ? 'Calendar Grid'
      : preview.detectedLayout === 'TABLE'
        ? 'Table'
        : preview.detectedLayout === 'SEQUENTIAL'
          ? 'List'
          : null;

  return (
    <Modal
      isOpen
      title="Confirm OAATS Checklist Replacement"
      onClose={onCancel}
      maxWidthClass="max-w-xl"
      footer={
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onCancel} className="btn-secondary">
            Cancel
          </button>
          <button
            type="button"
            disabled={preview.items.length === 0 || isImporting}
            onClick={async () => {
              setIsImporting(true);
              try {
                await onConfirm();
              } finally {
                setIsImporting(false);
              }
            }}
            className="btn-danger"
          >
            {isImporting ? 'Replacing...' : 'Replace Checklist'}
          </button>
        </div>
      }
    >
      <div className="rounded-lg bg-[var(--status-yellow-bg)] text-[var(--status-yellow)] p-3 text-xs font-semibold">
        Importing will replace all existing OAATS definitions and reset current checkbox state (unless completion dates were imported).
      </div>

      {/* Summary Banner */}
      <div className="rounded-xl bg-[var(--accent-container)] text-[var(--accent-on-container)] p-3.5 space-y-1">
        <div className="text-sm font-extrabold">
          {preview.items.length} {preview.items.length === 1 ? 'class' : 'classes'} across{' '}
          {preview.monthsCovered.length} month(s)
        </div>
        {(sourceLabel || layoutLabel) && (
          <div className="text-xs opacity-90">
            {[
              sourceLabel,
              layoutLabel ? `Layout: ${layoutLabel}` : null,
              preview.appliedRotations && preview.appliedRotations.length > 0
                ? `Auto-rotated ${preview.appliedRotations[0]}°`
                : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </div>
        )}
      </div>

      {/* Warnings & Partial-Field Info */}
      {preview.warnings.length > 0 && (
        <div className="rounded-xl bg-[var(--status-yellow-bg)] text-[var(--status-yellow)] p-3 text-xs space-y-1">
          <div className="font-bold flex items-center gap-1.5">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            Import Notes
          </div>
          {preview.warnings.map((w, i) => (
            <div key={i}>• {w}</div>
          ))}
        </div>
      )}

      {/* Flagged / Unassigned Entries for Review */}
      {preview.flaggedItems && preview.flaggedItems.length > 0 && (
        <div className="rounded-xl bg-[var(--status-red-bg)] text-[var(--status-red)] p-3 text-xs space-y-1">
          <div className="font-bold">
            Flagged Entries Requiring Manual Review ({preview.flaggedItems.length}):
          </div>
          <div className="max-h-28 overflow-y-auto space-y-1">
            {preview.flaggedItems.slice(0, 15).map((f, i) => (
              <div key={i}>
                • <span className="font-semibold">{f.text}</span> — {f.reason}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Month-by-Month Course Preview */}
      {groupedByMonth.length > 0 && (
        <div className="space-y-2">
          <div className="text-xs font-bold text-[var(--text-secondary)]">
            Parsed Courses Preview (Review Before Replacing)
          </div>
          <div className="max-h-64 overflow-y-auto space-y-2 pr-1">
            {groupedByMonth.map((group) => (
              <div
                key={group.monthValue}
                className="rounded-xl bg-[var(--bg-card-subtle)] p-2.5 space-y-1"
              >
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--accent-primary)]">
                  {group.monthName} ({group.items.length})
                </div>
                <ul className="space-y-1">
                  {group.items.map((item, idx) => (
                    <li
                      key={`${group.monthValue}-${idx}-${item.label}`}
                      className="text-xs flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5"
                    >
                      <span className="font-semibold text-[var(--text-primary)]">
                        {item.label}
                      </span>
                      <span className="text-[11px] text-[var(--text-secondary)]">
                        {item.tabDescription ? item.tabDescription : 'No Tab'}
                        {item.completionDate
                          ? ` · Completed ${formatMilitaryDate(item.completionDate)}`
                          : ''}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      )}
    </Modal>
  );
}
