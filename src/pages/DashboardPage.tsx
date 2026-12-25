import { isAH64Aircraft } from '../domain/models/aircraft';
import {
  formatHours,
  getMissionDisplayName,
} from '../domain/models/aviation';
import type { CurrencyEvaluation } from '../domain/models/currency';
import { formatMilitaryDate } from '../domain/services/dateUtils';
import { useDashboardData } from '../hooks/useTrackerData';
import { updateAppSettings } from '../repositories/settingsRepository';
import { StatusBadge } from '../components/common/StatusBadge';

interface RequirementRowProps {
  label: string;
  current: number;
  required: number;
  isMet: boolean;
  subLabel?: string;
}

/**
 * Clean requirement row showing label, current value, and required value.
 * Intentionally avoids per-row completion bubbles and per-row progress bars per Section 9.
 */
function RequirementRow({ label, current, required, isMet, subLabel }: RequirementRowProps) {
  return (
    <div className="py-2 first:pt-0 last:pb-0 flex items-baseline justify-between gap-3">
      <div className="min-w-0">
        <div className="text-sm font-medium text-[var(--text-primary)]">{label}</div>
        {subLabel && (
          <div className="text-xs text-[var(--text-secondary)] mt-0.5">{subLabel}</div>
        )}
      </div>
      <div
        className="text-sm font-bold tabular-nums shrink-0"
        style={{ color: isMet ? 'var(--status-green)' : 'var(--text-primary)' }}
      >
        {formatHours(current)} / {formatHours(required)} hrs
      </div>
    </div>
  );
}

function CurrencyCard({ evaluation }: { evaluation: CurrencyEvaluation }) {
  const { definition, status, lastQualifyingDate, daysRemaining, daysElapsed, qualifyingProgress } =
    evaluation;

  const lastDateStr = lastQualifyingDate ? formatMilitaryDate(lastQualifyingDate) : 'None recorded';

  const progressText =
    definition.ruleType === 'HOUR_BASED'
      ? `${formatHours(qualifyingProgress)} / ${formatHours(definition.minimumHours)} hrs in ${definition.lookbackDays}d`
      : definition.ruleType === 'ITERATION_BASED'
        ? `${qualifyingProgress} / ${definition.minimumIterations} iter in ${definition.lookbackDays}d`
        : `${definition.lookbackDays}-day lookback`;

  const statusDetail =
    status === 'CURRENT'
      ? `${daysRemaining} days remaining · ${progressText}`
      : status === 'WARNING'
        ? `${daysRemaining} ${daysRemaining === 1 ? 'day' : 'days'} remaining (Due soon) · ${progressText}`
        : lastQualifyingDate
          ? `${daysElapsed} days since last activity · ${progressText}`
          : `No qualifying activity · ${progressText}`;

  return (
    <div className="card-surface p-3.5 flex items-center justify-between gap-3">
      <div className="min-w-0">
        <div className="text-sm font-bold text-[var(--text-primary)] truncate">
          {definition.name}
        </div>
        <div className="text-xs text-[var(--text-secondary)] mt-0.5">
          Last qualifying: <span className="font-medium">{lastDateStr}</span>
        </div>
        <div className="text-[11px] text-[var(--text-secondary)] mt-0.5">{statusDetail}</div>
      </div>
      <StatusBadge status={status} />
    </div>
  );
}

function SummaryRow({ label, hours }: { label: string; hours: number }) {
  return (
    <div className="flex items-center justify-between rounded-lg bg-[var(--bg-card-subtle)] px-3.5 py-2.5">
      <span className="text-sm font-medium text-[var(--text-primary)]">{label}</span>
      <span className="text-sm font-bold tabular-nums text-[var(--accent-primary)]">
        {formatHours(hours)} hrs
      </span>
    </div>
  );
}

export function DashboardPage() {
  const data = useDashboardData();

  if (data.isLoading) {
    return (
      <div className="p-6 text-center text-sm text-[var(--text-secondary)]">
        Loading dashboard...
      </div>
    );
  }

  const {
    appSettings,
    semiannualProgress,
    annualProgress,
    ah64SimProgress,
    currencyEvaluations,
    grandTotals,
    dutyMissionTotals,
  } = data;

  const isAH64 = isAH64Aircraft(appSettings.defaultAircraft);
  const hasConfiguredSemiannual =
    semiannualProgress.requiredTotalHours > 0 ||
    (!semiannualProgress.isNightAnnual && semiannualProgress.requiredNightHours > 0) ||
    semiannualProgress.requiredNvgHours > 0 ||
    semiannualProgress.requiredHWxHours > 0 ||
    semiannualProgress.requiredWxHours > 0 ||
    semiannualProgress.requiredHoodHours > 0 ||
    (isAH64 &&
      (semiannualProgress.requiredFrontSeatFlightHours > 0 ||
        semiannualProgress.requiredBackSeatFlightHours > 0));
  const summaryTab = appSettings.grandTotalScope;
  const semiStart = formatMilitaryDate(semiannualProgress.semiannualPeriod.startDate);
  const semiEnd = formatMilitaryDate(semiannualProgress.semiannualPeriod.endDate);

  const simCreditNote =
    semiannualProgress.eligibleSimHours > 0
      ? `Flight: ${formatHours(semiannualProgress.aircraftHours)} hrs + Sim credit: ${formatHours(semiannualProgress.simCreditHours)} hrs (of ${formatHours(semiannualProgress.eligibleSimHours)} hrs logged, max 12.0)`
      : `Flight: ${formatHours(semiannualProgress.aircraftHours)} hrs + Sim credit: 0.0 hrs (max 12.0)`;

  return (
    <div className="p-4 space-y-4">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-extrabold tracking-tight">Dashboard</h1>
          <p className="text-xs text-[var(--text-secondary)]">
            {appSettings.defaultAircraft} · Active Semiannual: {semiStart} – {semiEnd}
          </p>
        </div>
      </header>

      {/* Semiannual Requirements Card */}
      <section aria-label="Semiannual Requirements" className="card-surface p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold">Semiannual Requirements</h2>
            <p className="text-xs text-[var(--text-secondary)]">
              {semiStart} – {semiEnd}
            </p>
          </div>
          {hasConfiguredSemiannual ? (
            <StatusBadge
              status={semiannualProgress.isAllSemiannualMet ? 'CURRENT' : 'WARNING'}
              label={semiannualProgress.isAllSemiannualMet ? 'MET' : 'IN PROGRESS'}
            />
          ) : (
            <StatusBadge status="NEUTRAL" label="NOT CONFIGURED" />
          )}
        </div>

        {!hasConfiguredSemiannual ? (
          <div className="space-y-1.5 text-xs text-[var(--text-secondary)]">
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="font-medium text-[var(--text-primary)]">
                Period Hours Logged
              </span>
              <span className="font-bold tabular-nums text-[var(--text-primary)]">
                {formatHours(semiannualProgress.totalCreditedHours)} hrs
              </span>
            </div>
            <p>{simCreditNote}</p>
            <p>
              No semiannual requirements are configured for {appSettings.defaultAircraft}. Configure custom minimums in Settings if desired.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[var(--border-subtle)]">
            {semiannualProgress.requiredTotalHours > 0 && (
              <RequirementRow
                label="Total Semiannual Hours"
                current={semiannualProgress.totalCreditedHours}
                required={semiannualProgress.requiredTotalHours}
                isMet={semiannualProgress.isTotalHoursMet}
                subLabel={simCreditNote}
              />
            )}

            {!semiannualProgress.isNightAnnual && semiannualProgress.requiredNightHours > 0 && (
              <RequirementRow
                label="Night Hours"
                current={semiannualProgress.nightHours}
                required={semiannualProgress.requiredNightHours}
                isMet={semiannualProgress.isNightMet}
              />
            )}

            {semiannualProgress.requiredNvgHours > 0 && (
              <RequirementRow
                label="NVG Hours"
                current={semiannualProgress.nvgHours}
                required={semiannualProgress.requiredNvgHours}
                isMet={semiannualProgress.isNvgMet}
              />
            )}

            {semiannualProgress.requiredHWxHours > 0 && (
              <RequirementRow
                label={`H/Wx Hours (H: ${formatHours(semiannualProgress.hoodHours)} | Wx: ${formatHours(semiannualProgress.wxHours)})`}
                current={semiannualProgress.hWxHours}
                required={semiannualProgress.requiredHWxHours}
                isMet={semiannualProgress.isHWxMet}
              />
            )}

            {semiannualProgress.requiredWxHours > 0 && (
              <RequirementRow
                label="Weather (Wx) Hours"
                current={semiannualProgress.wxHours}
                required={semiannualProgress.requiredWxHours}
                isMet={semiannualProgress.isWxMet}
              />
            )}

            {semiannualProgress.requiredHoodHours > 0 && (
              <RequirementRow
                label="Hood Hours"
                current={semiannualProgress.hoodHours}
                required={semiannualProgress.requiredHoodHours}
                isMet={semiannualProgress.isHoodMet}
              />
            )}

            {isAH64 && (
              <>
                {semiannualProgress.requiredFrontSeatFlightHours > 0 && (
                  <RequirementRow
                    label="AH-64 Front Seat Flight"
                    current={semiannualProgress.frontSeatFlightHours}
                    required={semiannualProgress.requiredFrontSeatFlightHours}
                    isMet={semiannualProgress.isFrontSeatFlightMet}
                  />
                )}
                {semiannualProgress.requiredBackSeatFlightHours > 0 && (
                  <RequirementRow
                    label="AH-64 Back Seat Flight"
                    current={semiannualProgress.backSeatFlightHours}
                    required={semiannualProgress.requiredBackSeatFlightHours}
                    isMet={semiannualProgress.isBackSeatFlightMet}
                  />
                )}
              </>
            )}
          </div>
        )}
      </section>

      {/* AH-64 Semiannual Simulator Card (strictly separate from Annual Night) */}
      {ah64SimProgress && (
        <section aria-label="AH-64 Semiannual Simulator" className="card-surface p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold">AH-64 Semiannual Simulator</h2>
              <p className="text-xs text-[var(--text-secondary)]">
                {formatMilitaryDate(ah64SimProgress.period.startDate)} –{' '}
                {formatMilitaryDate(ah64SimProgress.period.endDate)}
              </p>
            </div>
            <StatusBadge
              status={ah64SimProgress.isAllSimMet ? 'CURRENT' : 'WARNING'}
              label={ah64SimProgress.isAllSimMet ? 'MET' : 'INCOMPLETE'}
            />
          </div>

          <div className="divide-y divide-[var(--border-subtle)]">
            {ah64SimProgress.requiredTotalSimHours > 0 && (
              <RequirementRow
                label="Total Simulator Time"
                current={ah64SimProgress.totalSimHours}
                required={ah64SimProgress.requiredTotalSimHours}
                isMet={ah64SimProgress.isTotalSimMet}
              />
            )}
            {ah64SimProgress.requiredFrontSeatSimHours > 0 && (
              <RequirementRow
                label={`Front Seat Simulator (min ${formatHours(ah64SimProgress.requiredFrontSeatSimHours)}h)`}
                current={ah64SimProgress.frontSeatSimHours}
                required={ah64SimProgress.requiredFrontSeatSimHours}
                isMet={ah64SimProgress.isFrontSeatSimMet}
              />
            )}
            {ah64SimProgress.requiredBackSeatSimHours > 0 && (
              <RequirementRow
                label={`Back Seat Simulator (min ${formatHours(ah64SimProgress.requiredBackSeatSimHours)}h)`}
                current={ah64SimProgress.backSeatSimHours}
                required={ah64SimProgress.requiredBackSeatSimHours}
                isMet={ah64SimProgress.isBackSeatSimMet}
              />
            )}
          </div>
        </section>
      )}

      {/* Annual Requirements Card (Annual Night and/or Annual Simulator, evaluated independently) */}
      {annualProgress && (
        <section aria-label="Annual Requirements" className="card-surface p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold">
                {annualProgress.hasAnnualNight ? 'Annual Requirements' : 'Annual Simulator Requirement'}
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                {formatMilitaryDate(annualProgress.period.startDate)} –{' '}
                {formatMilitaryDate(annualProgress.period.endDate)}
              </p>
            </div>
            <StatusBadge
              status={annualProgress.isAllAnnualMet ? 'CURRENT' : 'WARNING'}
              label={annualProgress.isAllAnnualMet ? 'MET' : 'INCOMPLETE'}
            />
          </div>

          <div className="divide-y divide-[var(--border-subtle)]">
            {annualProgress.hasAnnualNight && (
              <RequirementRow
                label="Night Hours (Annual)"
                current={annualProgress.annualNightHours}
                required={annualProgress.requiredAnnualNightHours}
                isMet={annualProgress.isAnnualNightMet}
              />
            )}

            {annualProgress.hasAnnualSim && (
              <RequirementRow
                label="Total Simulator Time (Annual)"
                current={annualProgress.annualSimHours}
                required={annualProgress.requiredAnnualSimHours}
                isMet={annualProgress.isAnnualSimMet}
              />
            )}
          </div>
        </section>
      )}

      {/* Flight Currencies Section */}
      <section aria-label="Flight Currencies" className="space-y-2.5">
        <h2 className="text-base font-bold px-0.5">Flight Currencies</h2>
        {currencyEvaluations.length === 0 ? (
          <div className="card-surface p-4 text-sm text-[var(--text-secondary)]">
            No currency cards enabled. Enable or add currencies in Settings.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {currencyEvaluations.map((ev) => (
              <CurrencyCard key={ev.definition.id ?? ev.definition.name} evaluation={ev} />
            ))}
          </div>
        )}
      </section>

      {/* Flight Hours Summary Card */}
      <section aria-label="Flight Hours Summary" className="card-surface p-4 space-y-3">
        <h2 className="text-base font-bold">Flight Hours Summary</h2>

        <div
          role="tablist"
          aria-label="Flight hours summary view"
          className="grid grid-cols-2 rounded-xl bg-[var(--bg-card-subtle)] p-1 gap-1"
        >
          {(
            [
              { id: 'ALL_TIME', label: 'All-Time' },
              { id: 'DUTY_MISSION', label: 'Duty / Mission' },
            ] as const
          ).map((tab) => {
            const selected = summaryTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => void updateAppSettings({ grandTotalScope: tab.id })}
                className={`rounded-lg py-2 text-xs font-bold transition-colors cursor-pointer ${
                  selected
                    ? 'bg-[var(--bg-card)] text-[var(--accent-primary)] shadow-sm'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {summaryTab === 'ALL_TIME' ? (
          <div className="space-y-1.5">
            <SummaryRow label="Total Time" hours={grandTotals.totalHours} />
            <SummaryRow
              label={grandTotals.seriesAircraftLabel}
              hours={grandTotals.seriesAircraftHours}
            />
            <hr className="border-[var(--border-subtle)] my-2" />
            <SummaryRow label="Day" hours={grandTotals.dayHours} />
            <SummaryRow label="Night" hours={grandTotals.nightHours} />
            <SummaryRow label="NVG" hours={grandTotals.nvgHours} />
            <SummaryRow label="Wx" hours={grandTotals.wxHours} />
            <SummaryRow label="Hood" hours={grandTotals.hoodHours} />
            {isAH64 && <SummaryRow label="NVS" hours={grandTotals.nvsHours} />}
          </div>
        ) : (
          <div className="space-y-3">
            {dutyMissionTotals.dutyTotals.length === 0 &&
            dutyMissionTotals.missionTotals.length === 0 ? (
              <p className="text-sm text-[var(--text-secondary)]">
                No duty or mission hours logged yet.
              </p>
            ) : (
              <>
                {dutyMissionTotals.dutyTotals.length > 0 && (
                  <div className="space-y-1.5">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--accent-primary)]">
                      Duty Positions
                    </h3>
                    {dutyMissionTotals.dutyTotals.map((item) => (
                      <SummaryRow key={item.code} label={item.label} hours={item.hours} />
                    ))}
                  </div>
                )}

                {dutyMissionTotals.dutyTotals.length > 0 &&
                  dutyMissionTotals.missionTotals.length > 0 && (
                    <hr className="border-[var(--border-subtle)]" />
                  )}

                {dutyMissionTotals.missionTotals.length > 0 && (
                  <div className="space-y-1.5">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--accent-primary)]">
                      Mission Symbols
                    </h3>
                    {dutyMissionTotals.missionTotals.map((item) => (
                      <SummaryRow
                        key={item.code}
                        label={getMissionDisplayName(item.code)}
                        hours={item.hours}
                      />
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
