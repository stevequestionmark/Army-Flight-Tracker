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
        }
      : status === 'WARNING'
        ? {
            bg: 'var(--status-yellow-bg)',
            color: 'var(--status-yellow)',
          }
        : status === 'NEUTRAL'
          ? {
              bg: 'var(--bg-card-subtle)',
              color: 'var(--text-secondary)',
            }
          : {
              bg: 'var(--status-red-bg)',
              color: 'var(--status-red)',
            };

  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold tracking-wide whitespace-nowrap"
      style={{ backgroundColor: styles.bg, color: styles.color }}
    >
      <span
        className="h-2 w-2 rounded-full shrink-0"
        style={{ backgroundColor: styles.color }}
        aria-hidden="true"
      />
      {label ?? DEFAULT_LABELS[status]}
    </span>
  );
}
