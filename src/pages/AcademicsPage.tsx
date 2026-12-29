import { useRef, useState } from 'react';
import { useAcademicsData } from '../hooks/useTrackerData';
import { ApartTab, AnnualTab } from '../components/academics/ApartAndAnnualTabs';
import { AdminTab, OaatsTab } from '../components/academics/AdminAndOaatsTabs';

const TABS = [
  { id: 0, label: 'APART' },
  { id: 1, label: 'Annual' },
  { id: 2, label: 'Admin' },
  { id: 3, label: 'OAATS' },
] as const;

export function AcademicsPage() {
  const data = useAcademicsData();
  const [activeIndex, setActiveIndex] = useState(0);
  const touchStartX = useRef<number | null>(null);
  const touchStartY = useRef<number | null>(null);

  if (data.isLoading) {
    return (
      <div className="p-6 text-center text-sm text-[var(--text-secondary)]">
        Loading academics...
      </div>
    );
  }

  return (
    <div
      className="min-h-full"
      onTouchStart={(e) => {
        touchStartX.current = e.touches[0]?.clientX ?? null;
        touchStartY.current = e.touches[0]?.clientY ?? null;
      }}
      onTouchEnd={(e) => {
        if (touchStartX.current === null || touchStartY.current === null) return;
        const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
        const endY = e.changedTouches[0]?.clientY ?? touchStartY.current;
        const dx = endX - touchStartX.current;
        const dy = endY - touchStartY.current;
        touchStartX.current = null;
        touchStartY.current = null;
        // Trigger swipe only for intentional horizontal swipe
        if (Math.abs(dx) > 64 && Math.abs(dx) > Math.abs(dy) * 1.5) {
          if (dx < 0 && activeIndex < TABS.length - 1) setActiveIndex(activeIndex + 1);
          if (dx > 0 && activeIndex > 0) setActiveIndex(activeIndex - 1);
        }
      }}
    >
      {/* Top 4-tab bar — all 4 labels always visible */}
      <div
        role="tablist"
        aria-label="Academics sections"
        className="sticky top-0 z-20 grid grid-cols-4 border-b border-[var(--border-subtle)] bg-[var(--bg-card)]/95 backdrop-blur-md"
      >
        {TABS.map((tab) => {
          const selected = activeIndex === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setActiveIndex(tab.id)}
              className={`py-3 px-1 text-xs sm:text-sm font-bold text-center border-b-2 transition-colors cursor-pointer truncate ${
                selected
                  ? 'border-[var(--accent-primary)] text-[var(--accent-primary)]'
                  : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {activeIndex === 0 && <ApartTab items={data.apartItems} />}
      {activeIndex === 1 && (
        <AnnualTab
          items={data.annualItems}
          cbatoState={data.cbatoState}
          warningThresholdDays={data.warningThresholdDays}
        />
      )}
      {activeIndex === 2 && <AdminTab items={data.adminRequirements} />}
      {activeIndex === 3 && <OaatsTab modules={data.oaatsModules} />}
    </div>
  );
}
