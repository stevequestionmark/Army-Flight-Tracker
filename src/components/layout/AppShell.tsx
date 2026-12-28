import type { ComponentType, ReactNode } from 'react';
import {
  BookOpen,
  LayoutDashboard,
  Settings,
  WifiOff,
} from 'lucide-react';
import { BlackHawkIcon } from '../common/BlackHawkIcon';

export type NavTab = 'dashboard' | 'flightlog' | 'academics' | 'settings';

interface AppShellProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  isOffline: boolean;
  children: ReactNode;
}

const NAV_ITEMS: ReadonlyArray<{
  id: NavTab;
  label: string;
  icon: ComponentType<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'flightlog', label: 'Flight Log', icon: BlackHawkIcon },
  { id: 'academics', label: 'Academics', icon: BookOpen },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function AppShell({ activeTab, onSelectTab, isOffline, children }: AppShellProps) {
  return (
    <div className="min-h-dvh flex flex-col md:flex-row text-[var(--text-primary)]">
      {/* Desktop Left Navigation Rail */}
      <aside
        aria-label="Primary navigation"
        className="hidden md:flex md:flex-col md:w-56 md:shrink-0 md:fixed md:inset-y-0 md:left-0 border-r border-[var(--border-subtle)] bg-[var(--bg-card)] z-30"
      >
        <div className="px-4 py-5 border-b border-[var(--border-subtle)]">
          <div className="flex items-center gap-2.5">
            <img
              src="./icons/icon-192.png"
              alt=""
              className="h-9 w-9 rounded-lg object-cover shrink-0"
            />
            <div className="min-w-0">
              <div className="text-sm font-extrabold tracking-tight leading-tight text-[var(--text-primary)] truncate">
                Flight Tracker
              </div>
              <div className="text-[11px] font-medium text-[var(--text-secondary)]">
                Army Aviation
              </div>
            </div>
          </div>
        </div>

        <nav className="flex-1 p-2.5 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-[var(--accent-container)] text-[var(--accent-on-container)]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-card-subtle)] hover:text-[var(--text-primary)]'
                }`}
              >
                <span className="w-9 flex items-center justify-center shrink-0">
                  <Icon className="h-5 w-auto" />
                </span>
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-[var(--border-subtle)] text-[11px] text-[var(--text-secondary)] flex items-center justify-between">
          <span>Local-first storage</span>
          {isOffline && (
            <span className="inline-flex items-center gap-1 font-semibold text-[var(--status-yellow)]">
              <WifiOff className="h-3.5 w-3.5" />
              Offline
            </span>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 md:pl-56 pb-20 md:pb-6 pt-safe min-w-0">
        {isOffline && (
          <div className="md:hidden bg-[var(--status-yellow-bg)] text-[var(--status-yellow)] px-4 py-1.5 text-xs font-semibold flex items-center justify-center gap-1.5">
            <WifiOff className="h-3.5 w-3.5" />
            Offline mode — all data saved locally on device
          </div>
        )}
        <div className="max-w-4xl mx-auto w-full">{children}</div>
      </main>

      {/* Mobile Fixed Bottom Navigation Bar */}
      <nav
        aria-label="Bottom navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 border-t border-[var(--border-subtle)] bg-[var(--bg-card)]/95 backdrop-blur-md pb-safe"
      >
        <div className="grid grid-cols-4 h-14">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold cursor-pointer transition-colors ${
                  active
                    ? 'text-[var(--accent-primary)]'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                <span
                  className={`flex items-center justify-center rounded-full px-3 py-1 transition-colors ${
                    active ? 'bg-[var(--accent-container)] text-[var(--accent-on-container)]' : ''
                  }`}
                >
                  <Icon className="h-5 w-auto" />
                </span>
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
