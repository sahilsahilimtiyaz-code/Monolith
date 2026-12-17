import { CheckCircle2, Flame, ScrollText, ShieldAlert, Sparkles } from 'lucide-react';
import type { CSSProperties } from 'react';
import type { FocusAnalytics, FocusSession } from '../types/monolith';
import { formatDurationLabel } from '../utils/focusMath';
import { soundEngine } from '../audio/soundEngine';

interface StatsViewProps {
  sessions: FocusSession[];
  analytics: FocusAnalytics;
  demoStatsEnabled: boolean;
  soundFxEnabled: boolean;
  onOpenReceipt: (session: FocusSession) => void;
  onOpenSettings: () => void;
  onGoToFocus: () => void;
}

function getHeatmapCellStyle(level: 0 | 1 | 2 | 3 | 4): CSSProperties {
  if (level === 0) {
    return {
      backgroundColor: 'var(--m-elevated)',
      borderColor: 'var(--m-border)',
    };
  }
  const bgAlphas: Record<1 | 2 | 3 | 4, string> = {
    1: '0.22',
    2: '0.45',
    3: '0.72',
    4: '0.96',
  };
  const borderAlphas: Record<1 | 2 | 3 | 4, string> = {
    1: '0.25',
    2: '0.35',
    3: '0.50',
    4: '0.75',
  };
  return {
    backgroundColor: `rgba(var(--m-accent-rgb), ${bgAlphas[level]})`,
    borderColor: `rgba(var(--m-accent-rgb), ${borderAlphas[level]})`,
  };
}

const DAY_LABELS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

export function StatsView({
  sessions,
  analytics,
  demoStatsEnabled,
  soundFxEnabled,
  onOpenReceipt,
  onOpenSettings,
  onGoToFocus,
}: StatsViewProps) {
  const isEmpty = sessions.length === 0;

  return (
    <div className="monolith-view-enter mx-auto w-full max-w-5xl space-y-6">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-[var(--m-text)]">
            Focus Analytics
          </h1>
          <p className="mt-0.5 text-xs text-[var(--m-text-secondary)]">
            Stored locally on this device
            {demoStatsEnabled ? ' · Demo dataset active' : ''}
          </p>
        </div>

        {!isEmpty && sessions[0] && (
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiSound('tap', soundFxEnabled);
              onOpenReceipt(sessions[0]);
            }}
            style={{
              borderColor: 'rgba(var(--m-accent-rgb), 0.45)',
              backgroundColor: 'rgba(var(--m-accent-rgb), 0.12)',
              color: 'var(--m-accent-text)',
            }}
            className="flex min-h-[44px] items-center gap-2 rounded-xl border px-4 py-2 text-xs font-semibold transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--m-accent)] whitespace-nowrap shrink-0"
          >
            <ScrollText className="h-4 w-4" />
            <span>Latest Focus Receipt</span>
          </button>
        )}
      </div>

      {/* 4 Key Metrics Grid */}
      <section className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <div className="glass-card rounded-2xl p-4 sm:p-5">
          <p className="text-xs font-medium text-[var(--m-text-secondary)]">Focus Score</p>
          <p
            data-testid="stat-focus-score"
            className="mt-2 font-mono text-3xl font-semibold tabular-nums text-[var(--m-accent-text)]"
          >
            {analytics.focusScore}
            <span className="text-sm font-normal text-[var(--m-text-muted)]">/100</span>
          </p>
          <p className="mt-1 truncate text-xs text-[var(--m-text-muted)]">Unbroken ratio</p>
        </div>

        <div className="glass-card rounded-2xl p-4 sm:p-5">
          <p className="text-xs font-medium text-[var(--m-text-secondary)]">Total Focus Hours</p>
          <p
            data-testid="stat-total-hours"
            className="mt-2 font-mono text-3xl font-semibold tabular-nums text-[var(--m-text)]"
          >
            {analytics.totalHours}
            <span className="text-sm font-normal text-[var(--m-text-muted)]">h</span>
          </p>
          <p className="mt-1 truncate font-mono text-xs tabular-nums text-[var(--m-text-muted)]">
            {analytics.totalMinutes.toLocaleString()} mins logged
          </p>
        </div>

        <div className="glass-card rounded-2xl p-4 sm:p-5">
          <p className="text-xs font-medium text-[var(--m-text-secondary)]">Current Daily Streak</p>
          <p
            data-testid="stat-current-streak"
            className="mt-2 flex items-baseline gap-1.5 font-mono text-3xl font-semibold tabular-nums text-[var(--m-text)]"
          >
            <span>{analytics.currentStreak}</span>
            <span className="text-sm font-normal text-[var(--m-text-muted)]">
              {analytics.currentStreak === 1 ? 'day' : 'days'}
            </span>
          </p>
          <p className="mt-1 flex items-center gap-1 truncate text-xs text-[var(--m-text-muted)]">
            <Flame className="h-3.5 w-3.5 shrink-0 text-[var(--m-accent-text)]" />
            <span>Active daily streak</span>
          </p>
        </div>

        <div className="glass-card rounded-2xl p-4 sm:p-5">
          <p className="text-xs font-medium text-[var(--m-text-secondary)]">Unbroken Sessions</p>
          <p
            data-testid="stat-unbroken-count"
            className="mt-2 font-mono text-3xl font-semibold tabular-nums text-[var(--m-success-text)]"
          >
            {analytics.unbrokenCount}
          </p>
          <p className="mt-1 truncate font-mono text-xs tabular-nums text-[var(--m-text-muted)]">
            {analytics.breachedCount} breached · {analytics.totalSessions} total
          </p>
        </div>
      </section>

      {/* Empty State Banner if zero sessions */}
      {isEmpty ? (
        <section className="glass-card flex flex-col items-center rounded-3xl px-6 py-12 text-center">
          <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--m-border)] bg-[var(--m-elevated)] text-[var(--m-accent-text)]">
            <Sparkles className="h-5 w-5" />
          </div>
          <h2 className="text-base font-semibold text-[var(--m-text)]">No focus sessions yet</h2>
          <p className="mt-2 max-w-md text-sm text-[var(--m-text-secondary)]">
            Complete your first lock-in session to populate your Focus Score, 12-week heatmap, and shareable 9:16 Focus Receipts.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiSound('tap', soundFxEnabled);
                onGoToFocus();
              }}
              className="flex min-h-[44px] items-center justify-center rounded-xl bg-[var(--m-accent)] px-5 py-2.5 text-xs font-semibold text-[var(--m-accent-contrast)] transition-colors hover:bg-[var(--m-accent-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--m-accent)]"
            >
              Start First Session
            </button>
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiSound('tap', soundFxEnabled);
                onOpenSettings();
              }}
              className="flex min-h-[44px] items-center justify-center rounded-xl border border-[var(--m-border)] bg-[var(--m-elevated)] px-4 py-2.5 text-xs font-medium text-[var(--m-text)] transition-colors hover:bg-[var(--m-elevated-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--m-accent)]"
            >
              Open Settings (Demo Stats)
            </button>
          </div>
        </section>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
          {/* 12-Week Focus Intensity Heatmap */}
          <section className="glass-card rounded-3xl p-5 sm:p-6 lg:col-span-5">
            <div className="mb-4 flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[var(--m-text)] whitespace-nowrap">
                12-Week Intensity
              </h2>
              <div className="flex items-center gap-1.5 text-[11px] text-[var(--m-text-muted)]">
                <span>Less</span>
                {([0, 1, 2, 3, 4] as const).map((lvl) => (
                  <span
                    key={lvl}
                    style={getHeatmapCellStyle(lvl)}
                    className="h-2.5 w-2.5 rounded-[3px] border"
                  />
                ))}
                <span>More</span>
              </div>
            </div>

            <div className="overflow-x-auto pb-1">
              <div
                data-testid="focus-heatmap"
                className="inline-flex min-w-full items-start justify-between gap-2"
              >
                {/* Day-of-week column */}
                <div className="grid grid-rows-7 gap-1.5 pt-0.5 font-mono text-[10px] text-[var(--m-text-muted)]">
                  {DAY_LABELS.map((d, idx) => (
                    <span
                      key={idx}
                      className="flex h-4 w-3 items-center justify-center"
                    >
                      {idx % 2 === 1 ? d : ''}
                    </span>
                  ))}
                </div>

                {/* 12 Week columns */}
                <div className="grid flex-1 grid-cols-12 gap-1.5">
                  {analytics.heatmapWeeks.map((week, wIdx) => (
                    <div key={wIdx} className="grid grid-rows-7 gap-1.5">
                      {week.map((cell) => (
                        <div
                          key={cell.dateKey}
                          title={
                            cell.isFuture
                              ? cell.dateKey
                              : `${cell.dateKey}: ${cell.minutes}m (${cell.sessions} sessions)`
                          }
                          style={
                            cell.isFuture
                              ? { backgroundColor: 'transparent', borderColor: 'transparent' }
                              : getHeatmapCellStyle(cell.level)
                          }
                          className={`aspect-square w-full min-w-[14px] rounded-[4px] border transition-colors ${
                            cell.isToday ? 'ring-1 ring-[var(--m-text)]/50' : ''
                          }`}
                        />
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* Session Log */}
          <section className="glass-card rounded-3xl p-6 lg:col-span-7">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[var(--m-text)]">Session Log</h2>
              <span className="font-mono text-xs tabular-nums text-[var(--m-text-muted)]">
                {sessions.length} recorded
              </span>
            </div>

            <ul className="divide-y divide-[var(--m-border)]">
              {sessions.slice(0, 25).map((s) => {
                const isUnbroken = s.status === 'UNBROKEN';
                const timeStr = new Date(s.endedAt).toLocaleDateString('en-US', {
                  month: 'short',
                  day: 'numeric',
                });
                return (
                  <li
                    key={s.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3.5 first:pt-1 last:pb-1"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-[var(--m-text)]">
                        {s.goal}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[var(--m-text-muted)]">
                        <span>{timeStr}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums text-[var(--m-text-secondary)]">
                          {formatDurationLabel(s.actualDurationSec)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span
                          className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold"
                          style={{
                            color: isUnbroken ? 'var(--m-success-text)' : 'var(--m-danger-text)',
                          }}
                        >
                          {isUnbroken ? (
                            <CheckCircle2 className="h-3 w-3" />
                          ) : (
                            <ShieldAlert className="h-3 w-3" />
                          )}
                          <span>{s.status}</span>
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playUiSound('tap', soundFxEnabled);
                        onOpenReceipt(s);
                      }}
                      aria-label={`Generate Focus Receipt for ${s.goal}`}
                      className="flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--m-border)] bg-[var(--m-elevated)] px-3 py-1.5 text-xs font-medium text-[var(--m-text-secondary)] transition-colors hover:bg-[var(--m-elevated-hover)] hover:text-[var(--m-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--m-accent)] whitespace-nowrap shrink-0"
                    >
                      <ScrollText className="h-3.5 w-3.5" />
                      <span>Receipt</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
      )}
    </div>
  );
}
