import { useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Edit3,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  evaluateAdminStatus,
  MONTH_NAMES,
  type AdminRequirementItem,
  type OAATSChecklistItem,
  type OAATSMonthModule,
} from '../../domain/models/academics';
import { formatMilitaryDate } from '../../domain/services/dateUtils';
import type { OAATSImportPreview } from '../../importexport/oaatsImporter';
import {
  deleteAdminRequirement,
  resetAdminRequirement,
  saveAdminRequirement,
} from '../../repositories/academicsRepository';
import {
  replaceAllOAATSDefinitions,
  resetAllOAATSCheckboxes,
  saveOAATSMonthItems,
  toggleOAATSItem,
} from '../../repositories/oaatsRepository';
import { ConfirmationDialog } from '../common/ConfirmationDialog';
import { DateInput } from '../common/DateInput';
import { Modal } from '../common/Modal';
import { StatusBadge } from '../common/StatusBadge';

function AdminEditModal({
  initial,
  isNew,
  onClose,
}: {
  initial: AdminRequirementItem;
  isNew: boolean;
  onClose: () => void;
}) {
  const [name, setName] = useState(initial.name);
  const [description, setDescription] = useState(initial.description);
  const [completionDate, setCompletionDate] = useState<string | null>(initial.completionDate);
  const [expirationDate, setExpirationDate] = useState<string | null>(initial.expirationDate);
  const [warningDays, setWarningDays] = useState(String(initial.warningThresholdDays));
  const [remarks, setRemarks] = useState(initial.remarks);
  const [confirmReset, setConfirmReset] = useState(false);

  const canEditIdentity = isNew || initial.isCustom;

  return (
    <>
      <Modal
        isOpen
        title={isNew ? 'Add Custom Admin Requirement' : initial.name}
        onClose={onClose}
        maxWidthClass="max-w-md"
        footer={
          <div className="flex items-center justify-between gap-2">
            <div>
              {!isNew && (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="inline-flex items-center gap-1 rounded-lg px-2.5 py-2 text-xs font-bold text-[var(--status-red)] hover:bg-[var(--status-red-bg)] cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset
                </button>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button type="button" onClick={onClose} className="btn-secondary">
                Cancel
              </button>
              <button
                type="button"
                disabled={canEditIdentity && !name.trim()}
                onClick={async () => {
                  const parsedWarn = warningDays.trim() === '' ? 15 : Number(warningDays);
                  const warn = Number.isFinite(parsedWarn) && parsedWarn >= 0 ? Math.trunc(parsedWarn) : 15;
                  await saveAdminRequirement({
                    ...initial,
                    name: canEditIdentity ? name.trim() : initial.name,
                    description: canEditIdentity ? description.trim() : initial.description,
                    completionDate,
                    expirationDate,
                    warningThresholdDays: warn,
                    remarks: remarks.trim(),
                  });
                  onClose();
                }}
                className="btn-primary"
              >
                {isNew ? 'Add' : 'Save'}
              </button>
            </div>
          </div>
        }
      >
        {canEditIdentity && (
          <>
            <div>
              <label htmlFor="admin-name" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                Name *
              </label>
              <input
                id="admin-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Security Clearance"
                className="input-field"
              />
            </div>
            <div>
              <label htmlFor="admin-desc" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                Description
              </label>
              <input
                id="admin-desc"
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Short description..."
                className="input-field"
              />
            </div>
          </>
        )}

        <DateInput
          id="admin-comp-date"
          label="Completion / Inspection Date"
          value={completionDate}
          allowClear
          onChange={setCompletionDate}
        />

        <DateInput
          id="admin-exp-date"
          label="Expiration / Due Date"
          value={expirationDate}
          allowClear
          onChange={setExpirationDate}
        />

        <div>
          <label htmlFor="admin-warn" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
            Warning Threshold (Days)
          </label>
          <input
            id="admin-warn"
            type="number"
            inputMode="numeric"
            min="0"
            value={warningDays}
            onChange={(e) => setWarningDays(e.target.value)}
            className="input-field"
          />
        </div>

        <div>
          <label htmlFor="admin-remarks" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
            Remarks
          </label>
          <textarea
            id="admin-remarks"
            rows={2}
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
            className="input-field resize-none"
          />
        </div>
      </Modal>

      <ConfirmationDialog
        isOpen={confirmReset}
        title={`Reset ${initial.name}`}
        message={`Clear completion date, due/expiration date, and remarks for ${initial.name}?`}
        confirmText="Reset"
        isDestructive
        onConfirm={async () => {
          await resetAdminRequirement(initial);
          setConfirmReset(false);
          onClose();
        }}
        onCancel={() => setConfirmReset(false)}
      />
    </>
  );
}

export function AdminTab({ items }: { items: readonly AdminRequirementItem[] }) {
  const [editingItem, setEditingItem] = useState<{ item: AdminRequirementItem; isNew: boolean } | null>(
    null
  );
  const [itemToDelete, setItemToDelete] = useState<AdminRequirementItem | null>(null);

  return (
    <div className="p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-bold">Administrative Requirements</h2>
        <button
          type="button"
          onClick={() =>
            setEditingItem({
              isNew: true,
              item: {
                key: `CUSTOM_${Date.now()}`,
                name: '',
                description: '',
                completionDate: null,
                expirationDate: null,
                warningThresholdDays: 15,
                remarks: '',
                isCustom: true,
              },
            })
          }
          className="btn-primary text-xs px-3 py-1.5"
        >
          <Plus className="h-4 w-4" />
          Add Custom
        </button>
      </div>

      <div className="space-y-2.5">
        {items.map((item) => {
          const status = evaluateAdminStatus(item);
          return (
            <div
              key={item.id ?? item.key}
              onClick={() => setEditingItem({ item, isNew: false })}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setEditingItem({ item, isNew: false });
                }
              }}
              role="button"
              tabIndex={0}
              className="card-surface p-3.5 hover:border-[var(--accent-primary)] transition-colors cursor-pointer space-y-1"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="text-sm font-bold text-[var(--text-primary)]">{item.name}</div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <StatusBadge status={status} />
                  {item.isCustom && (
                    <button
                      type="button"
                      aria-label={`Delete ${item.name}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        setItemToDelete(item);
                      }}
                      className="p-1.5 rounded-lg text-[var(--status-red)] hover:bg-[var(--status-red-bg)] cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>

              {item.description && (
                <div className="text-xs text-[var(--text-secondary)]">{item.description}</div>
              )}

              <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-xs pt-0.5">
                {item.completionDate && (
                  <span className="text-[var(--text-secondary)]">
                    Completed:{' '}
                    <span className="font-semibold text-[var(--text-primary)]">
                      {formatMilitaryDate(item.completionDate)}
                    </span>
                  </span>
                )}
                <span className="text-[var(--text-secondary)]">
                  Expires/Due:{' '}
                  <span className="font-semibold text-[var(--text-primary)]">
                    {item.expirationDate ? formatMilitaryDate(item.expirationDate) : 'None set'}
                  </span>
                </span>
                <span className="text-[var(--text-secondary)]">
                  Warning: {item.warningThresholdDays}d
                </span>
              </div>

              {item.remarks && (
                <div className="text-[11px] text-[var(--text-secondary)]">
                  Remarks: {item.remarks}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {editingItem && (
        <AdminEditModal
          initial={editingItem.item}
          isNew={editingItem.isNew}
          onClose={() => setEditingItem(null)}
        />
      )}

      <ConfirmationDialog
        isOpen={itemToDelete !== null}
        title="Delete Admin Requirement"
        message={`Permanently delete '${itemToDelete?.name ?? ''}'? This action cannot be undone.`}
        confirmText="Delete"
        isDestructive
        onConfirm={async () => {
          if (itemToDelete?.id !== undefined) {
            await deleteAdminRequirement(itemToDelete.id);
          }
          setItemToDelete(null);
        }}
        onCancel={() => setItemToDelete(null)}
      />
    </div>
  );
}

function EditOAATSMonthModal({
  module,
  onClose,
}: {
  module: OAATSMonthModule;
  onClose: () => void;
}) {
  const [items, setItems] = useState<OAATSChecklistItem[]>(() => [...module.items]);
  const [newLabel, setNewLabel] = useState('');
  const [newTabDesc, setNewTabDesc] = useState('');

  const addItem = () => {
    const trimmed = newLabel.trim();
    if (!trimmed) return;
    setItems((prev) => [
      ...prev,
      {
        monthValue: module.monthValue,
        sortOrder: prev.length,
        label: trimmed,
        tabDescription: newTabDesc.trim(),
        isChecked: false,
      },
    ]);
    setNewLabel('');
    setNewTabDesc('');
  };

  return (
    <Modal
      isOpen
      title={`Edit ${module.monthName} Entries`}
      onClose={onClose}
      footer={
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="btn-secondary">
            Cancel
          </button>
          <button
            type="button"
            onClick={async () => {
              await saveOAATSMonthItems(module.monthValue, items);
              onClose();
            }}
            className="btn-primary"
          >
            Save
          </button>
        </div>
      }
    >
      <p className="text-xs text-[var(--text-secondary)]">
        Modify or remove existing classes, or add new checklist entries for {module.monthName}.
      </p>

      {/* Add new row */}
      <div className="rounded-xl bg-[var(--bg-card-subtle)] p-3 space-y-2">
        <div className="text-xs font-bold">Add New Class</div>
        <div className="flex items-start gap-2">
          <div className="flex-1 space-y-2">
            <input
              type="text"
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              placeholder="Class title..."
              className="input-field"
            />
            <input
              type="text"
              value={newTabDesc}
              onChange={(e) => setNewTabDesc(e.target.value)}
              placeholder="Tab Description (optional)..."
              className="input-field"
            />
          </div>
          <button
            type="button"
            onClick={addItem}
            disabled={!newLabel.trim()}
            aria-label="Add OAATS item"
            className="btn-primary px-3"
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Existing items */}
      <div className="space-y-2.5">
        {items.length === 0 ? (
          <p className="text-xs text-[var(--text-secondary)] py-2">
            No checklist items for {module.monthName}.
          </p>
        ) : (
          items.map((item, idx) => (
            <div
              key={`${item.id ?? 'new'}-${idx}`}
              className="flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] p-2.5"
            >
              <div className="flex-1 space-y-1.5">
                <input
                  type="text"
                  aria-label={`Class ${idx + 1}`}
                  value={item.label}
                  onChange={(e) =>
                    setItems((prev) =>
                      prev.map((p, i) => (i === idx ? { ...p, label: e.target.value } : p))
                    )
                  }
                  placeholder="Class"
                  className="input-field"
                />
                <input
                  type="text"
                  aria-label={`Tab description ${idx + 1}`}
                  value={item.tabDescription}
                  onChange={(e) =>
                    setItems((prev) =>
                      prev.map((p, i) =>
                        i === idx ? { ...p, tabDescription: e.target.value } : p
                      )
                    )
                  }
                  placeholder="Tab Description (optional)"
                  className="input-field text-xs"
                />
              </div>
              <button
                type="button"
                aria-label="Remove item"
                onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                className="p-2 rounded-lg text-[var(--status-red)] hover:bg-[var(--status-red-bg)] cursor-pointer"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))
        )}
      </div>
    </Modal>
  );
}

function OAATSMonthCard({
  module,
  onEdit,
}: {
  module: OAATSMonthModule;
  onEdit: () => void;
}) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="card-surface p-3.5">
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
        <div>
          <div className="text-sm font-bold text-[var(--text-primary)]">{module.monthName}</div>
          <div className="text-[11px] text-[var(--text-secondary)]">
            {module.items.filter((i) => i.isChecked).length} / {module.items.length} completed
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <StatusBadge
            status={module.isMonthComplete ? 'CURRENT' : 'EXPIRED'}
            label={module.isMonthComplete ? 'COMPLETE' : 'INCOMPLETE'}
          />
          {expanded ? (
            <ChevronUp className="h-4 w-4 text-[var(--text-secondary)]" />
          ) : (
            <ChevronDown className="h-4 w-4 text-[var(--text-secondary)]" />
          )}
        </div>
      </div>

      {expanded && (
        <div className="mt-3 pt-2.5 border-t border-[var(--border-subtle)] space-y-2">
          {module.items.length === 0 ? (
            <p className="text-xs text-[var(--text-secondary)]">
              No checklist items for {module.monthName}.
            </p>
          ) : (
            module.items.map((item) => (
              <label
                key={item.id ?? `${item.monthValue}-${item.sortOrder}`}
                className="flex items-center gap-3 py-1 cursor-pointer select-none"
              >
                <input
                  type="checkbox"
                  checked={item.isChecked}
                  onChange={() => toggleOAATSItem(item)}
                  className="h-4 w-4 accent-[var(--accent-primary)] shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium text-[var(--text-primary)] leading-snug">
                    {item.label}
                  </div>
                  {item.tabDescription && (
                    <div className="text-xs text-[var(--text-secondary)] leading-snug">
                      ({item.tabDescription})
                    </div>
                  )}
                </div>
              </label>
            ))
          )}

          <div className="pt-2 flex justify-end">
            <button type="button" onClick={onEdit} className="btn-secondary text-xs px-3 py-1.5">
              <Edit3 className="h-3.5 w-3.5" />
              Edit Entries
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export function OaatsTab({ modules }: { modules: readonly OAATSMonthModule[] }) {
  const [editingModule, setEditingModule] = useState<OAATSMonthModule | null>(null);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [importPreview, setImportPreview] = useState<OAATSImportPreview | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleImportFile = async (file: File) => {
    setImportError(null);
    try {
      const buf = await file.arrayBuffer();
      const lower = file.name.toLowerCase();
      const { parseOaatsExcel, parseOaatsPdf } = await import('../../importexport/oaatsImporter');
      const preview =
        lower.endsWith('.xlsx') || lower.endsWith('.xlsm') || lower.endsWith('.xls')
          ? parseOaatsExcel(buf)
          : await parseOaatsPdf(buf);

      if (preview.items.length === 0) {
        setImportError(
          'Could not extract any OAATS monthly classes from the selected file. Ensure it includes Month and Class columns/headings.'
        );
        return;
      }
      setImportPreview(preview);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Failed to parse OAATS file.');
    }
  };

  return (
    <div className="p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold">OAATS Fiscal Year Checklist</h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Army FY: October through September (manual reset only)
          </p>
        </div>

        <div className="flex items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xlsm,.pdf"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void handleImportFile(file);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="btn-secondary text-xs px-3 py-1.5"
          >
            <Upload className="h-3.5 w-3.5" />
            Import
          </button>
          <button
            type="button"
            onClick={() => setShowResetConfirm(true)}
            className="btn-secondary text-xs px-3 py-1.5"
          >
            Reset All
          </button>
        </div>
      </div>

      {importError && (
        <div
          role="alert"
          className="rounded-lg bg-[var(--status-red-bg)] text-[var(--status-red)] px-3 py-2 text-xs font-semibold"
        >
          {importError}
        </div>
      )}

      <div className="space-y-2">
        {modules.map((mod) => (
          <OAATSMonthCard
            key={mod.monthValue}
            module={mod}
            onEdit={() => setEditingModule(mod)}
          />
        ))}
      </div>

      {editingModule && (
        <EditOAATSMonthModal module={editingModule} onClose={() => setEditingModule(null)} />
      )}

      <ConfirmationDialog
        isOpen={showResetConfirm}
        title="Reset OAATS Checklist"
        message="Uncheck all OAATS items across all 12 months? Checklist definitions will be preserved."
        confirmText="Reset All"
        isDestructive
        onConfirm={async () => {
          await resetAllOAATSCheckboxes();
          setShowResetConfirm(false);
        }}
        onCancel={() => setShowResetConfirm(false)}
      />

      {/* OAATS Import Preview & Replace Confirmation */}
      <Modal
        isOpen={importPreview !== null}
        title="Confirm OAATS Checklist Replacement"
        onClose={() => setImportPreview(null)}
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setImportPreview(null)}
              className="btn-secondary"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={async () => {
                if (importPreview) {
                  await replaceAllOAATSDefinitions(importPreview.items);
                }
                setImportPreview(null);
              }}
              className="btn-danger"
            >
              Replace Checklist
            </button>
          </div>
        }
      >
        {importPreview && (
          <div className="space-y-3 text-sm">
            <div className="rounded-lg bg-[var(--status-yellow-bg)] text-[var(--status-yellow)] p-3 text-xs font-semibold">
              Warning: Importing will replace all existing OAATS checklist definitions and clear current checkbox completion state.
            </div>
            <div className="rounded-lg bg-[var(--bg-card-subtle)] p-3 text-xs space-y-1">
              <div className="font-bold text-sm text-[var(--text-primary)]">
                {importPreview.items.length} classes extracted across {importPreview.monthsCovered.length} month(s)
              </div>
              <div className="text-[var(--text-secondary)]">
                Months: {importPreview.monthsCovered.map((m) => MONTH_NAMES[m].slice(0, 3)).join(', ')}
              </div>
            </div>
            <div className="max-h-48 overflow-y-auto space-y-1 border border-[var(--border-subtle)] rounded-lg p-2.5 text-xs">
              {importPreview.items.slice(0, 16).map((item, idx) => (
                <div key={idx} className="flex justify-between gap-2">
                  <span className="font-semibold text-[var(--text-primary)] truncate">
                    {MONTH_NAMES[item.monthValue].slice(0, 3)}: {item.label}
                  </span>
                  {item.tabDescription && (
                    <span className="text-[var(--text-secondary)] truncate">
                      ({item.tabDescription})
                    </span>
                  )}
                </div>
              ))}
              {importPreview.items.length > 16 && (
                <div className="text-[var(--text-secondary)] italic pt-1">
                  ...and {importPreview.items.length - 16} more items
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
