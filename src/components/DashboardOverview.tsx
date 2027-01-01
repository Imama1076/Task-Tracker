import { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Clock,
} from 'lucide-react';
import {
  DailyHistoryEntry,
  StatusFilter,
  UnifiedTaskView,
  WeeklyGoal,
} from '../types/tracker';
import {
  formatReadableDate,
  getLocalDateKey,
  getRecentDateKeys,
  parseDateKey,
  shiftDateKey,
} from '../utils/date';
import { formatFocusDuration, formatShortHoursMinutes } from '../utils/storage';
import { CHART_COLORS, getGoalAccent, PRIORITY_COLORS } from '../utils/colors';

interface DashboardOverviewProps {
  todayKey: string;
  selectedDateKey: string;
  tasks: UnifiedTaskView[];
  goals: WeeklyGoal[];
  historyByDate: Record<string, DailyHistoryEntry>;
  selectedDayFocusSeconds: number;
  weeklyFocusSeconds?: number;
  activeTimerTaskTitle?: string;
  privacyBlur?: boolean;
  onSelectDateKey: (dateKey: string) => void;
  onOpenTasksTab: () => void;
  onOpenTasksWithStatus: (status: StatusFilter) => void;
  onOpenGoalsTab: () => void;
}

const WEEKDAY_LABELS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

function buildSmoothPath(points: { x: number; y: number }[]): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const curr = points[i];
    const next = points[i + 1];
    const cpx = (curr.x + next.x) / 2;
    d += ` C ${cpx.toFixed(1)} ${curr.y.toFixed(1)}, ${cpx.toFixed(1)} ${next.y.toFixed(1)}, ${next.x.toFixed(1)} ${next.y.toFixed(1)}`;
  }
  return d;
}

function describePieSlice(
  cx: number,
  cy: number,
  r: number,
  startAngleDeg: number,
  endAngleDeg: number
): string {
  const sweep = endAngleDeg - startAngleDeg;
  if (sweep >= 359.9) {
    return [
      `M ${cx} ${cy - r}`,
      `A ${r} ${r} 0 1 1 ${cx} ${cy + r}`,
      `A ${r} ${r} 0 1 1 ${cx} ${cy - r}`,
      'Z',
    ].join(' ');
  }
  const rad = Math.PI / 180;
  const x1 = cx + r * Math.cos((startAngleDeg - 90) * rad);
  const y1 = cy + r * Math.sin((startAngleDeg - 90) * rad);
  const x2 = cx + r * Math.cos((endAngleDeg - 90) * rad);
  const y2 = cy + r * Math.sin((endAngleDeg - 90) * rad);
  const largeArc = sweep > 180 ? 1 : 0;
  return `M ${cx} ${cy} L ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${x2.toFixed(2)} ${y2.toFixed(2)} Z`;
}

export function DashboardOverview({
  todayKey,
  selectedDateKey,
  tasks,
  goals,
  historyByDate,
  selectedDayFocusSeconds,
  weeklyFocusSeconds = 0,
  activeTimerTaskTitle,
  privacyBlur = false,
  onSelectDateKey,
  onOpenTasksTab,
  onOpenTasksWithStatus,
  onOpenGoalsTab,
}: DashboardOverviewProps) {
  const [summaryScope, setSummaryScope] = useState<'today' | 'week'>('today');
  const [pieScope, setPieScope] = useState<'today' | 'week'>('today');
  const [hoveredSliceKey, setHoveredSliceKey] = useState<string | null>(null);
  const [chartSpan, setChartSpan] = useState<7 | 14 | 'all'>(7);
  const [hoveredDateKey, setHoveredDateKey] = useState<string | null>(null);

  const selectedParsed = parseDateKey(selectedDateKey);
  const [calMonth, setCalMonth] = useState<{ year: number; month: number }>({
    year: selectedParsed.getFullYear(),
    month: selectedParsed.getMonth(),
  });

  const isViewingToday = selectedDateKey === todayKey;
  const yesterdayKey = shiftDateKey(todayKey, -1);
  const selectedLabel = formatReadableDate(selectedDateKey, todayKey);

  // Selected day stats
  const total = tasks.length;
  const completed = tasks.filter((t) => t.status === 'completed').length;
  const alternative = tasks.filter((t) => t.status === 'alternative').length;
  const skipped = tasks.filter((t) => t.status === 'skipped').length;
  const clientDeferred = tasks.filter((t) => t.status === 'client_deferred').length;
  const pendingCount = tasks.filter((t) => t.status === 'active').length;
  const positiveDone = completed + alternative;

  const highCount = tasks.filter((t) => t.priority === 'high').length;
  const mediumCount = tasks.filter((t) => t.priority === 'medium').length;
  const lowCount = tasks.filter((t) => t.priority === 'low').length;

  const taskSecondsSum = tasks.reduce((sum, t) => sum + (t.timeSpentSeconds ?? 0), 0);
  const totalTrackedSelectedSeconds = Math.max(taskSecondsSum, selectedDayFocusSeconds);

  const effectiveDenominator = Math.max(0, total - clientDeferred);
  const adjustedRate =
    effectiveDenominator > 0
      ? Math.round((positiveDone / effectiveDenominator) * 100)
      : total > 0 && clientDeferred === total
      ? 100
      : 0;

  const getDayMetrics = (dateKey: string) => {
    if (dateKey === selectedDateKey) {
      return {
        total,
        pending: pendingCount,
        done: positiveDone,
        seconds: totalTrackedSelectedSeconds,
      };
    }
    const entry = historyByDate[dateKey];
    if (!entry) {
      return { total: 0, pending: 0, done: 0, seconds: 0 };
    }
    const sumTasks = entry.tasks.reduce((s, t) => s + (t.timeSpentSeconds ?? 0), 0);
    const done = entry.completedCount + entry.alternativeCount;
    const adjusted = entry.skippedCount + entry.deferredCount;
    const pending = Math.max(0, entry.totalCount - done - adjusted);
    return {
      total: entry.totalCount,
      pending,
      done,
      seconds: Math.max(entry.focusSeconds ?? 0, sumTasks),
    };
  };

  const last7Keys = useMemo(() => getRecentDateKeys(7, todayKey), [todayKey]);

  const weekTotals = useMemo(
    () =>
      last7Keys.reduce(
        (acc, k) => {
          const m = getDayMetrics(k);
          return {
            total: acc.total + m.total,
            done: acc.done + m.done,
            pending: acc.pending + m.pending,
            seconds: acc.seconds + m.seconds,
          };
        },
        { total: 0, done: 0, pending: 0, seconds: 0 }
      ),
    [last7Keys, historyByDate, selectedDateKey, tasks, totalTrackedSelectedSeconds]
  );

  const sumDone = summaryScope === 'today' ? positiveDone : weekTotals.done;
  const sumPending = summaryScope === 'today' ? pendingCount : weekTotals.pending;

  // Dual smooth line chart data
  const activeRecordedKeys = Object.keys(historyByDate)
    .filter((k) => {
      if (k > todayKey) return false;
      const entry = historyByDate[k];
      return Boolean(entry && (entry.tasks.length > 0 || (entry.focusSeconds ?? 0) > 0));
    })
    .sort();

  const chartKeys: string[] = useMemo(() => {
    if (chartSpan !== 'all') return getRecentDateKeys(chartSpan, todayKey);
    const earliest = activeRecordedKeys[0];
    if (!earliest || earliest === todayKey) return getRecentDateKeys(7, todayKey);
    const span: string[] = [];
    let cursor = earliest;
    let guard = 0;
    while (cursor <= todayKey && guard < 90) {
      span.push(cursor);
      cursor = shiftDateKey(cursor, 1);
      guard++;
    }
    return span;
  }, [chartSpan, todayKey, activeRecordedKeys.join(',')]);

  const dualSeries = chartKeys.map((dk) => {
    const m = getDayMetrics(dk);
    return {
      dateKey: dk,
      focusMins: Math.round(m.seconds / 60),
      done: m.done,
    };
  });

  const maxFocus = Math.max(30, ...dualSeries.map((d) => d.focusMins));
  const maxDone = Math.max(4, ...dualSeries.map((d) => d.done));

  const svgW = 580;
  const svgH = 176;
  const padL = 34;
  const padR = 14;
  const padT = 18;
  const padB = 26;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const focusNodes = dualSeries.map((pt, i) => ({
    ...pt,
    x:
      dualSeries.length <= 1
        ? padL + plotW / 2
        : padL + (i / (dualSeries.length - 1)) * plotW,
    y: padT + plotH - Math.min(1, pt.focusMins / maxFocus) * plotH,
  }));

  const doneNodes = dualSeries.map((pt, i) => ({
    ...pt,
    x:
      dualSeries.length <= 1
        ? padL + plotW / 2
        : padL + (i / (dualSeries.length - 1)) * plotW,
    y: padT + plotH - Math.min(1, pt.done / maxDone) * plotH,
  }));

  const focusLine = buildSmoothPath(focusNodes);
  const doneLine = buildSmoothPath(doneNodes);
  const focusArea =
    focusNodes.length > 0
      ? `${focusLine} L ${focusNodes[focusNodes.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${focusNodes[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`
      : '';

  const activeHoverNode = focusNodes.find((n) => n.dateKey === (hoveredDateKey ?? selectedDateKey));

  // Top 3 active goals only (no fake/duplicate fallback bars)
  const activeGoals = useMemo(
    () =>
      [...goals]
        .filter((g) => g.status === 'active')
        .sort((a, b) => {
          const aEnd = a.endDate ?? shiftDateKey(a.weekStart, 6);
          const bEnd = b.endDate ?? shiftDateKey(b.weekStart, 6);
          return aEnd.localeCompare(bEnd);
        })
        .slice(0, 3),
    [goals]
  );

  // Actionable top pending tasks (unique info not repeated elsewhere)
  const topPendingTasks = useMemo(
    () =>
      tasks
        .filter((t) => t.status === 'active')
        .sort((a, b) => {
          const rank = (p: UnifiedTaskView['priority']) => (p === 'high' ? 0 : p === 'medium' ? 1 : 2);
          return rank(a.priority) - rank(b.priority);
        })
        .slice(0, 3),
    [tasks]
  );

  // Mini Calendar generation
  const monthLabel = new Date(calMonth.year, calMonth.month, 1).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });
  const firstDayOffset = new Date(calMonth.year, calMonth.month, 1).getDay();
  const daysInMonth = new Date(calMonth.year, calMonth.month + 1, 0).getDate();
  const calCells: (string | null)[] = [
    ...Array.from({ length: firstDayOffset }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) =>
      getLocalDateKey(new Date(calMonth.year, calMonth.month, i + 1))
    ),
  ];

  // Grouped vertical bars (Last 7 days)
  const weeklyBars = last7Keys.map((dk) => {
    const m = getDayMetrics(dk);
    const parsed = parseDateKey(dk);
    return {
      dateKey: dk,
      dayLabel: parsed.toLocaleDateString('en-US', { weekday: 'short' }),
      completed: m.done,
      pending: m.pending,
      focusBlocks: Math.round((m.seconds / 1800) * 10) / 10,
      seconds: m.seconds,
    };
  });
  const maxBarVal = Math.max(
    4,
    ...weeklyBars.flatMap((b) => [b.completed, b.pending, b.focusBlocks])
  );

  // Progress ring math
  const ringR = 54;
  const ringCirc = 2 * Math.PI * ringR;
  const ringOffset = ringCirc * (1 - Math.min(100, Math.max(0, adjustedRate)) / 100);

  // Priority bar percentages
  const prioTotal = Math.max(1, highCount + mediumCount + lowCount);
  const lowPct = Math.round((lowCount / prioTotal) * 100);
  const medPct = Math.round((mediumCount / prioTotal) * 100);
  const highPct = Math.max(0, 100 - lowPct - medPct);

  // Task Status Pie Chart slices (Today or 7-Day Week)
  const pieCounts = useMemo(() => {
    if (pieScope === 'today') {
      return {
        completed,
        pending: pendingCount,
        alternative,
        adjusted: skipped + clientDeferred,
      };
    }
    return last7Keys.reduce(
      (acc, dk) => {
        if (dk === selectedDateKey) {
          return {
            completed: acc.completed + completed,
            pending: acc.pending + pendingCount,
            alternative: acc.alternative + alternative,
            adjusted: acc.adjusted + skipped + clientDeferred,
          };
        }
        const entry = historyByDate[dk];
        if (!entry) return acc;
        const done = entry.completedCount + entry.alternativeCount;
        const adj = entry.skippedCount + entry.deferredCount;
        const pend = Math.max(0, entry.totalCount - done - adj);
        return {
          completed: acc.completed + entry.completedCount,
          pending: acc.pending + pend,
          alternative: acc.alternative + entry.alternativeCount,
          adjusted: acc.adjusted + adj,
        };
      },
      { completed: 0, pending: 0, alternative: 0, adjusted: 0 }
    );
  }, [pieScope, completed, pendingCount, alternative, skipped, clientDeferred, last7Keys, selectedDateKey, historyByDate]);

  const pieTotal =
    pieCounts.completed + pieCounts.pending + pieCounts.alternative + pieCounts.adjusted;

  const pieSlices = useMemo(() => {
    const raw: {
      key: string;
      label: string;
      count: number;
      color: string;
      filter: StatusFilter;
    }[] = [
      { key: 'completed', label: 'Completed', count: pieCounts.completed, color: '#2E7D60', filter: 'completed' },
      { key: 'pending', label: 'Pending', count: pieCounts.pending, color: '#CF963A', filter: 'active' },
      { key: 'alternative', label: 'Alternative', count: pieCounts.alternative, color: '#3A6E7A', filter: 'alternative' },
      { key: 'adjusted', label: 'Skipped / Adj.', count: pieCounts.adjusted, color: '#B85C38', filter: 'skipped' },
    ];
    let angle = 0;
    return raw.map((item) => {
      const pct = pieTotal > 0 ? Math.round((item.count / pieTotal) * 100) : 0;
      const sweep = pieTotal > 0 ? (item.count / pieTotal) * 360 : 0;
      const startAngle = angle;
      const endAngle = angle + sweep;
      angle = endAngle;
      return {
        ...item,
        pct,
        startAngle,
        endAngle,
      };
    });
  }, [pieCounts, pieTotal]);

  return (
    <div className="space-y-4">
      {/* Clean Date Switcher Bar (no duplicate Calendar / Add Task buttons — those live in Sidebar) */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="inline-flex items-center gap-0.5 rounded-full bg-white p-1 shadow-[0_1px_2px_rgba(14,78,123,0.06)] ring-1 ring-[#DCE5EE] dark:bg-[#1B2632] dark:ring-[#263647]">
          <button
            type="button"
            onClick={() => onSelectDateKey(shiftDateKey(selectedDateKey, -1))}
            title="Previous day"
            aria-label="Previous day"
            className="rounded-full p-1.5 text-[#4F647A] transition-colors hover:bg-[#EBF3F9] hover:text-[#0E4E7B] dark:text-[#A3B8CC] dark:hover:bg-[#243445]"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onSelectDateKey(yesterdayKey)}
            className={`rounded-full px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
              selectedDateKey === yesterdayKey
                ? 'bg-[#EBF3F9] font-semibold text-[#0E4E7B] dark:bg-[#1E3A54] dark:text-white'
                : 'text-[#4F647A] hover:text-[#12263A] dark:text-[#A3B8CC]'
            }`}
          >
            Yesterday
          </button>
          <button
            type="button"
            onClick={() => onSelectDateKey(todayKey)}
            className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
              isViewingToday
                ? 'bg-[#0E4E7B] text-white'
                : 'text-[#4F647A] hover:text-[#12263A] dark:text-[#A3B8CC]'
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
            className="rounded-full p-1.5 text-[#4F647A] transition-colors hover:bg-[#EBF3F9] hover:text-[#0E4E7B] disabled:opacity-35 dark:text-[#A3B8CC] dark:hover:bg-[#243445]"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {activeTimerTaskTitle && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-xs font-medium text-[#0E4E7B] ring-1 ring-[#DCE5EE] dark:bg-[#1B2632] dark:text-[#66B2E2] dark:ring-[#263647]">
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            <span
              className={`max-w-[200px] truncate ${privacyBlur ? 'blur-[4px] select-none' : ''}`}
            >
              {activeTimerTaskTitle}
            </span>
          </span>
        )}
      </div>

      {/* ROW 1: Task Summary | Mini Calendar | Active Goals */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3 md:items-stretch">
        <section className="flex flex-col justify-between rounded-2xl bg-white p-5 shadow-[0_4px_20px_rgba(14,78,123,0.05)] ring-1 ring-[#E4ECF3] dark:bg-[#1B2632] dark:ring-[#263647]">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[13px] font-semibold text-[#12263A] dark:text-[#E6EDF5]">
              Task Summary
            </h2>
            <button
              type="button"
              onClick={() => setSummaryScope((s) => (s === 'today' ? 'week' : 'today'))}
              className="rounded-full border border-[#DCE5EE] bg-[#F5F8FB] px-2.5 py-0.5 text-[11px] font-medium text-[#4F647A] transition-colors hover:border-[#0E4E7B]/40 hover:text-[#0E4E7B] dark:border-[#2A3B4E] dark:bg-[#141E28] dark:text-[#A3B8CC]"
            >
              {summaryScope === 'today' ? 'Today' : 'Week'}
            </button>
          </div>

          <div className="mt-4 flex flex-col gap-4">
            <button
              type="button"
              onClick={() => onOpenTasksWithStatus('completed')}
              className="group flex items-center justify-between text-left"
            >
              <div>
                <div className="flex items-center gap-2">
                  <ArrowUp className="h-5 w-5 text-[#2E7D60] dark:text-[#4FA886]" aria-hidden="true" />
                  <span className="text-[30px] font-bold leading-none tabular-nums text-[#12263A] transition-colors group-hover:text-[#2E7D60] dark:text-white">
                    {sumDone}
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#60758B] dark:text-[#8CA3B8]">Completed</p>
              </div>
              {summaryScope === 'today' && skipped > 0 && (
                <span className="text-[11px] font-medium text-[#60758B] dark:text-[#8CA3B8]">
                  {skipped} justified
                </span>
              )}
            </button>

            <div className="h-px bg-[#EDF2F7] dark:bg-[#263647]" />

            <button
              type="button"
              onClick={() => onOpenTasksWithStatus('active')}
              className="group text-left"
            >
              <div className="flex items-center gap-2">
                <ArrowDown className="h-5 w-5 text-[#C4841D] dark:text-[#DA9F3C]" aria-hidden="true" />
                <span className="text-[30px] font-bold leading-none tabular-nums text-[#12263A] transition-colors group-hover:text-[#C4841D] dark:text-white">
                  {sumPending}
                </span>
              </div>
              <p className="mt-1 text-xs text-[#60758B] dark:text-[#8CA3B8]">Pending</p>
            </button>
          </div>
        </section>

        <section className="flex flex-col justify-between rounded-2xl bg-white p-5 shadow-[0_4px_20px_rgba(14,78,123,0.05)] ring-1 ring-[#E4ECF3] dark:bg-[#1B2632] dark:ring-[#263647]">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              aria-label="Previous month"
              onClick={() =>
                setCalMonth((prev) =>
                  prev.month === 0
                    ? { year: prev.year - 1, month: 11 }
                    : { year: prev.year, month: prev.month - 1 }
                )
              }
              className="rounded-lg p-1 text-[#60758B] transition-colors hover:bg-[#EBF3F9] hover:text-[#0E4E7B] dark:text-[#8CA3B8] dark:hover:bg-[#243445]"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <h2 className="text-[13px] font-semibold text-[#12263A] dark:text-[#E6EDF5]">
              {monthLabel}
            </h2>
            <button
              type="button"
              aria-label="Next month"
              onClick={() =>
                setCalMonth((prev) =>
                  prev.month === 11
                    ? { year: prev.year + 1, month: 0 }
                    : { year: prev.year, month: prev.month + 1 }
                )
              }
              className="rounded-lg p-1 text-[#60758B] transition-colors hover:bg-[#EBF3F9] hover:text-[#0E4E7B] dark:text-[#8CA3B8] dark:hover:bg-[#243445]"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-3 grid grid-cols-7 gap-y-1 text-center">
            {WEEKDAY_LABELS.map((d) => (
              <span
                key={d}
                className="text-[10px] font-medium lowercase text-[#7D90A4] dark:text-[#7890A6]"
              >
                {d}
              </span>
            ))}
            {calCells.map((dk, idx) => {
              if (!dk) return <span key={`empty-${idx}`} />;
              const dayNum = Number(dk.slice(8, 10));
              const isSelected = dk === selectedDateKey;
              const isToday = dk === todayKey;
              const isFuture = dk > todayKey;
              const hasEntry = Boolean(
                historyByDate[dk] && historyByDate[dk].completedCount > 0
              );
              return (
                <button
                  key={dk}
                  type="button"
                  disabled={isFuture}
                  onClick={() => onSelectDateKey(dk)}
                  className={`mx-auto flex h-7 w-7 items-center justify-center rounded-full text-[11px] font-medium tabular-nums transition-colors ${
                    isSelected
                      ? 'ring-1.5 ring-[#0E4E7B] bg-[#EBF3F9] font-bold text-[#0E4E7B] dark:bg-[#193A56] dark:text-white dark:ring-[#66B2E2]'
                      : hasEntry
                      ? 'ring-1 ring-[#5A9BC2]/85 text-[#12263A] hover:bg-[#EBF3F9] dark:text-[#E6EDF5] dark:hover:bg-[#1E3A54]'
                      : isToday
                      ? 'font-bold text-[#0E4E7B] dark:text-[#66B2E2]'
                      : isFuture
                      ? 'text-[#B9C7D4] cursor-not-allowed dark:text-[#425365]'
                      : 'text-[#3B526B] hover:bg-[#F1F6FA] dark:text-[#B4C5D6] dark:hover:bg-[#243445]'
                  }`}
                >
                  {dayNum}
                </button>
              );
            })}
          </div>
        </section>

        <section className="flex flex-col justify-between rounded-2xl bg-white p-5 shadow-[0_4px_20px_rgba(14,78,123,0.05)] ring-1 ring-[#E4ECF3] dark:bg-[#1B2632] dark:ring-[#263647]">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[13px] font-semibold text-[#12263A] dark:text-[#E6EDF5]">
              Active Goals
            </h2>
            <button
              type="button"
              onClick={onOpenGoalsTab}
              className="text-[11px] font-semibold text-[#0E4E7B] hover:underline dark:text-[#66B2E2]"
            >
              Manage
            </button>
          </div>

          {activeGoals.length === 0 ? (
            <div className="my-auto py-6 text-center">
              <p className="text-xs text-[#60758B] dark:text-[#8CA3B8]">No active goals</p>
              <button
                type="button"
                onClick={onOpenGoalsTab}
                className="mt-2.5 inline-flex items-center gap-1 rounded-full bg-[#EBF3F9] px-3 py-1 text-xs font-semibold text-[#0E4E7B] hover:bg-[#D8E9F4] dark:bg-[#1E3A54] dark:text-white"
              >
                Add Goal <ArrowRight className="h-3 w-3" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <div className="mt-4 space-y-4">
              {activeGoals.map((g) => {
                const pct =
                  g.targetCount > 0
                    ? Math.min(100, Math.round((g.currentCount / g.targetCount) * 100))
                    : 0;
                const accent = getGoalAccent(g.id);
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={onOpenGoalsTab}
                    className="group block w-full text-left"
                  >
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#EDF2F7] dark:bg-[#243445]">
                      <motion.div
                        initial={false}
                        animate={{ width: `${Math.max(pct > 0 ? 6 : 0, pct)}%` }}
                        transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
                        style={{ backgroundColor: accent.hex }}
                        className="h-full rounded-full"
                      />
                    </div>
                    <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px]">
                      <span className="inline-flex min-w-0 items-center gap-1.5">
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: accent.hex }}
                          aria-hidden="true"
                        />
                        <span
                          className={`truncate text-[#60758B] group-hover:text-[#12263A] dark:text-[#98AFC4] dark:group-hover:text-white ${
                            privacyBlur ? 'blur-[4px] select-none' : ''
                          }`}
                        >
                          {g.title}
                        </span>
                      </span>
                      <span className="shrink-0 font-semibold tabular-nums text-[#12263A] dark:text-[#E6EDF5]">
                        {g.currentCount}/{g.targetCount}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* ROW 2: Focus & Completion Trend (8 cols) | Daily Progress Ring (4 cols) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-stretch">
        <section className="flex flex-col justify-between rounded-2xl bg-white p-5 shadow-[0_4px_20px_rgba(14,78,123,0.05)] ring-1 ring-[#E4ECF3] lg:col-span-8 dark:bg-[#1B2632] dark:ring-[#263647]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[14px] font-semibold text-[#12263A] dark:text-[#E6EDF5]">
                Focus &amp; Completion Trend
              </h2>
              {activeHoverNode && (
                <p className="mt-0.5 text-[11px] tabular-nums text-[#60758B] dark:text-[#8CA3B8]">
                  {parseDateKey(activeHoverNode.dateKey).toLocaleDateString('en-US', {
                    month: 'short',
                    day: 'numeric',
                  })}{' '}
                  · <strong className="text-[#0E4E7B] dark:text-[#66B2E2]">{activeHoverNode.focusMins}m</strong> ·{' '}
                  <strong className="text-[#2E7D60] dark:text-[#6CC4A2]">{activeHoverNode.done} done</strong>
                </p>
              )}
            </div>

            <div className="flex items-center gap-1 rounded-full bg-[#F3F7FB] p-0.5 dark:bg-[#141E28]">
              {([7, 14, 'all'] as const).map((span) => (
                <button
                  key={String(span)}
                  type="button"
                  onClick={() => setChartSpan(span)}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    chartSpan === span
                      ? 'bg-white font-semibold text-[#0E4E7B] shadow-xs dark:bg-[#1E3A54] dark:text-white'
                      : 'text-[#60758B] hover:text-[#12263A] dark:text-[#98AFC4]'
                  }`}
                >
                  {span === 'all' ? 'All' : `${span}d`}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-3 w-full">
            <svg
              viewBox={`0 0 ${svgW} ${svgH}`}
              role="img"
              aria-label="Focus and completed tasks trend chart"
              className="h-44 w-full overflow-visible"
            >
              <defs>
                <linearGradient id="oceanTrendGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#0E4E7B" stopOpacity="0.22" />
                  <stop offset="100%" stopColor="#0E4E7B" stopOpacity="0.01" />
                </linearGradient>
              </defs>

              {[0, 0.5, 1].map((ratio) => {
                const yPos = padT + plotH - ratio * plotH;
                const lbl = ratio === 0 ? '0' : `${Math.round(ratio * maxFocus)}m`;
                return (
                  <g key={ratio}>
                    <line
                      x1={padL}
                      y1={yPos}
                      x2={svgW - padR}
                      y2={yPos}
                      stroke="currentColor"
                      strokeDasharray={ratio === 0 ? undefined : '4 4'}
                      className="text-[#E6EEF5] dark:text-[#263647]"
                    />
                    <text
                      x={padL - 8}
                      y={yPos + 3.5}
                      textAnchor="end"
                      className="fill-[#8598AB] text-[10px] tabular-nums"
                    >
                      {lbl}
                    </text>
                  </g>
                );
              })}

              {focusArea && <path d={focusArea} fill="url(#oceanTrendGrad)" />}
              {focusLine && (
                <motion.path
                  key={`focus-${chartSpan}-${focusNodes.length}`}
                  d={focusLine}
                  fill="none"
                  stroke="#0E4E7B"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  initial={{ pathLength: 0.25, opacity: 0.6 }}
                  animate={{ pathLength: 1, opacity: 1 }}
                  transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
                />
              )}
              {doneLine && (
                <motion.path
                  key={`done-${chartSpan}-${doneNodes.length}`}
                  d={doneLine}
                  fill="none"
                  stroke={CHART_COLORS.completed}
                  strokeWidth="2"
                  strokeLinecap="round"
                  initial={{ pathLength: 0.25, opacity: 0.6 }}
                  animate={{ pathLength: 1, opacity: 1 }}
                  transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
                />
              )}

              {focusNodes.map((n, i) => {
                const isSelected = n.dateKey === selectedDateKey;
                const step = focusNodes.length > 10 ? 2 : 1;
                const showLbl = i === 0 || i === focusNodes.length - 1 || i % step === 0 || isSelected;
                const shortLbl = parseDateKey(n.dateKey).toLocaleDateString('en-US', {
                  month: 'short',
                  day: 'numeric',
                });
                const dn = doneNodes[i];
                return (
                  <g
                    key={n.dateKey}
                    className="cursor-pointer"
                    onClick={() => onSelectDateKey(n.dateKey)}
                    onMouseEnter={() => setHoveredDateKey(n.dateKey)}
                    onMouseLeave={() => setHoveredDateKey(null)}
                  >
                    <rect
                      x={n.x - 16}
                      y={padT}
                      width="32"
                      height={plotH + padB}
                      fill="transparent"
                    />
                    <circle
                      cx={n.x}
                      cy={n.y}
                      r={isSelected ? 4.5 : 3.2}
                      fill="#FFFFFF"
                      stroke="#0E4E7B"
                      strokeWidth="2.1"
                      className="dark:fill-[#1B2632]"
                    />
                    {dn && (
                      <circle
                        cx={dn.x}
                        cy={dn.y}
                        r={isSelected ? 4.2 : 2.8}
                        fill="#FFFFFF"
                        stroke={CHART_COLORS.completed}
                        strokeWidth="2"
                        className="dark:fill-[#1B2632]"
                      />
                    )}
                    {showLbl && (
                      <text
                        x={n.x}
                        y={svgH - 6}
                        textAnchor="middle"
                        className={`text-[10px] ${
                          isSelected
                            ? 'fill-[#0E4E7B] font-semibold dark:fill-[#66B2E2]'
                            : 'fill-[#7D90A4]'
                        }`}
                      >
                        {shortLbl}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>

          <div className="mt-2 flex items-center justify-center gap-6 text-[11px] font-medium text-[#60758B] dark:text-[#98AFC4]">
            <span className="inline-flex items-center gap-2">
              <span className="h-[2.5px] w-5 rounded-full bg-[#0E4E7B]" />
              <span>Focus Time</span>
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="h-[2.5px] w-5 rounded-full bg-[#2E7D60]" />
              <span>Completed</span>
            </span>
          </div>
        </section>

        <section className="flex flex-col items-center justify-between rounded-2xl bg-white p-5 text-center shadow-[0_4px_20px_rgba(14,78,123,0.05)] ring-1 ring-[#E4ECF3] lg:col-span-4 dark:bg-[#1B2632] dark:ring-[#263647]">
          <div className="w-full text-left">
            <h2 className="text-[14px] font-semibold text-[#12263A] dark:text-[#E6EDF5]">
              Daily Progress
            </h2>
            <p className="text-[11px] text-[#7D90A4] dark:text-[#8CA3B8]">
              {selectedLabel} · {formatShortHoursMinutes(totalTrackedSelectedSeconds) || '0m'}
            </p>
          </div>

          <div className="relative my-3 flex h-36 w-36 items-center justify-center">
            <svg viewBox="0 0 132 132" className="h-full w-full -rotate-90">
              <defs>
                <linearGradient id="oceanRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#0E4E7B" />
                  <stop offset="100%" stopColor="#4F97C4" />
                </linearGradient>
              </defs>
              <circle
                cx="66"
                cy="66"
                r={ringR}
                fill="none"
                stroke="currentColor"
                strokeWidth="9"
                className="text-[#EBF2F8] dark:text-[#243445]"
              />
              <motion.circle
                cx="66"
                cy="66"
                r={ringR}
                fill="none"
                stroke="url(#oceanRingGrad)"
                strokeWidth="9"
                strokeLinecap="round"
                strokeDasharray={ringCirc}
                initial={{ strokeDashoffset: ringCirc }}
                animate={{ strokeDashoffset: ringOffset }}
                transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
              />
            </svg>
            <span className="absolute text-[32px] font-bold leading-none tabular-nums text-[#12263A] dark:text-white">
              {adjustedRate}%
            </span>
          </div>

          <div className="w-full space-y-2.5">
            <p className="text-xs tabular-nums text-[#60758B] dark:text-[#98AFC4]">
              {positiveDone} / {effectiveDenominator} tasks
            </p>
            <button
              type="button"
              onClick={onOpenTasksTab}
              className="w-full rounded-full bg-[#0E4E7B] px-4 py-2 text-xs font-semibold text-white shadow-[0_3px_10px_rgba(14,78,123,0.22)] transition-colors hover:bg-[#135D90]"
            >
              Open Tasks
            </button>
          </div>
        </section>
      </div>

      {/* ROW 3: Weekly Activity Bars (6 cols) | Task Status Pie Chart (6 cols) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-stretch">
        <section className="flex flex-col justify-between rounded-2xl bg-white p-5 shadow-[0_4px_20px_rgba(14,78,123,0.05)] ring-1 ring-[#E4ECF3] lg:col-span-6 dark:bg-[#1B2632] dark:ring-[#263647]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h2 className="text-[13px] font-semibold text-[#12263A] dark:text-[#E6EDF5]">
                Weekly Activity
              </h2>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#EBF3F9] px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[#0E4E7B] dark:bg-[#193A56] dark:text-[#66B2E2]">
                <Clock className="h-3 w-3" aria-hidden="true" />
                {formatFocusDuration(weeklyFocusSeconds)}
              </span>
            </div>
            <div className="flex items-center gap-3 text-[10px] font-medium text-[#60758B] dark:text-[#98AFC4]">
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-xs bg-[#2E7D60]" /> Done
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-xs bg-[#CF963A]" /> Pending
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-xs bg-[#0E4E7B]" /> Focus
              </span>
            </div>
          </div>

          <div className="mt-4 flex h-36 items-end justify-between gap-2 px-1">
            {weeklyBars.map((bar) => {
              const isSelected = bar.dateKey === selectedDateKey;
              const doneH = Math.max(bar.completed > 0 ? 12 : 4, Math.round((bar.completed / maxBarVal) * 108));
              const pendH = Math.max(bar.pending > 0 ? 12 : 4, Math.round((bar.pending / maxBarVal) * 108));
              const focusH = Math.max(bar.focusBlocks > 0 ? 12 : 4, Math.round((bar.focusBlocks / maxBarVal) * 108));
              return (
                <button
                  key={bar.dateKey}
                  type="button"
                  onClick={() => onSelectDateKey(bar.dateKey)}
                  title={`${bar.dayLabel}: ${bar.completed} done, ${bar.pending} pending, ${formatShortHoursMinutes(bar.seconds) || '0m'}`}
                  className={`flex flex-1 flex-col items-center gap-2 rounded-xl px-1 py-1 transition-colors ${
                    isSelected ? 'bg-[#F3F7FB] dark:bg-[#243445]/60' : 'hover:bg-[#F5F8FB] dark:hover:bg-[#243445]/40'
                  }`}
                >
                  <div className="flex h-28 items-end gap-1">
                    <span style={{ height: `${doneH}px` }} className="w-2 rounded-t-sm bg-[#2E7D60] sm:w-2.5 dark:bg-[#4FA886]" />
                    <span style={{ height: `${pendH}px` }} className="w-2 rounded-t-sm bg-[#CF963A] sm:w-2.5 dark:bg-[#D4A448]" />
                    <span style={{ height: `${focusH}px` }} className="w-2 rounded-t-sm bg-[#0E4E7B] sm:w-2.5 dark:bg-[#5BA8D8]" />
                  </div>
                  <span
                    className={`text-[10px] ${
                      isSelected ? 'font-bold text-[#0E4E7B] dark:text-[#66B2E2]' : 'font-medium text-[#7D90A4]'
                    }`}
                  >
                    {bar.dayLabel}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        <section className="flex flex-col justify-between rounded-2xl bg-white p-5 shadow-[0_4px_20px_rgba(14,78,123,0.05)] ring-1 ring-[#E4ECF3] lg:col-span-6 dark:bg-[#1B2632] dark:ring-[#263647]">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[13px] font-semibold text-[#12263A] dark:text-[#E6EDF5]">
              Task Status Breakdown
            </h2>
            <button
              type="button"
              onClick={() => setPieScope((s) => (s === 'today' ? 'week' : 'today'))}
              className="rounded-full border border-[#DCE5EE] bg-[#F5F8FB] px-2.5 py-0.5 text-[11px] font-medium text-[#4F647A] transition-colors hover:border-[#0E4E7B]/40 hover:text-[#0E4E7B] dark:border-[#2A3B4E] dark:bg-[#141E28] dark:text-[#A3B8CC]"
            >
              {pieScope === 'today' ? 'Today' : 'Last 7d'}
            </button>
          </div>

          <div className="mt-3 flex flex-col items-center gap-5 sm:flex-row sm:justify-around">
            <div className="relative h-36 w-36 shrink-0">
              <svg
                viewBox="0 0 140 140"
                role="img"
                aria-label="Task status distribution pie chart"
                className="h-full w-full overflow-visible"
              >
                {pieTotal === 0 ? (
                  <circle
                    cx="70"
                    cy="70"
                    r="58"
                    className="fill-[#EDF2F7] dark:fill-[#243445]"
                  />
                ) : (
                  pieSlices
                    .filter((s) => s.count > 0)
                    .map((s) => {
                      const isHovered = hoveredSliceKey === s.key;
                      return (
                        <path
                          key={s.key}
                          d={describePieSlice(70, 70, isHovered ? 62 : 58, s.startAngle, s.endAngle)}
                          fill={s.color}
                          stroke="#FFFFFF"
                          strokeWidth="1.5"
                          onMouseEnter={() => setHoveredSliceKey(s.key)}
                          onMouseLeave={() => setHoveredSliceKey(null)}
                          onClick={() => onOpenTasksWithStatus(s.filter)}
                          className="cursor-pointer transition-all duration-150 dark:stroke-[#1B2632]"
                        >
                          <title>{`${s.label}: ${s.count} (${s.pct}%)`}</title>
                        </path>
                      );
                    })
                )}
              </svg>
              {pieTotal === 0 && (
                <span className="absolute inset-0 flex items-center justify-center text-[11px] font-medium text-[#7D90A4]">
                  No data
                </span>
              )}
            </div>

            <ul className="w-full max-w-[200px] space-y-2">
              {pieSlices.map((s) => {
                const isHovered = hoveredSliceKey === s.key;
                return (
                  <li key={s.key}>
                    <button
                      type="button"
                      onMouseEnter={() => setHoveredSliceKey(s.key)}
                      onMouseLeave={() => setHoveredSliceKey(null)}
                      onClick={() => onOpenTasksWithStatus(s.filter)}
                      className={`flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1 text-xs transition-colors ${
                        isHovered ? 'bg-[#F3F7FB] dark:bg-[#243445]' : 'hover:bg-[#F8FAFC] dark:hover:bg-[#243445]/60'
                      }`}
                    >
                      <span className="inline-flex items-center gap-2 text-[#4F647A] dark:text-[#C5D4E2]">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-[3px]"
                          style={{ backgroundColor: s.color }}
                        />
                        <span className="font-medium">{s.label}</span>
                      </span>
                      <span className="font-semibold tabular-nums text-[#12263A] dark:text-white">
                        {s.count}{' '}
                        <span className="text-[10px] font-normal text-[#7D90A4]">
                          ({s.pct}%)
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>
      </div>

      {/* ROW 4: Priority Split (6 cols) | Next Pending (6 cols) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <section className="rounded-2xl bg-white p-5 shadow-[0_4px_20px_rgba(14,78,123,0.05)] ring-1 ring-[#E4ECF3] lg:col-span-6 dark:bg-[#1B2632] dark:ring-[#263647]">
          <h2 className="text-[13px] font-semibold text-[#12263A] dark:text-[#E6EDF5]">
            Priority Split
          </h2>
          <div className="mt-3 flex h-3 w-full overflow-hidden rounded-full bg-[#EDF2F7] dark:bg-[#243445]">
            {lowCount > 0 && <div style={{ width: `${lowPct}%`, backgroundColor: PRIORITY_COLORS.low.hex }} className="h-full" />}
            {mediumCount > 0 && <div style={{ width: `${medPct}%`, backgroundColor: PRIORITY_COLORS.medium.hex }} className="h-full" />}
            {highCount > 0 && <div style={{ width: `${highPct}%`, backgroundColor: PRIORITY_COLORS.high.hex }} className="h-full" />}
          </div>
          <div className="mt-2.5 flex items-center justify-between text-[11px] text-[#60758B] dark:text-[#98AFC4]">
            <span className="inline-flex items-center gap-1.5 tabular-nums">
              <span className="h-2.5 w-2.5 rounded-[3px]" style={{ backgroundColor: PRIORITY_COLORS.low.hex }} /> Low ({lowCount})
            </span>
            <span className="inline-flex items-center gap-1.5 tabular-nums">
              <span className="h-2.5 w-2.5 rounded-[3px]" style={{ backgroundColor: PRIORITY_COLORS.medium.hex }} /> Med ({mediumCount})
            </span>
            <span className="inline-flex items-center gap-1.5 tabular-nums">
              <span className="h-2.5 w-2.5 rounded-[3px]" style={{ backgroundColor: PRIORITY_COLORS.high.hex }} /> High ({highCount})
            </span>
          </div>
        </section>

        <section className="rounded-2xl bg-white p-5 shadow-[0_4px_20px_rgba(14,78,123,0.05)] ring-1 ring-[#E4ECF3] lg:col-span-6 dark:bg-[#1B2632] dark:ring-[#263647]">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[13px] font-semibold text-[#12263A] dark:text-[#E6EDF5]">
              Next Pending
            </h2>
            <button
              type="button"
              onClick={onOpenTasksTab}
              className="text-[11px] font-semibold text-[#0E4E7B] hover:underline dark:text-[#66B2E2]"
            >
              View all
            </button>
          </div>
          {topPendingTasks.length === 0 ? (
            <p className="mt-2.5 text-xs text-[#7D90A4]">All caught up</p>
          ) : (
            <ul className="mt-2.5 space-y-1.5">
              {topPendingTasks.map((t) => {
                const pColor = PRIORITY_COLORS[t.priority];
                return (
                  <li key={t.id} className="flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex min-w-0 items-center gap-2">
                      <span className={`h-2 w-2 shrink-0 rounded-full ${pColor.dotClass}`} aria-hidden="true" />
                      <span
                        className={`truncate text-[#12263A] dark:text-[#E6EDF5] ${
                          privacyBlur ? 'blur-[4px] select-none' : ''
                        }`}
                      >
                        {t.title}
                      </span>
                    </span>
                    <span className={`shrink-0 text-[10px] font-semibold capitalize ${pColor.labelClass}`}>
                      {t.priority}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
