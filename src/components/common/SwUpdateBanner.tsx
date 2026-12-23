import { RefreshCw, X } from 'lucide-react';
import { useRegisterSW } from 'virtual:pwa-register/react';

/**
 * Non-intrusive Service Worker update prompt.
 * Never auto-reloads while the user is entering or editing flight records.
 */
export function SwUpdateBanner() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW();

  if (!needRefresh) return null;

  return (
    <div
      role="status"
      className="fixed top-3 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-1.5rem)] max-w-md rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3.5 py-2.5 shadow-xl flex items-center justify-between gap-3"
    >
      <div className="text-xs text-[var(--text-primary)]">
        <span className="font-bold">Update available.</span> Refresh when convenient to load the latest version.
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={() => updateServiceWorker(true)}
          className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent-primary)] text-[var(--accent-on-primary)] px-2.5 py-1.5 text-xs font-bold cursor-pointer"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </button>
        <button
          type="button"
          onClick={() => setNeedRefresh(false)}
          aria-label="Dismiss update notification"
          className="rounded-lg p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-card-subtle)] cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
