import { AlertTriangle, Check, XCircle } from 'lucide-react';
import type { CurrencyStatus } from '../../domain/models/currency';

export type BadgeStatus = CurrencyStatus | 'NEUTRAL';

interface StatusBadgeProps {
  status: BadgeStatus;
  label?: string;
}

const DEFAULT_LABELS: Record<BadgeStatus, string> = {
  CURRENT: 'CURRENT',
  WARNING: 'WARNING',
  EXPIRED: 'EXPIRED',
  NEUTRAL: 'INFO',
};

export function StatusBadge({ status, label }: StatusBadgeProps) {
  const styles =
    status === 'CURRENT'
      ? {
          bg: 'var(--status-green-bg)',
          color: 'var(--status-green)',
          border: 'var(--status-green-border)',
        }
      : status === 'WARNING'
        ? {
            bg: 'var(--status-yellow-bg)',
            color: 'var(--status-yellow)',
            border: 'var(--status-yellow-border)',
          }
        : status === 'NEUTRAL'
          ? {
              bg: 'var(--bg-card-subtle)',
              color: 'var(--text-secondary)',
              border: 'var(--border-subtle)',
            }
          : {
              bg: 'var(--status-red-bg)',
              color: 'var(--status-red)',
              border: 'var(--status-red-border)',
            };

  return (
    <span
      data-status={status}
      className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold tracking-wide whitespace-nowrap border"
      style={{
        backgroundColor: styles.bg,
        color: styles.color,
        borderColor: styles.border,
      }}
    >
      {status === 'CURRENT' ? (
        <Check className="h-3 w-3 shrink-0" aria-hidden="true" />
      ) : status === 'WARNING' ? (
        <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
      ) : status === 'EXPIRED' ? (
        <XCircle className="h-3 w-3 shrink-0" aria-hidden="true" />
      ) : (
        <span
          className="h-2 w-2 rounded-full shrink-0"
          style={{ backgroundColor: styles.color }}
          aria-hidden="true"
        />
      )}
      {label ?? DEFAULT_LABELS[status]}
    </span>
  );
}
