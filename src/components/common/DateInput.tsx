import { useEffect, useState } from 'react';
import { Calendar, X } from 'lucide-react';
import {
  formatMilitaryDate,
  isValidIsoDate,
  parseFlexibleDate,
} from '../../domain/services/dateUtils';

interface DateInputProps {
  id?: string;
  label: string;
  value: string | null; // YYYY-MM-DD or null
  onChange: (isoDate: string | null) => void;
  allowClear?: boolean;
  placeholder?: string;
  required?: boolean;
}

/**
 * Date input displaying "DD MMM YYYY" that supports BOTH:
 * 1. Direct typed date entry (e.g., "25 OCT 2026", "10/25/2026", "2026-10-25", "20261025")
 * 2. Native calendar date picker via a transparent overlaid <input type="date">
 *    (compatible with iOS Safari, Android Chrome, and desktop browsers).
 */
export function DateInput({
  id,
  label,
  value,
  onChange,
  allowClear = false,
  placeholder = 'DD MMM YYYY',
  required = false,
}: DateInputProps) {
  const [text, setText] = useState<string>(() => (value ? formatMilitaryDate(value) : ''));
  const [invalid, setInvalid] = useState(false);

  useEffect(() => {
    setText(value ? formatMilitaryDate(value) : '');
    setInvalid(false);
  }, [value]);

  const commitTypedValue = (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) {
      if (allowClear) {
        onChange(null);
        setInvalid(false);
      } else {
        setInvalid(required);
      }
      return;
    }

    const parsed = parseFlexibleDate(trimmed);
    if (parsed && isValidIsoDate(parsed)) {
      onChange(parsed);
      setText(formatMilitaryDate(parsed));
      setInvalid(false);
    } else {
      setInvalid(true);
    }
  };

  return (
    <div className="w-full">
      <label
        htmlFor={id}
        className="block text-xs font-semibold text-[var(--text-secondary)] mb-1"
      >
        {label}
      </label>
      <div className="relative flex items-center">
        <input
          id={id}
          type="text"
          value={text}
          placeholder={placeholder}
          onChange={(e) => {
            setText(e.target.value);
            if (invalid) setInvalid(false);
          }}
          onBlur={(e) => commitTypedValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              commitTypedValue(text);
            }
          }}
          className={`input-field pr-16 ${invalid ? '!border-[var(--status-red)]' : ''}`}
          aria-invalid={invalid}
        />

        <div className="absolute right-1.5 flex items-center gap-0.5">
          {allowClear && value && (
            <button
              type="button"
              onClick={() => {
                onChange(null);
                setText('');
                setInvalid(false);
              }}
              aria-label={`Clear ${label}`}
              className="p-1.5 rounded-md text-[var(--text-secondary)] hover:bg-[var(--bg-card-subtle)] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
          <div className="relative rounded-md hover:bg-[var(--bg-card-subtle)] focus-within:ring-2 focus-within:ring-[var(--accent-primary)]">
            <span
              aria-hidden="true"
              className="flex items-center justify-center p-1.5 text-[var(--text-secondary)] pointer-events-none"
            >
              <Calendar className="h-4 w-4" />
            </span>
            <input
              type="date"
              aria-label={`Open calendar for ${label}`}
              value={value ?? ''}
              onClick={(e) => {
                const el = e.currentTarget;
                if (typeof el.showPicker === 'function') {
                  try {
                    el.showPicker();
                  } catch {
                    // iOS Safari / browsers that open the picker directly on tap
                  }
                }
              }}
              onChange={(e) => {
                const val = e.target.value;
                if (val && isValidIsoDate(val)) {
                  onChange(val);
                } else if (!val && allowClear) {
                  onChange(null);
                }
              }}
              className="absolute inset-0 h-full w-full opacity-0 cursor-pointer"
            />
          </div>
        </div>
      </div>
      {invalid && (
        <p className="mt-1 text-xs text-[var(--status-red)]">
          Enter a valid date (e.g., 25 OCT 2026 or 2026-10-25).
        </p>
      )}
    </div>
  );
}
