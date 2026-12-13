import { useState } from 'react';
import { Clock, Flame } from 'lucide-react';
import { DailyHistoryEntry, UnifiedTaskView } from '../types/tracker';
import { formatReadableDate, getRecentDateKeys } from '../utils/date';
import { formatShortHoursMinutes } from '../utils/storage';

interface DashboardOverviewProps {
  todayKey: string;
  tasks: UnifiedTaskView[];
  historyByDate: Record<string, DailyHistoryEntry>;
  streak: { current: number; best: number };
  todayFocusSeconds: number;
  activeTimerTaskTitle?: string;
  privacyBlur?: boolean;
}

export function DashboardOverview({
  todayKey,
  tasks,
  historyByDate,
  streak,
  todayFocusSeconds,
  activeTimerTaskTitle,
  privacyBlur = false,
}: DashboardOverviewProps) {
  const [chartSpan, setChartSpan] = useState<7 | 14>(7);
  const [chartMetric, setChartMetric] = useState<'tasks' | 'time'>('tasks');
  const [hoveredDateKey, setHoveredDateKey] = useState<string | null>(null);

  const total = tasks.length;
  const completed = tasks.filter((t) => t.status === 'completed').length;
  const alternative = tasks.filter((t) => t.status === 'alternative').length;
  const active = tasks.filter((t) => t.status === 'active').length;
  const skipped = tasks.filter((t) => t.status === 'skipped').length;
  const clientDeferred = tasks.filter((t) => t.status === 'client_deferred').length;
  const justifiedOrDeferred = skipped + clientDeferred;

  const taskSecondsSum = tasks.reduce((sum, t) => sum + (t.timeSpentSeconds ?? 0), 0);
  const totalTrackedTodaySeconds = Math.max(taskSecondsSum, todayFocusSeconds);

  const effectiveDenominator = Math.max(0, total - clientDeferred);
  const positiveDone = completed + alternative;
  const adjustedRate =
    effectiveDenominator > 0
      ? Math.round((positiveDone / effectiveDenominator) * 100)
      : total > 0 && clientDeferred === total
      ? 100
      : 0;

  const highPriorityActive = tasks.filter(
    (t) => t.priority === 'high' && t.status === 'active'
  ).length;

  // Donut Chart geometry
  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  const segments =
    total > 0
      ? [
          { key: 'completed', value: completed, color: '#16A34A' },
          { key: 'alternative', value: alternative, color: '#06B6D4' },
          { key: 'active', value: active, color: '#0D8EFF' },
          { key: 'justified', value: justifiedOrDeferred, color: '#DC2626' },
        ].filter((s) => s.value > 0)
      : [];

  let cumulativeOffset = 0;

  // Bar Chart data
  const recentKeys = getRecentDateKeys(chartSpan, todayKey);
  const maxBarValue = Math.max(
    1,
    ...recentKeys.map((k) => {
      const entry = historyByDate[k];
      if (!entry) return 0;
      if (chartMetric === 'time') {
        const secs = k === todayKey ? totalTrackedTodaySeconds : entry.focusSeconds ?? 0;
        return Math.ceil(secs / 60);
      }
      return entry.totalCount;
    })
  );

  return (
    <div className="space-y-5">
      {/* 5-Column KPI Strip */}
      <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 xl:grid-cols-5">
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Tasks</p>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-50">
            {total}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-mono tabular-nums">{highPriorityActive}</span> high priority active
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Completed</p>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
            {completed}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-mono tabular-nums">{adjustedRate}%</span> adjusted rate
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Alternative Done
          </p>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-cyan-600 dark:text-cyan-400">
            {alternative}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Substituted tasks
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Justified / Adjusted
          </p>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-amber-600 dark:text-amber-400">
            {justifiedOrDeferred}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {clientDeferred > 0 ? `${clientDeferred} client-deferred` : 'With valid reason'}
          </p>
        </div>

        <div className="col-span-2 sm:col-span-1 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Time Tracked
            </p>
            <Clock
              className={`h-3.5 w-3.5 ${
                activeTimerTaskTitle ? 'text-[#0D8EFF]' : 'text-slate-400'
              }`}
              aria-hidden="true"
            />
          </div>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-50">
            {formatShortHoursMinutes(totalTrackedTodaySeconds)}
          </p>
          <p className="mt-1 truncate text-xs text-slate-500 dark:text-slate-400">
            {activeTimerTaskTitle ? (
              <span className="font-medium text-[#0D8EFF]">
                Active:{' '}
                <span className={privacyBlur ? 'blur-[4px] select-none' : ''}>
                  {activeTimerTaskTitle}
                </span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1">
                <Flame className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
                <span className="font-mono tabular-nums">{streak.current}d</span> streak
              </span>
            )}
          </p>
        </div>
      </div>

      {/* 2-Column Chart Analytics Row */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Donut Chart Card */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <h2 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                Task Status Overview
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                <span className="font-mono font-semibold tabular-nums text-slate-800 dark:text-slate-200">
                  {adjustedRate}%
                </span>{' '}
                completion rate
              </p>
            </div>
            {clientDeferred > 0 && (
              <span className="text-xs font-medium text-sky-700 dark:text-sky-400">
                Client-adjusted
              </span>
            )}
          </div>

          <div className="mt-5 flex items-center justify-center">
            <div className="relative flex h-40 w-40 items-center justify-center">
              <svg viewBox="0 0 144 144" className="h-full w-full -rotate-90">
                <circle
                  cx="72"
                  cy="72"
                  r={radius}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="16"
                  className="text-slate-100 dark:text-slate-800"
                />
                {segments.map((seg) => {
                  const pct = seg.value / total;
                  const dashLength = Math.max(0, pct * circumference - 3);
                  const dashArray = `${dashLength} ${circumference}`;
                  const dashOffset = -cumulativeOffset;
                  cumulativeOffset += pct * circumference;

                  return (
                    <circle
                      key={seg.key}
                      cx="72"
                      cy="72"
                      r={radius}
                      fill="none"
                      stroke={seg.color}
                      strokeWidth="16"
                      strokeLinecap="round"
                      strokeDasharray={dashArray}
                      strokeDashoffset={dashOffset}
                      className="transition-all duration-300"
                    />
                  );
                })}
              </svg>

              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-50">
                  {total}
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {total === 1 ? 'Task' : 'Tasks'}
                </span>
              </div>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-4 gap-2 border-t border-slate-100 pt-4 text-center dark:border-slate-800">
            <div>
              <p className="font-mono text-sm font-bold tabular-nums text-[#0D8EFF]">{active}</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Active</p>
            </div>
            <div>
              <p className="font-mono text-sm font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                {completed}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Done</p>
            </div>
            <div>
              <p className="font-mono text-sm font-bold tabular-nums text-cyan-600 dark:text-cyan-400">
                {alternative}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Alternative</p>
            </div>
            <div>
              <p className="font-mono text-sm font-bold tabular-nums text-red-600 dark:text-red-400">
                {justifiedOrDeferred}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Justified</p>
            </div>
          </div>
        </section>

        {/* Rounded Bar Chart Card: Tasks or Time Tracking Analytics */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                {chartMetric === 'time' ? 'Time Tracking Analytics' : 'Completion Analytics'}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {hoveredDateKey && historyByDate[hoveredDateKey]
                  ? chartMetric === 'time'
                    ? `${formatReadableDate(hoveredDateKey, todayKey)}: ${formatShortHoursMinutes(
                        hoveredDateKey === todayKey
                          ? totalTrackedTodaySeconds
                          : historyByDate[hoveredDateKey].focusSeconds ?? 0
                      )} tracked`
                    : `${formatReadableDate(hoveredDateKey, todayKey)}: ${
                        historyByDate[hoveredDateKey].completedCount
                      } done, ${historyByDate[hoveredDateKey].alternativeCount} alternative (${
                        historyByDate[hoveredDateKey].completionRate
                      }%)`
                  : chartMetric === 'time'
                  ? `Total tracked today: ${formatShortHoursMinutes(totalTrackedTodaySeconds)}`
                  : 'Tasks completed & alternatives logged per day'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => setChartMetric('tasks')}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    chartMetric === 'tasks'
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
                  }`}
                >
                  Tasks
                </button>
                <button
                  type="button"
                  onClick={() => setChartMetric('time')}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    chartMetric === 'time'
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
                  }`}
                >
                  Time
                </button>
              </div>

              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => setChartSpan(7)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    chartSpan === 7
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
                  }`}
                >
                  7d
                </button>
                <button
                  type="button"
                  onClick={() => setChartSpan(14)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    chartSpan === 14
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
                  }`}
                >
                  14d
                </button>
              </div>
            </div>
          </div>

          <div
            className={`mt-6 grid items-end gap-2.5 h-48 ${
              chartSpan === 7 ? 'grid-cols-7' : 'grid-cols-14'
            }`}
          >
            {recentKeys.map((dateKey) => {
              const entry = historyByDate[dateKey];
              const daySeconds =
                dateKey === todayKey ? totalTrackedTodaySeconds : entry?.focusSeconds ?? 0;
              const dayMinutes = Math.round(daySeconds / 60);

              const val =
                chartMetric === 'time'
                  ? dayMinutes
                  : entry
                  ? entry.completedCount + entry.alternativeCount
                  : 0;

              const hasActivity = chartMetric === 'time' ? daySeconds > 0 : (entry?.totalCount ?? 0) > 0;
              const heightPct = hasActivity
                ? Math.max(8, Math.round((val / maxBarValue) * 100))
                : 0;
              const altPct =
                chartMetric === 'tasks' && val > 0 && entry
                  ? Math.round((entry.alternativeCount / val) * 100)
                  : 0;

              const label =
                chartSpan === 7
                  ? new Date(`${dateKey}T00:00:00`).toLocaleDateString('en-US', {
                      weekday: 'short',
                    })
                  : dateKey.slice(8, 10);

              return (
                <div
                  key={dateKey}
                  onMouseEnter={() => setHoveredDateKey(dateKey)}
                  onMouseLeave={() => setHoveredDateKey(null)}
                  className="group flex h-full flex-col items-center justify-end gap-2"
                >
                  <span className="font-mono text-[10px] tabular-nums text-slate-500 dark:text-slate-400">
                    {hasActivity ? (chartMetric === 'time' ? `${dayMinutes}m` : val) : ''}
                  </span>
                  <div className="flex w-full max-w-[44px] flex-1 items-end justify-center rounded-lg bg-slate-50 p-1 dark:bg-slate-800/50">
                    {hasActivity ? (
                      <div
                        style={{ height: `${heightPct}%` }}
                        className="relative flex w-full flex-col justify-end overflow-hidden rounded-t-md bg-[#0D8EFF] transition-all duration-300 group-hover:bg-[#0A7AE0]"
                      >
                        {altPct > 0 && (
                          <div
                            style={{ height: `${altPct}%` }}
                            className="w-full bg-cyan-400 dark:bg-cyan-300"
                          />
                        )}
                      </div>
                    ) : (
                      <div className="h-1 w-full rounded bg-slate-200 dark:bg-slate-700" />
                    )}
                  </div>
                  <span
                    className={`font-mono text-[11px] tabular-nums ${
                      dateKey === todayKey
                        ? 'font-semibold text-[#0D8EFF]'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {label}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
