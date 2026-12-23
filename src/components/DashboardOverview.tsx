import { useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  ListTodo,
  Plus,
  Target,
} from 'lucide-react';
import {
  DailyHistoryEntry,
  StatusFilter,
  UnifiedTaskView,
  WeeklyGoal,
} from '../types/tracker';
import {
  formatDateRangeLabel,
  formatReadableDate,
  getRecentDateKeys,
  parseDateKey,
  shiftDateKey,
} from '../utils/date';
import { computePerformanceSummary, formatShortHoursMinutes } from '../utils/storage';

interface DashboardOverviewProps {
  todayKey: string;
  selectedDateKey: string;
  tasks: UnifiedTaskView[];
  goals: WeeklyGoal[];
  historyByDate: Record<string, DailyHistoryEntry>;
  selectedDayFocusSeconds: number;
  activeTimerTaskTitle?: string;
  privacyBlur?: boolean;
  onSelectDateKey: (dateKey: string) => void;
  onOpenTasksTab: () => void;
  onOpenTasksWithStatus: (status: StatusFilter) => void;
  onOpenCalendarTab: () => void;
  onOpenGoalsTab: () => void;
  onOpenHistoryTab: () => void;
  onOpenNewTask: () => void;
}

export function DashboardOverview({
  todayKey,
  selectedDateKey,
  tasks,
  goals,
  historyByDate,
  selectedDayFocusSeconds,
  activeTimerTaskTitle,
  privacyBlur = false,
  onSelectDateKey,
  onOpenTasksTab,
  onOpenTasksWithStatus,
  onOpenCalendarTab,
  onOpenGoalsTab,
  onOpenHistoryTab,
  onOpenNewTask,
}: DashboardOverviewProps) {
  const [chartSpan, setChartSpan] = useState<'all' | 7 | 14>(7);
  const [chartMetric, setChartMetric] = useState<'time' | 'tasks' | 'learning'>('time');
  const [hoveredDateKey, setHoveredDateKey] = useState<string | null>(null);

  const isViewingToday = selectedDateKey === todayKey;
  const yesterdayKey = shiftDateKey(todayKey, -1);

  const total = tasks.length;
  const completed = tasks.filter((t) => t.status === 'completed').length;
  const alternative = tasks.filter((t) => t.status === 'alternative').length;
  const skipped = tasks.filter((t) => t.status === 'skipped').length;
  const clientDeferred = tasks.filter((t) => t.status === 'client_deferred').length;
  const pendingCount = tasks.filter((t) => t.status === 'active').length;
  const adjustedCount = skipped + clientDeferred;
  const positiveDone = completed + alternative;

  const taskSecondsSum = tasks.reduce((sum, t) => sum + (t.timeSpentSeconds ?? 0), 0);
  const totalTrackedSelectedSeconds = Math.max(taskSecondsSum, selectedDayFocusSeconds);
  const timedTasksCount = tasks.filter((t) => (t.timeSpentSeconds ?? 0) > 0).length;

  const effectiveDenominator = Math.max(0, total - clientDeferred);
  const adjustedRate =
    effectiveDenominator > 0
      ? Math.round((positiveDone / effectiveDenominator) * 100)
      : total > 0 && clientDeferred === total
      ? 100
      : 0;

  const perfSummary = computePerformanceSummary(tasks);
  const selectedLabel = formatReadableDate(selectedDateKey, todayKey);

  // Timeline curve data
  const getDaySeconds = (dateKey: string): number => {
    if (dateKey === selectedDateKey) return totalTrackedSelectedSeconds;
    const entry = historyByDate[dateKey];
    if (!entry) return 0;
    const sumTasks = entry.tasks.reduce((s, t) => s + (t.timeSpentSeconds ?? 0), 0);
    return Math.max(entry.focusSeconds ?? 0, sumTasks);
  };

  const activeRecordedKeys = Object.keys(historyByDate)
    .filter((k) => {
      if (k > todayKey) return false;
      const entry = historyByDate[k];
      return Boolean(entry && (entry.tasks.length > 0 || (entry.focusSeconds ?? 0) > 0));
    })
    .sort();

  const allTimelineKeys: string[] = (() => {
    const earliest = activeRecordedKeys[0];
    if (!earliest || earliest === todayKey) {
      return getRecentDateKeys(7, todayKey);
    }
    const span: string[] = [];
    let cursor = earliest;
    let guard = 0;
    while (cursor <= todayKey && guard < 180) {
      span.push(cursor);
      cursor = shiftDateKey(cursor, 1);
      guard++;
    }
    return span;
  })();

  const chartKeys =
    chartSpan === 'all' ? allTimelineKeys : getRecentDateKeys(chartSpan, todayKey);

  const chartPoints = chartKeys.map((dateKey) => {
    const entry = historyByDate[dateKey];
    const isSelected = dateKey === selectedDateKey;
    const secs = getDaySeconds(dateKey);
    const doneVal = isSelected
      ? positiveDone
      : entry
      ? entry.completedCount + entry.alternativeCount
      : 0;
    const learningVal = isSelected
      ? perfSummary.averageScore
      : entry
      ? computePerformanceSummary(entry.tasks).averageScore
      : 0;

    return {
      dateKey,
      secs,
      doneVal,
      learningVal,
      val:
        chartMetric === 'time'
          ? secs / 60
          : chartMetric === 'tasks'
          ? doneVal
          : learningVal,
    };
  });

  const rawMaxChartVal = Math.max(0, ...chartPoints.map((p) => p.val));
  const yAxisMax =
    chartMetric === 'learning'
      ? 100
      : chartMetric === 'time'
      ? rawMaxChartVal <= 30
        ? 30
        : rawMaxChartVal <= 60
        ? 60
        : rawMaxChartVal <= 120
        ? 120
        : Math.ceil(rawMaxChartVal / 60) * 60
      : Math.max(4, Math.ceil(rawMaxChartVal / 2) * 2);

  const yTicks =
    chartMetric === 'learning'
      ? [0, 50, 100]
      : [0, yAxisMax / 2, yAxisMax];

  const svgWidth = 640;
  const svgHeight = 185;
  const padLeft = 44;
  const padRight = 18;
  const padTop = 18;
  const padBottom = 26;
  const plotWidth = svgWidth - padLeft - padRight;
  const plotHeight = svgHeight - padTop - padBottom;

  const plottedNodes = chartPoints.map((pt, idx) => {
    const x =
      chartPoints.length <= 1
        ? padLeft + plotWidth / 2
        : padLeft + (idx / (chartPoints.length - 1)) * plotWidth;
    const ratio = yAxisMax > 0 ? Math.min(1, pt.val / yAxisMax) : 0;
    const y = padTop + plotHeight - ratio * plotHeight;
    return { ...pt, x, y, idx };
  });

  const linePath = plottedNodes
    .map((n, i) => `${i === 0 ? 'M' : 'L'} ${n.x.toFixed(1)} ${n.y.toFixed(1)}`)
    .join(' ');
  const areaPath =
    plottedNodes.length > 0
      ? `${linePath} L ${plottedNodes[plottedNodes.length - 1].x.toFixed(1)} ${(
          padTop + plotHeight
        ).toFixed(1)} L ${plottedNodes[0].x.toFixed(1)} ${(padTop + plotHeight).toFixed(1)} Z`
      : '';

  // Semi-circle target gauge geometry
  const gaugeRadius = 70;
  const gaugeArcLength = Math.PI * gaugeRadius;
  const gaugeOffset = gaugeArcLength * (1 - Math.min(100, Math.max(0, adjustedRate)) / 100);

  // Ongoing goals (top 3 soonest)
  const ongoingGoals = [...goals]
    .filter((g) => g.status === 'active')
    .sort((a, b) => {
      const aEnd = a.endDate ?? shiftDateKey(a.weekStart, 6);
      const bEnd = b.endDate ?? shiftDateKey(b.weekStart, 6);
      return aEnd.localeCompare(bEnd);
    })
    .slice(0, 3);

  const getRemainingLabel = (goal: WeeklyGoal): { label: string; isUrgent: boolean } => {
    const endKey = goal.endDate ?? shiftDateKey(goal.weekStart, 6);
    const diffDays = Math.round(
      (parseDateKey(endKey).getTime() - parseDateKey(todayKey).getTime()) / 86400000
    );
    if (diffDays < 0) return { label: 'Ended', isUrgent: true };
    if (diffDays === 0) return { label: 'Last day', isUrgent: true };
    return { label: `${diffDays}d left`, isUrgent: diffDays <= 2 };
  };

  // Real follow-ups (max 3 so dashboard stays compact & scroll-free)
  const attentionTasks = tasks
    .filter(
      (t) =>
        t.status === 'skipped' ||
        t.status === 'client_deferred' ||
        t.status === 'alternative' ||
        (t.status === 'active' && t.priority === 'high')
    )
    .sort((a, b) => {
      const rank = (s: UnifiedTaskView['status']) =>
        s === 'skipped' ? 0 : s === 'client_deferred' ? 1 : s === 'alternative' ? 2 : 3;
      return rank(a.status) - rank(b.status);
    })
    .slice(0, 3);

  const activeNode = plottedNodes.find((n) => n.dateKey === (hoveredDateKey ?? selectedDateKey));

  return (
    <div className="space-y-4">
      {/* Compact Day Switcher & Primary Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-200/80 pb-3 dark:border-slate-800">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-0.5 rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => onSelectDateKey(shiftDateKey(selectedDateKey, -1))}
              title="Previous day"
              aria-label="Previous day"
              className="rounded-md p-1.5 text-slate-600 transition-colors hover:bg-white hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-900"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onSelectDateKey(yesterdayKey)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                selectedDateKey === yesterdayKey
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
              }`}
            >
              Yesterday
            </button>
            <button
              type="button"
              onClick={() => onSelectDateKey(todayKey)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                isViewingToday
                  ? 'bg-[#0E4E7B] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
              }`}
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => {
                const next = shiftDateKey(selectedDateKey, 1);
                if (next <= todayKey) onSelectDateKey(next);
              }}
              disabled={isViewingToday}
              title="Next day"
              aria-label="Next day"
              className="rounded-md p-1.5 text-slate-600 transition-colors hover:bg-white hover:text-slate-900 disabled:opacity-35 dark:text-slate-300 dark:hover:bg-slate-900"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
            <Calendar className="h-3.5 w-3.5 text-[#0E4E7B] dark:text-sky-400" aria-hidden="true" />
            <input
              type="date"
              max={todayKey}
              value={selectedDateKey}
              onChange={(e) => {
                if (e.target.value && e.target.value <= todayKey) {
                  onSelectDateKey(e.target.value);
                }
              }}
              aria-label="Select date"
              className="bg-transparent font-mono text-xs text-slate-800 focus:outline-none dark:text-slate-100"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {activeTimerTaskTitle && (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0E4E7B] dark:text-sky-300">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              <span className={`max-w-[160px] truncate ${privacyBlur ? 'blur-[4px] select-none' : ''}`}>
                {activeTimerTaskTitle}
              </span>
            </span>
          )}

          <button
            type="button"
            onClick={onOpenCalendarTab}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-[#0E4E7B]/40 hover:text-[#0E4E7B] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:text-sky-300"
          >
            <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Calendar</span>
          </button>

          <button
            type="button"
            onClick={onOpenNewTask}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0E4E7B] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#135D90] active:scale-[0.98]"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Add Task</span>
          </button>
        </div>
      </div>

      {/* Row 1: 4 Compact Ocean-Blue KPI Tiles */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => onOpenTasksWithStatus('all')}
          className="flex flex-col justify-between rounded-xl bg-gradient-to-br from-[#06080D] to-[#0B2235] px-4 py-3.5 text-left text-white transition-transform hover:-translate-y-0.5"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-sky-100/80">Total Tasks</span>
            <ListTodo className="h-3.5 w-3.5 text-sky-300/80" aria-hidden="true" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums">{total}</p>
        </button>

        <button
          type="button"
          onClick={() => onOpenTasksWithStatus('completed')}
          className="flex flex-col justify-between rounded-xl bg-gradient-to-br from-[#0B395A] to-[#0E4E7B] px-4 py-3.5 text-left text-white transition-transform hover:-translate-y-0.5"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-sky-100/90">Completed</span>
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <p className="font-mono text-2xl font-bold tabular-nums">{positiveDone}</p>
            <span className="font-mono text-[11px] text-sky-100/75">{adjustedRate}%</span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onOpenTasksWithStatus('active')}
          className="flex flex-col justify-between rounded-xl bg-gradient-to-br from-[#0E4E7B] to-[#135D90] px-4 py-3.5 text-left text-white transition-transform hover:-translate-y-0.5"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-sky-100/90">Pending</span>
            <AlertCircle className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <p className="font-mono text-2xl font-bold tabular-nums">{pendingCount}</p>
            {adjustedCount > 0 && (
              <span className="text-[11px] text-sky-100/75">+{adjustedCount} adj</span>
            )}
          </div>
        </button>

        <button
          type="button"
          onClick={onOpenTasksTab}
          className="flex flex-col justify-between rounded-xl bg-gradient-to-br from-[#135D90] to-[#1A71AB] px-4 py-3.5 text-left text-white transition-transform hover:-translate-y-0.5"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-sky-100/90">Focus Time</span>
            <Clock className="h-3.5 w-3.5 text-sky-200" aria-hidden="true" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <p className="font-mono text-2xl font-bold tabular-nums">
              {totalTrackedSelectedSeconds > 0
                ? formatShortHoursMinutes(totalTrackedSelectedSeconds)
                : '0m'}
            </p>
            {timedTasksCount > 0 && (
              <span className="text-[11px] text-sky-100/75">{timedTasksCount} timed</span>
            )}
          </div>
        </button>
      </div>

      {/* Row 2: Focal Trend Curve (8 cols) + Single Unified Target Gauge (4 cols) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-stretch">
        <section className="rounded-xl border border-slate-200/80 bg-white/80 p-4 lg:col-span-8 dark:border-slate-800 dark:bg-slate-900/50">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                {chartMetric === 'time'
                  ? 'Focus Time Trend'
                  : chartMetric === 'tasks'
                  ? 'Completed Tasks Trend'
                  : 'Learning Score Trend'}
              </h2>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                {activeNode
                  ? chartMetric === 'learning'
                    ? `${formatReadableDate(activeNode.dateKey, todayKey)}: ${activeNode.learningVal}% depth`
                    : chartMetric === 'tasks'
                    ? `${formatReadableDate(activeNode.dateKey, todayKey)}: ${activeNode.doneVal} done`
                    : `${formatReadableDate(activeNode.dateKey, todayKey)}: ${formatShortHoursMinutes(activeNode.secs)}`
                  : 'Click a point to view that day'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
                {(
                  [
                    { id: 'time', label: 'Time' },
                    { id: 'tasks', label: 'Tasks' },
                    { id: 'learning', label: 'Learning' },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setChartMetric(m.id)}
                    className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                      chartMetric === m.id
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              <div className="inline-flex rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
                {([7, 14, 'all'] as const).map((span) => (
                  <button
                    key={String(span)}
                    type="button"
                    onClick={() => setChartSpan(span)}
                    className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                      chartSpan === span
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
                    }`}
                  >
                    {span === 'all' ? 'All' : `${span}d`}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={onOpenHistoryTab}
                className="text-[11px] font-semibold text-[#0E4E7B] hover:underline dark:text-sky-400 whitespace-nowrap"
              >
                Full Report
              </button>
            </div>
          </div>

          <div className="mt-3 w-full">
            <svg
              viewBox={`0 0 ${svgWidth} ${svgHeight}`}
              role="img"
              aria-label="Daily timeline trend chart"
              className="h-44 w-full overflow-visible"
            >
              <defs>
                <linearGradient id="dashOceanArea" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#0E4E7B" stopOpacity="0.2" />
                  <stop offset="100%" stopColor="#0E4E7B" stopOpacity="0.01" />
                </linearGradient>
              </defs>

              {yTicks.map((tickVal) => {
                const ratio = yAxisMax > 0 ? tickVal / yAxisMax : 0;
                const yPos = padTop + plotHeight - ratio * plotHeight;
                const label =
                  chartMetric === 'learning'
                    ? `${Math.round(tickVal)}%`
                    : chartMetric === 'time'
                    ? tickVal === 0
                      ? '0m'
                      : formatShortHoursMinutes(Math.round(tickVal * 60))
                    : String(Math.round(tickVal));
                return (
                  <g key={tickVal}>
                    <line
                      x1={padLeft}
                      y1={yPos}
                      x2={svgWidth - padRight}
                      y2={yPos}
                      stroke="currentColor"
                      strokeDasharray={tickVal === 0 ? undefined : '4 4'}
                      className={
                        tickVal === 0
                          ? 'text-slate-200 dark:text-slate-700'
                          : 'text-slate-200/75 dark:text-slate-800'
                      }
                    />
                    <text
                      x={padLeft - 8}
                      y={yPos + 4}
                      textAnchor="end"
                      className="fill-slate-400 font-mono text-[10px] tabular-nums dark:fill-slate-500"
                    >
                      {label}
                    </text>
                  </g>
                );
              })}

              {areaPath && <path d={areaPath} fill="url(#dashOceanArea)" />}
              {linePath && (
                <motion.path
                  key={`${chartMetric}-${chartSpan}-${chartPoints.length}`}
                  d={linePath}
                  fill="none"
                  stroke="#0E4E7B"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  initial={{ pathLength: 0.25, opacity: 0.7 }}
                  animate={{ pathLength: 1, opacity: 1 }}
                  transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
                />
              )}

              {plottedNodes.map((node, index) => {
                const isSelected = node.dateKey === selectedDateKey;
                const isHovered = node.dateKey === hoveredDateKey;
                const totalPts = plottedNodes.length;
                const step = totalPts > 14 ? Math.ceil(totalPts / 7) : totalPts > 8 ? 2 : 1;
                const showLabel =
                  index === 0 || index === totalPts - 1 || index % step === 0 || isSelected;
                const parsed = parseDateKey(node.dateKey);
                const xLabel = parsed.toLocaleDateString('en-US', {
                  month: 'short',
                  day: 'numeric',
                });

                return (
                  <g
                    key={node.dateKey}
                    className="cursor-pointer"
                    onClick={() => onSelectDateKey(node.dateKey)}
                    onMouseEnter={() => setHoveredDateKey(node.dateKey)}
                    onMouseLeave={() => setHoveredDateKey(null)}
                  >
                    <circle cx={node.x} cy={node.y} r="14" fill="transparent" />
                    <circle
                      cx={node.x}
                      cy={node.y}
                      r={isSelected || isHovered ? 4.5 : 3.2}
                      fill="#FFFFFF"
                      stroke={isSelected || isHovered ? '#E08E26' : '#0E4E7B'}
                      strokeWidth="2.2"
                      className="dark:fill-slate-900"
                    />
                    {showLabel && (
                      <text
                        x={node.x}
                        y={svgHeight - 6}
                        textAnchor="middle"
                        className={`font-mono text-[10px] ${
                          isSelected
                            ? 'fill-[#0E4E7B] font-bold dark:fill-sky-300'
                            : 'fill-slate-500 dark:fill-slate-400'
                        }`}
                      >
                        {xLabel}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>
        </section>

        {/* Single Unified Target Gauge Panel */}
        <section className="flex flex-col justify-between rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 lg:col-span-4 dark:border-slate-800 dark:bg-slate-900/50">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                Daily Target
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">{selectedLabel}</p>
            </div>
            {perfSummary.ratedCount > 0 && (
              <span className="font-mono text-[11px] font-semibold text-[#0E4E7B] dark:text-sky-300">
                {perfSummary.averageScore}% depth
              </span>
            )}
          </div>

          <div className="relative mx-auto my-2 flex w-full max-w-[205px] items-center justify-center">
            <svg viewBox="0 0 180 102" className="w-full overflow-visible" role="img" aria-label="Task target gauge">
              <path
                d={`M ${90 - gaugeRadius} 88 A ${gaugeRadius} ${gaugeRadius} 0 0 1 ${90 + gaugeRadius} 88`}
                fill="none"
                stroke="currentColor"
                strokeWidth="13"
                strokeLinecap="round"
                className="text-slate-200 dark:text-slate-800"
              />
              <motion.path
                d={`M ${90 - gaugeRadius} 88 A ${gaugeRadius} ${gaugeRadius} 0 0 1 ${90 + gaugeRadius} 88`}
                fill="none"
                stroke="#0E4E7B"
                strokeWidth="13"
                strokeLinecap="round"
                strokeDasharray={gaugeArcLength}
                initial={{ strokeDashoffset: gaugeArcLength }}
                animate={{ strokeDashoffset: gaugeOffset }}
                transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
              />
            </svg>
            <div className="absolute bottom-1 text-center">
              <p className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-50">
                {adjustedRate}%
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {positiveDone}/{effectiveDenominator} done
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 border-t border-slate-200/80 pt-3 text-center dark:border-slate-800">
            <button
              type="button"
              onClick={() => onOpenTasksWithStatus('completed')}
              className="rounded-lg py-1 transition-colors hover:bg-white dark:hover:bg-slate-800"
            >
              <p className="font-mono text-sm font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                {positiveDone}
              </p>
              <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">Done</p>
            </button>
            <button
              type="button"
              onClick={() => onOpenTasksWithStatus('active')}
              className="rounded-lg py-1 transition-colors hover:bg-white dark:hover:bg-slate-800"
            >
              <p className="font-mono text-sm font-bold tabular-nums text-[#0E4E7B] dark:text-sky-300">
                {pendingCount}
              </p>
              <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">Pending</p>
            </button>
            <button
              type="button"
              onClick={() =>
                onOpenTasksWithStatus(skipped >= clientDeferred ? 'skipped' : 'client_deferred')
              }
              className="rounded-lg py-1 transition-colors hover:bg-white dark:hover:bg-slate-800"
            >
              <p className="font-mono text-sm font-bold tabular-nums text-amber-600 dark:text-amber-400">
                {adjustedCount}
              </p>
              <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">Adjusted</p>
            </button>
          </div>
        </section>
      </div>

      {/* Row 3: Compact Ongoing Goals (7 cols) + Follow-Ups (5 cols) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <section className="rounded-xl border border-slate-200/80 bg-white/80 p-4 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900/50">
          <div className="flex items-center justify-between gap-2">
            <h2 className="inline-flex items-center gap-1.5 font-display text-sm font-bold text-slate-900 dark:text-slate-100">
              <Target className="h-4 w-4 text-[#0E4E7B] dark:text-sky-400" aria-hidden="true" />
              Ongoing Goals
            </h2>
            <button
              type="button"
              onClick={onOpenGoalsTab}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0E4E7B] hover:underline dark:text-sky-400"
            >
              <span>{ongoingGoals.length > 0 ? 'All Goals' : 'Add Goal'}</span>
              <ArrowRight className="h-3 w-3" aria-hidden="true" />
            </button>
          </div>

          {ongoingGoals.length === 0 ? (
            <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
              No active goals yet. Create one in Goals to track its deadline here.
            </p>
          ) : (
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
              {ongoingGoals.map((goal) => {
                const startKey = goal.startDate ?? goal.weekStart;
                const endKey = goal.endDate ?? shiftDateKey(goal.weekStart, 6);
                const pct =
                  goal.targetCount > 0
                    ? Math.min(100, Math.round((goal.currentCount / goal.targetCount) * 100))
                    : 0;
                const remaining = getRemainingLabel(goal);
                return (
                  <button
                    key={goal.id}
                    type="button"
                    onClick={onOpenGoalsTab}
                    className="flex flex-col justify-between rounded-lg border border-slate-200/80 bg-slate-50/70 p-3 text-left transition-colors hover:border-[#0E4E7B]/50 hover:bg-white dark:border-slate-800 dark:bg-slate-950/60"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-1 font-mono text-[10px] text-slate-500 dark:text-slate-400">
                        <span className="truncate">{formatDateRangeLabel(startKey, endKey)}</span>
                        <span
                          className={`shrink-0 font-semibold ${
                            remaining.isUrgent
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-[#0E4E7B] dark:text-sky-400'
                          }`}
                        >
                          {remaining.label}
                        </span>
                      </div>
                      <h3
                        className={`mt-1 line-clamp-1 text-xs font-bold text-[#0E4E7B] dark:text-sky-300 ${
                          privacyBlur ? 'blur-[4px] select-none' : ''
                        }`}
                      >
                        {goal.title}
                      </h3>
                    </div>
                    <div className="mt-2.5">
                      <div className="flex items-center justify-between text-[10px]">
                        <span className="text-slate-500 dark:text-slate-400">
                          {goal.currentCount}/{goal.targetCount}
                        </span>
                        <span className="font-mono font-semibold text-slate-800 dark:text-slate-100">
                          {pct}%
                        </span>
                      </div>
                      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                        <div
                          className="h-full rounded-full bg-[#0E4E7B] dark:bg-sky-400"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <section className="rounded-xl border border-slate-200/80 bg-white/80 p-4 lg:col-span-5 dark:border-slate-800 dark:bg-slate-900/50">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
              Follow-Ups
            </h2>
            <button
              type="button"
              onClick={onOpenTasksTab}
              className="text-xs font-semibold text-[#0E4E7B] hover:underline dark:text-sky-400"
            >
              Daily Tasks
            </button>
          </div>

          {attentionTasks.length === 0 ? (
            <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
              All clear for {selectedLabel} — no skipped, adjusted, or urgent pending tasks.
            </p>
          ) : (
            <ul className="mt-2.5 divide-y divide-slate-100 dark:divide-slate-800">
              {attentionTasks.map((item) => (
                <li key={item.id} className="flex items-start justify-between gap-3 py-2 first:pt-0 last:pb-0">
                  <div className="min-w-0">
                    <p
                      className={`truncate text-xs font-semibold text-slate-900 dark:text-slate-100 ${
                        privacyBlur ? 'blur-[4px] select-none' : ''
                      }`}
                    >
                      {item.title}
                    </p>
                    <p
                      className={`line-clamp-1 text-[11px] text-slate-500 dark:text-slate-400 ${
                        privacyBlur ? 'blur-[4px] select-none' : ''
                      }`}
                    >
                      {item.justification || item.alternativeText || 'High-priority pending'}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 text-[10px] font-semibold uppercase tracking-wide ${
                      item.status === 'skipped'
                        ? 'text-amber-700 dark:text-amber-400'
                        : item.status === 'client_deferred'
                        ? 'text-[#0E4E7B] dark:text-sky-400'
                        : item.status === 'alternative'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {item.status === 'skipped'
                      ? 'Justified'
                      : item.status === 'client_deferred'
                      ? 'Adjusted'
                      : item.status === 'alternative'
                      ? 'Alt'
                      : 'Urgent'}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
