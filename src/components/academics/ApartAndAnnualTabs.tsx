import { useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Edit3,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import {
  ANNUAL_ACADEMIC_ORDER,
  APART_ACADEMIC_TITLES,
  APART_FLIGHT_TITLES,
  evaluateAnnualAcademicStatus,
  type AcademicItem,
  type CBATOState,
} from '../../domain/models/academics';
import { formatMilitaryDate, todayIsoDate } from '../../domain/services/dateUtils';
import {
  resetAcademicCategory,
  resetAcademicItem,
  resetCBATO,
  saveCBATOEntries,
  toggleCBATOCheckbox,
  updateAcademicItem,
} from '../../repositories/academicsRepository';
import { ConfirmationDialog } from '../common/ConfirmationDialog';
import { DateInput } from '../common/DateInput';
import { Modal } from '../common/Modal';
import { StatusBadge } from '../common/StatusBadge';

function getStatusColor(status: 'CURRENT' | 'WARNING' | 'EXPIRED'): string {
  if (status === 'CURRENT') return 'var(--status-green)';
  if (status === 'WARNING') return 'var(--status-yellow)';
  return 'var(--status-red)';
}

function AcademicItemCard({
  item,
  onClick,
  isAnnual = false,
  warningThresholdDays = 15,
}: {
  item: AcademicItem;
  onClick: () => void;
  isAnnual?: boolean;
  warningThresholdDays?: number;
}) {
  const isComplete = item.completionDate !== null;
  const annualEval = isAnnual
    ? evaluateAnnualAcademicStatus(item.completionDate, warningThresholdDays)
    : null;

  const badgeStatus = annualEval ? annualEval.status : isComplete ? 'CURRENT' : 'EXPIRED';
  const badgeLabel = annualEval ? annualEval.label : isComplete ? 'COMPLETE' : 'INCOMPLETE';
  const dateTextColor = !isComplete
    ? 'var(--text-secondary)'
    : annualEval
      ? getStatusColor(annualEval.status)
      : 'var(--status-green)';

  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full text-left card-surface p-3.5 hover:border-[var(--accent-primary)] transition-colors flex items-center justify-between gap-3 cursor-pointer"
    >
      <div className="min-w-0">
        <div className="text-sm font-bold text-[var(--text-primary)]">{item.title}</div>
        <div
          className="text-xs mt-0.5 font-medium"
          style={{ color: dateTextColor }}
        >
          Completed: {item.completionDate ? formatMilitaryDate(item.completionDate) : 'Incomplete'}
        </div>
        {annualEval?.expirationDate && (
          <div className="text-[11px] text-[var(--text-secondary)] mt-0.5">
            {annualEval.label === 'EXPIRED' ? 'Expired' : 'Expires'}:{' '}
            {formatMilitaryDate(annualEval.expirationDate)}
          </div>
        )}
        {item.remarks && (
          <div className="text-[11px] text-[var(--text-secondary)] mt-0.5 line-clamp-2">
            Remarks: {item.remarks}
          </div>
        )}
      </div>
      <StatusBadge status={badgeStatus} label={badgeLabel} />
    </button>
  );
}

function EditAcademicModal({
  item,
  onClose,
}: {
  item: AcademicItem;
  onClose: () => void;
}) {
  const [completionDate, setCompletionDate] = useState<string | null>(
    item.completionDate ?? todayIsoDate()
  );
  const [remarks, setRemarks] = useState(item.remarks);
  const [confirmReset, setConfirmReset] = useState(false);

  return (
    <>
      <Modal
        isOpen
        title={item.title}
        onClose={onClose}
        maxWidthClass="max-w-md"
        footer={
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-2 text-xs font-bold text-[var(--status-red)] hover:bg-[var(--status-red-bg)] cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>
            <div className="flex items-center gap-2">
              <button type="button" onClick={onClose} className="btn-secondary">
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  await updateAcademicItem({
                    ...item,
                    completionDate,
                    remarks: remarks.trim(),
                  });
                  onClose();
                }}
                className="btn-primary"
              >
                Save
              </button>
            </div>
          </div>
        }
      >
        <DateInput
          id="academic-comp-date"
          label="Completion Date"
          value={completionDate}
          allowClear
          onChange={setCompletionDate}
        />
        <div>
          <label
            htmlFor="academic-remarks"
            className="block text-xs font-semibold text-[var(--text-secondary)] mb-1"
          >
            Remarks
          </label>
          <textarea
            id="academic-remarks"
            rows={3}
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
            placeholder="Evaluator, score, notes..."
            className="input-field resize-none"
          />
        </div>
      </Modal>

      <ConfirmationDialog
        isOpen={confirmReset}
        title={`Reset ${item.title}`}
        message={`Clear completion date and remarks for ${item.title}?`}
        confirmText="Reset"
        isDestructive
        onConfirm={async () => {
          await resetAcademicItem(item);
          setConfirmReset(false);
          onClose();
        }}
        onCancel={() => setConfirmReset(false)}
      />
    </>
  );
}

export function ApartTab({ items }: { items: readonly AcademicItem[] }) {
  const [editingItem, setEditingItem] = useState<AcademicItem | null>(null);
  const [showResetAll, setShowResetAll] = useState(false);

  const flightItems = APART_FLIGHT_TITLES.map((title) =>
    items.find((i) => i.title.toLowerCase() === title.toLowerCase())
  ).filter((i): i is AcademicItem => i !== undefined);

  const academicItems = APART_ACADEMIC_TITLES.map((title) =>
    items.find((i) => i.title.toLowerCase() === title.toLowerCase())
  ).filter((i): i is AcademicItem => i !== undefined);

  return (
    <div className="p-4 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-bold">APART Evaluations</h2>
        <button
          type="button"
          onClick={() => setShowResetAll(true)}
          className="btn-secondary text-xs px-3 py-1.5"
        >
          Reset All APART
        </button>
      </div>

      <div className="space-y-2">
        <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--accent-primary)]">
          Flight Evaluations
        </h3>
        {flightItems.map((item) => (
          <AcademicItemCard key={item.id} item={item} onClick={() => setEditingItem(item)} />
        ))}
      </div>

      <div className="space-y-2">
        <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--accent-primary)]">
          Academic Evaluations
        </h3>
        {academicItems.map((item) => (
          <AcademicItemCard key={item.id} item={item} onClick={() => setEditingItem(item)} />
        ))}
      </div>

      {editingItem && (
        <EditAcademicModal item={editingItem} onClose={() => setEditingItem(null)} />
      )}

      <ConfirmationDialog
        isOpen={showResetAll}
        title="Reset All APART"
        message="Clear completion dates and remarks for all APART evaluations?"
        confirmText="Reset All"
        isDestructive
        onConfirm={async () => {
          await resetAcademicCategory('APART');
          setShowResetAll(false);
        }}
        onCancel={() => setShowResetAll(false)}
      />
    </div>
  );
}

interface DraftCBATOEntry {
  key: string;
  label: string;
  isChecked: boolean;
}

function CBATOCard({
  cbatoState,
  warningThresholdDays,
}: {
  cbatoState: CBATOState;
  warningThresholdDays: number;
}) {
  const [expanded, setExpanded] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);

  const [draftDate, setDraftDate] = useState<string | null>(cbatoState.completionDate);
  const [draftRemarks, setDraftRemarks] = useState(cbatoState.remarks);
  const [draftEntries, setDraftEntries] = useState<DraftCBATOEntry[]>([]);
  const [newItemLabel, setNewItemLabel] = useState('');

  const annualEval = evaluateAnnualAcademicStatus(
    cbatoState.completionDate,
    warningThresholdDays
  );

  const badgeStatus = cbatoState.hasDiscrepancy
    ? 'WARNING'
    : cbatoState.isComplete
      ? annualEval.status
      : 'EXPIRED';
  const badgeLabel = cbatoState.hasDiscrepancy
    ? 'DISCREPANCY'
    : cbatoState.isComplete
      ? annualEval.label
      : 'INCOMPLETE';

  const openEdit = () => {
    setDraftDate(cbatoState.completionDate);
    setDraftRemarks(cbatoState.remarks);
    setDraftEntries(
      cbatoState.items.map((i) => ({
        key: `existing-${i.id}`,
        label: i.label,
        isChecked: i.isChecked,
      }))
    );
    setNewItemLabel('');
    setShowEditModal(true);
  };

  const addDraftEntry = () => {
    const trimmed = newItemLabel.trim();
    if (!trimmed) return;
    setDraftEntries((prev) => [
      ...prev,
      {
        key: `new-${Date.now()}-${prev.length}`,
        label: trimmed,
        isChecked: false,
      },
    ]);
    setNewItemLabel('');
  };

  return (
    <>
      <div className="card-surface p-3.5 space-y-2.5">
        <div
          onClick={() => setExpanded((v) => !v)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setExpanded((v) => !v);
            }
          }}
          role="button"
          tabIndex={0}
          aria-expanded={expanded}
          className="flex items-center justify-between gap-2 cursor-pointer"
        >
          <div className="min-w-0">
            <div className="text-sm font-bold text-[var(--text-primary)]">CBAT-O Checklist</div>
            {cbatoState.completionDate ? (
              <>
                <div
                  className="text-xs font-medium mt-0.5"
                  style={{
                    color: cbatoState.hasDiscrepancy
                      ? 'var(--status-red)'
                      : getStatusColor(annualEval.status),
                  }}
                >
                  Completed: {formatMilitaryDate(cbatoState.completionDate)}
                </div>
                {annualEval.expirationDate && (
                  <div className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                    {annualEval.label === 'EXPIRED' ? 'Expired' : 'Expires'}:{' '}
                    {formatMilitaryDate(annualEval.expirationDate)}
                  </div>
                )}
              </>
            ) : (
              <div className="text-xs text-[var(--text-secondary)] mt-0.5">
                {cbatoState.items.filter((i) => i.isChecked).length} of {cbatoState.items.length} checked
              </div>
            )}
            {cbatoState.remarks && (
              <div className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                Remarks: {cbatoState.remarks}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <StatusBadge status={badgeStatus} label={badgeLabel} />
            {expanded ? (
              <ChevronUp className="h-4 w-4 text-[var(--text-secondary)]" />
            ) : (
              <ChevronDown className="h-4 w-4 text-[var(--text-secondary)]" />
            )}
          </div>
        </div>

        {cbatoState.hasDiscrepancy && (
          <div
            role="alert"
            className="rounded-lg bg-[var(--status-red-bg)] text-[var(--status-red)] px-3 py-2 text-xs font-semibold flex items-start gap-2"
          >
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>
              Discrepancy: Completion date is recorded, but one or more checklist items are unchecked. Re-check items, clear the date in Edit Entries, or reset CBAT-O.
            </span>
          </div>
        )}

        {expanded && (
          <div className="pt-2 border-t border-[var(--border-subtle)] space-y-2">
            {cbatoState.items.length === 0 ? (
              <p className="text-xs text-[var(--text-secondary)]">
                No checklist items configured. Use Edit Entries to add items.
              </p>
            ) : (
              cbatoState.items.map((item) => (
                <label
                  key={item.id}
                  className="flex items-center gap-2.5 py-1 cursor-pointer select-none"
                >
                  <input
                    type="checkbox"
                    checked={item.isChecked}
                    onChange={(e) => toggleCBATOCheckbox(item.id, e.target.checked)}
                    className="h-4 w-4 accent-[var(--accent-primary)] shrink-0"
                  />
                  <span className="text-sm text-[var(--text-primary)]">{item.label}</span>
                </label>
              ))
            )}

            <div className="pt-2 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={openEdit}
                className="btn-secondary text-xs px-3 py-1.5"
              >
                <Edit3 className="h-3.5 w-3.5" />
                Edit Entries
              </button>
              <button
                type="button"
                onClick={() => setShowResetConfirm(true)}
                className="btn-danger-outline text-xs px-3 py-1.5"
              >
                Reset CBAT-O
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Edit CBAT-O Entries (Add, Rename, Delete), Date & Remarks */}
      <Modal
        isOpen={showEditModal}
        title="Edit CBAT-O Entries"
        onClose={() => setShowEditModal(false)}
        maxWidthClass="max-w-md"
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowEditModal(false)}
              className="btn-secondary"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={async () => {
                const pendingNew = newItemLabel.trim();
                const finalEntries = pendingNew
                  ? [...draftEntries, { label: pendingNew, isChecked: false }]
                  : draftEntries;
                await saveCBATOEntries(finalEntries, draftDate, draftRemarks);
                setShowEditModal(false);
              }}
              className="btn-primary"
            >
              Save
            </button>
          </div>
        }
      >
        <DateInput
          id="cbato-date"
          label="Completion Date"
          value={draftDate}
          allowClear
          onChange={setDraftDate}
        />

        <div>
          <label
            htmlFor="cbato-remarks"
            className="block text-xs font-semibold text-[var(--text-secondary)] mb-1"
          >
            Remarks
          </label>
          <textarea
            id="cbato-remarks"
            rows={2}
            value={draftRemarks}
            onChange={(e) => setDraftRemarks(e.target.value)}
            className="input-field resize-none"
          />
        </div>

        {/* Add new checklist item */}
        <div className="rounded-xl bg-[var(--bg-card-subtle)] p-3 space-y-2">
          <div className="text-xs font-bold">Add New Checklist Item</div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={newItemLabel}
              onChange={(e) => setNewItemLabel(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addDraftEntry();
                }
              }}
              placeholder="Checklist item title..."
              className="input-field flex-1"
            />
            <button
              type="button"
              onClick={addDraftEntry}
              disabled={!newItemLabel.trim()}
              aria-label="Add CBAT-O item"
              className="btn-primary px-3"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Existing items */}
        <div className="space-y-2 pt-1">
          <span className="block text-xs font-bold text-[var(--text-secondary)]">
            Checklist Items
          </span>
          {draftEntries.length === 0 ? (
            <p className="text-xs text-[var(--text-secondary)] py-1">
              No checklist items. Add an item above.
            </p>
          ) : (
            draftEntries.map((entry, idx) => (
              <div key={entry.key} className="flex items-center gap-2">
                <input
                  type="text"
                  aria-label={`CBAT-O item ${idx + 1}`}
                  value={entry.label}
                  onChange={(e) =>
                    setDraftEntries((prev) =>
                      prev.map((p) => (p.key === entry.key ? { ...p, label: e.target.value } : p))
                    )
                  }
                  placeholder="Checklist item"
                  className="input-field flex-1"
                />
                <button
                  type="button"
                  aria-label={`Remove ${entry.label || `CBAT-O item ${idx + 1}`}`}
                  onClick={() =>
                    setDraftEntries((prev) => prev.filter((p) => p.key !== entry.key))
                  }
                  className="p-2 rounded-lg text-[var(--status-red)] hover:bg-[var(--status-red-bg)] cursor-pointer shrink-0"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))
          )}
        </div>
      </Modal>

      <ConfirmationDialog
        isOpen={showResetConfirm}
        title="Reset CBAT-O"
        message="Clear all CBAT-O checkboxes, completion date, and remarks?"
        confirmText="Reset"
        isDestructive
        onConfirm={async () => {
          await resetCBATO();
          setShowResetConfirm(false);
        }}
        onCancel={() => setShowResetConfirm(false)}
      />
    </>
  );
}

export function AnnualTab({
  items,
  cbatoState,
  warningThresholdDays,
}: {
  items: readonly AcademicItem[];
  cbatoState: CBATOState;
  warningThresholdDays: number;
}) {
  const [editingItem, setEditingItem] = useState<AcademicItem | null>(null);
  const [showResetAll, setShowResetAll] = useState(false);

  const orderedStandard = ANNUAL_ACADEMIC_ORDER.filter((t) => t !== 'CBAT-O')
    .map((title) => items.find((i) => i.title.toLowerCase() === title.toLowerCase()))
    .filter((i): i is AcademicItem => i !== undefined);

  return (
    <div className="p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-bold">Annual Academics</h2>
        <button
          type="button"
          onClick={() => setShowResetAll(true)}
          className="btn-secondary text-xs px-3 py-1.5"
        >
          Reset All
        </button>
      </div>

      <div className="space-y-2">
        {orderedStandard.map((item) => (
          <AcademicItemCard
            key={item.id}
            item={item}
            isAnnual
            warningThresholdDays={warningThresholdDays}
            onClick={() => setEditingItem(item)}
          />
        ))}

        <CBATOCard
          cbatoState={cbatoState}
          warningThresholdDays={warningThresholdDays}
        />
      </div>

      {editingItem && (
        <EditAcademicModal item={editingItem} onClose={() => setEditingItem(null)} />
      )}

      <ConfirmationDialog
        isOpen={showResetAll}
        title="Reset All Annual Academics"
        message="Clear completion dates, remarks, and all CBAT-O checkboxes for Annual Academics?"
        confirmText="Reset All"
        isDestructive
        onConfirm={async () => {
          await resetAcademicCategory('ANNUAL_ACADEMICS');
          setShowResetAll(false);
        }}
        onCancel={() => setShowResetAll(false)}
      />
    </div>
  );
}
