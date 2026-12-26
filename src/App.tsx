import { useEffect, useState } from 'react';
import { ensureDatabaseSeeded, requestPersistentStorage } from './db/seed';
import { useAppSettings, useThemeEffect } from './hooks/useTrackerData';
import { AppShell, type NavTab } from './components/layout/AppShell';
import { SwUpdateBanner } from './components/common/SwUpdateBanner';
import { AcademicsPage } from './pages/AcademicsPage';
import { DashboardPage } from './pages/DashboardPage';
import { FlightLogPage } from './pages/FlightLogPage';
import { SettingsPage } from './pages/SettingsPage';

export function App() {
  const [ready, setReady] = useState(false);
  const [initError, setInitError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [isOffline, setIsOffline] = useState(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );

  const appSettings = useAppSettings();
  const nvgScintillationEnabled = appSettings.nvgScintillationEnabled ?? true;
  useThemeEffect(appSettings.themeMode, nvgScintillationEnabled);

  useEffect(() => {
    let active = true;
    void ensureDatabaseSeeded()
      .then(() => {
        void requestPersistentStorage();
        if (active) setReady(true);
      })
      .catch((err) => {
        if (active) {
          setInitError(err instanceof Error ? err.message : 'Failed to initialize local database.');
        }
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  if (initError) {
    return (
      <div className="min-h-dvh flex items-center justify-center p-6">
        <div className="card-surface max-w-md p-6 space-y-2 text-center">
          <h1 className="text-lg font-bold text-[var(--status-red)]">Local Storage Error</h1>
          <p className="text-sm text-[var(--text-secondary)]">{initError}</p>
        </div>
      </div>
    );
  }

  if (!ready) {
    return (
      <div className="min-h-dvh flex items-center justify-center p-6 text-sm text-[var(--text-secondary)]">
        Initializing local flight database...
      </div>
    );
  }

  return (
    <>
      {appSettings.themeMode === 'NVG' && nvgScintillationEnabled && (
        <div
          data-testid="nvg-scintillation-overlay"
          aria-hidden="true"
          className="nvg-scintillation-overlay"
        />
      )}
      <SwUpdateBanner />
      <AppShell activeTab={activeTab} onSelectTab={setActiveTab} isOffline={isOffline}>
        {activeTab === 'dashboard' && <DashboardPage />}
        {activeTab === 'flightlog' && <FlightLogPage />}
        {activeTab === 'academics' && <AcademicsPage />}
        {activeTab === 'settings' && <SettingsPage />}
      </AppShell>
    </>
  );
}

export default App;
