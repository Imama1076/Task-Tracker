import { FormEvent, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowDown,
  ArrowUp,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  Plus,
  Search,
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
import { formatShortHoursMinutes } from '../utils/storage';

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
  onSearchTasks?: (query: string) => void;
  onOpenCalendarTab: () => void;
  onOpenGoalsTab: () => void;
  onOpenHistoryTab: () => void;
  onOpenNewTask: () => void;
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

function buildArcPath(
  cx: number,
  cy: number,
  radius: number,
  startDeg: number,
  endDeg: number
): string {
  const clampedSpan = Math.min(359.99, Math.max(0, endDeg - startDeg));
  const startRad = ((startDeg - 90) * Math.PI) / 180;
  const endRad = ((startDeg + clampedSpan - 90) * Math.PI) / 180;
  const x1 = cx + radius * Math.cos(startRad);
  const y1 = cy + radius * Math.sin(startRad);
  const x2 = cx + radius * Math.cos(endRad);
  const y2 = cy + radius * Math.sin(endRad);
  const largeArc = clampedSpan > 180 ? 1 : 0;
  return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${radius} ${radius} 0 ${largeArc} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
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
  onSearchTasks,
  onOpenCalendarTab,
  onOpenGoalsTab,
  onOpenHistoryTab,
  onOpenNewTask,
}: DashboardOverviewProps) {
  const [summaryScope, setSummaryScope] = useState<'today' | 'week'>('today');
  const [donutScope, setDonutScope] = useState<'today' | 'week'>('today');
  const [chartSpan, setChartSpan] = useState<7 | 14 | 'all'>(7);
  const [hoveredDateKey, setHoveredDateKey] = useState<string | null>(null);
  const [hoveredBarDate, setHoveredBarDate] = useState<string | null>(null);
  const [searchText, setSearchText] = useState('');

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
  const adjustedCount = skipped + clientDeferred;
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

  // Helper for any historical date
  const getDayMetrics = (dateKey: string) => {
    if (dateKey === selectedDateKey) {
      return {
        total,
        completed,
        alternative,
        adjusted: adjustedCount,
        pending: pendingCount,
        done: positiveDone,
        seconds: totalTrackedSelectedSeconds,
      };
    }
    const entry = historyByDate[dateKey];
    if (!entry) {
      return { total: 0, completed: 0, alternative: 0, adjusted: 0, pending: 0, done: 0, seconds: 0 };
    }
    const sumTasks = entry.tasks.reduce((s, t) => s + (t.timeSpentSeconds ?? 0), 0);
    const done = entry.completedCount + entry.alternativeCount;
    const adjusted = entry.skippedCount + entry.deferredCount;
    const pending = Math.max(0, entry.totalCount - done - adjusted);
    return {
      total: entry.totalCount,
      completed: entry.completedCount,
      alternative: entry.alternativeCount,
      adjusted,
      pending,
      done,
      seconds: Math.max(entry.focusSeconds ?? 0, sumTasks),
    };
  };

  // Recent 7-day and 4-day series
  const last7Keys = useMemo(() => getRecentDateKeys(7, todayKey), [todayKey]);
  const last4Keys = useMemo(() => getRecentDateKeys(4, todayKey), [todayKey]);

  const weekTotals = useMemo(() => {
    return last7Keys.reduce(
      (acc, k) => {
        const m = getDayMetrics(k);
        return {
          total: acc.total + m.total,
          done: acc.done + m.done,
          pending: acc.pending + m.pending,
          adjusted: acc.adjusted + m.adjusted,
          seconds: acc.seconds + m.seconds,
        };
      },
      { total: 0, done: 0, pending: 0, adjusted: 0, seconds: 0 }
    );
  }, [last7Keys, historyByDate, selectedDateKey, tasks, totalTrackedSelectedSeconds]);

  // Summary card metrics
  const sumDone = summaryScope === 'today' ? positiveDone : weekTotals.done;
  const sumPending = summaryScope === 'today' ? pendingCount : weekTotals.pending;
  const sumTotal = summaryScope === 'today' ? total : weekTotals.total;
  const sumRate = sumTotal > 0 ? Math.round((sumDone / sumTotal) * 100) : 0;

  // Donut metrics
  const donutDone = donutScope === 'today' ? positiveDone : weekTotals.done;
  const donutTotal = donutScope === 'today' ? total : weekTotals.total;
  const donutRem = Math.max(0, donutTotal - donutDone);
  const donutDonePct = donutTotal > 0 ? Math.round((donutDone / donutTotal) * 100) : 0;
  const donutRemPct = donutTotal > 0 ? Math.max(0, 100 - donutDonePct) : 0;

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

  const svgW = 540;
  const svgH = 178;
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

  // Progress bar card (Top 3 active goals or status breakdown fallback)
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

  const progressBarItems =
    activeGoals.length > 0
      ? activeGoals.map((g, i) => {
          const pct =
            g.targetCount > 0 ? Math.min(100, Math.round((g.currentCount / g.targetCount) * 100)) : 0;
          return {
            id: g.id,
            label: g.title,
            meta: `${g.currentCount}/${g.targetCount}`,
            pct,
            tone: i === 1 ? 'warm' : 'brand',
            onClick: onOpenGoalsTab,
          };
        })
      : [
          {
            id: 'done',
            label: 'Completed tasks',
            meta: `${positiveDone}/${total}`,
            pct: total > 0 ? Math.round((positiveDone / total) * 100) : 0,
            tone: 'brand' as const,
            onClick: () => onOpenTasksWithStatus('completed'),
          },
          {
            id: 'pending',
            label: 'Pending to do',
            meta: `${pendingCount}/${total}`,
            pct: total > 0 ? Math.round((pendingCount / total) * 100) : 0,
            tone: 'warm' as const,
            onClick: () => onOpenTasksWithStatus('active'),
          },
          {
            id: 'adjusted',
            label: 'Adjusted / shifted',
            meta: `${adjustedCount}/${total}`,
            pct: total > 0 ? Math.round((adjustedCount / total) * 100) : 0,
            tone: 'mid' as const,
            onClick: () => onOpenTasksWithStatus('client_deferred'),
          },
        ];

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
      focusBlocks: Math.round((m.seconds / 1800) * 10) / 10, // 30m blocks so scale stays clean
      seconds: m.seconds,
    };
  });
  const maxBarVal = Math.max(
    4,
    ...weeklyBars.flatMap((b) => [b.completed, b.pending, b.focusBlocks])
  );

  // Horizontal stacked bars (Last 4 days)
  const recent4Rows = last4Keys.map((dk) => {
    const m = getDayMetrics(dk);
    const parsed = parseDateKey(dk);
    return {
      dateKey: dk,
      label: parsed.toLocaleDateString('en-US', { weekday: 'short' }).toUpperCase(),
      ...m,
    };
  });
  const maxRowTotal = Math.max(1, ...recent4Rows.map((r) => r.total));

  // Mini dual sparklines (right rail)
  const sparkFocus = last7Keys.map((dk, i) => {
    const secs = getDayMetrics(dk).seconds;
    return {
      x: 4 + (i / 6) * 204,
      y: 44 - Math.min(1, secs / 60 / Math.max(30, maxFocus)) * 36,
    };
  });
  const sparkDone = last7Keys.map((dk, i) => {
    const d = getDayMetrics(dk).done;
    return {
      x: 4 + (i / 6) * 204,
      y: 44 - Math.min(1, d / Math.max(4, maxDone)) * 36,
    };
  });
  const sparkFocusLine = buildSmoothPath(sparkFocus);
  const sparkFocusArea = `${sparkFocusLine} L 208 48 L 4 48 Z`;
  const sparkDoneLine = buildSmoothPath(sparkDone);
  const sparkDoneArea = `${sparkDoneLine} L 208 48 L 4 48 Z`;

  // Large center ring math
  const ringR = 54;
  const ringCirc = 2 * Math.PI * ringR;
  const ringOffset = ringCirc * (1 - Math.min(100, Math.max(0, adjustedRate)) / 100);

  // Priority split percentages
  const prioTotal = Math.max(1, highCount + mediumCount + lowCount);
  const lowPct = Math.round((lowCount / prioTotal) * 100);
  const medPct = Math.round((mediumCount / prioTotal) * 100);
  const highPct = Math.max(0, 100 - lowPct - medPct);

  // Donut slice geometry
  const doneDeg = donutTotal > 0 ? (donutDone / donutTotal) * 360 : 0;

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (onSearchTasks) {
      onSearchTasks(searchText.trim());
    } else {
      onOpenTasksTab();
    }
  };

  return (
    <div className="space-y-4">
      {/* Compact Header Utility Row — preserves button:nth-of-type(2) as primary #0E4E7B Add Task */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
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
                className={`max-w-[160px] truncate ${privacyBlur ? 'blur-[4px] select-none' : ''}`}
              >
                {activeTimerTaskTitle}
              </span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenCalendarTab}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#DCE5EE] bg-white px-3.5 py-1.5 text-xs font-medium text-[#3B526B] shadow-[0_1px_2px_rgba(14,78,123,0.05)] transition-colors hover:border-[#0E4E7B]/40 hover:text-[#0E4E7B] dark:border-[#2A3B4E] dark:bg-[#1B2632] dark:text-[#B9CADB] whitespace-nowrap"
          >
            <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Calendar</span>
          </button>

          <button
            type="button"
            onClick={onOpenNewTask}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#0E4E7B] px-4 py-1.5 text-xs font-semibold text-white shadow-[0_2px_6px_rgba(14,78,123,0.22)] transition-colors hover:bg-[#135D90] active:scale-[0.98] whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Add Task</span>
          </button>
        </div>
      </div>

      {/* Main Reference-Style Bento Grid */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12 xl:items-start">
        {/* LEFT 9-COLUMN MAIN BENTO AREA */}
        <div className="space-y-4 xl:col-span-9">
          {/* ROW 1: Up/Down Metrics | Mini Calendar | Slim Progress Bars */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3 md:items-stretch">
            {/* Card 1: Stacked Up/Down KPI Card */}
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
                  className="group text-left"
                >
                  <div className="flex items-center gap-2">
                    <ArrowUp className="h-5 w-5 text-[#0E4E7B] dark:text-[#66B2E2]" aria-hidden="true" />
                    <span className="text-[30px] font-bold leading-none tabular-nums text-[#12263A] transition-colors group-hover:text-[#0E4E7B] dark:text-white dark:group-hover:text-[#66B2E2]">
                      {sumDone}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-[#60758B] dark:text-[#8CA3B8]">
                    Completed tasks · {sumRate}% done rate
                  </p>
                </button>

                <div className="h-px bg-[#EDF2F7] dark:bg-[#263647]" />

                <button
                  type="button"
                  onClick={() => onOpenTasksWithStatus('active')}
                  className="group text-left"
                >
                  <div className="flex items-center gap-2">
                    <ArrowDown className="h-5 w-5 text-[#5A9BC2]" aria-hidden="true" />
                    <span className="text-[30px] font-bold leading-none tabular-nums text-[#12263A] transition-colors group-hover:text-[#2A72A1] dark:text-white dark:group-hover:text-[#7EB2D4]">
                      {sumPending}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-[#60758B] dark:text-[#8CA3B8]">
                    Pending to do · {summaryScope === 'today' ? selectedLabel : 'last 7 days'}
                  </p>
                </button>
              </div>
            </section>

            {/* Card 2: Interactive Mini Calendar Card */}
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

            {/* Card 3: Slim Horizontal Progress Bars */}
            <section className="flex flex-col justify-between rounded-2xl bg-white p-5 shadow-[0_4px_20px_rgba(14,78,123,0.05)] ring-1 ring-[#E4ECF3] dark:bg-[#1B2632] dark:ring-[#263647]">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[13px] font-semibold text-[#12263A] dark:text-[#E6EDF5]">
                  {activeGoals.length > 0 ? 'Active Goals' : 'Progress Mix'}
                </h2>
                <button
                  type="button"
                  onClick={activeGoals.length > 0 ? onOpenGoalsTab : onOpenTasksTab}
                  className="text-[11px] font-semibold text-[#0E4E7B] hover:underline dark:text-[#66B2E2]"
                >
                  {activeGoals.length > 0 ? 'All Goals' : 'Tasks'}
                </button>
              </div>

              <div className="mt-4 space-y-4">
                {progressBarItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={item.onClick}
                    className="group block w-full text-left"
                  >
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#EDF2F7] dark:bg-[#243445]">
                      <motion.div
                        initial={false}
                        animate={{ width: `${Math.max(item.pct > 0 ? 6 : 0, item.pct)}%` }}
                        transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
                        className={`h-full rounded-full ${
                          item.tone === 'warm'
                            ? 'bg-[#2A72A1]'
                            : item.tone === 'mid'
                            ? 'bg-[#85B8D6]'
                            : 'bg-[#0E4E7B]'
                        }`}
                      />
                    </div>
                    <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px]">
                      <span
                        className={`truncate text-[#60758B] group-hover:text-[#12263A] dark:text-[#98AFC4] dark:group-hover:text-white ${
                          privacyBlur ? 'blur-[4px] select-none' : ''
                        }`}
                      >
                        {item.label}
                      </span>
                      <span className="shrink-0 font-semibold tabular-nums text-[#12263A] dark:text-[#E6EDF5]">
                        {item.meta}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          </div>

          {/* ROW 2: Wide Dual Smooth Curve Chart (8 cols) | Big Progress Ring Card (4 cols) */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-stretch">
            {/* Dual Smooth Area/Line Chart */}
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
                      · <strong className="text-[#0E4E7B] dark:text-[#66B2E2]">{activeHoverNode.focusMins}m focus</strong> ·{' '}
                      <strong className="text-[#2A72A1] dark:text-[#9BC4DF]">{activeHoverNode.done} completed</strong>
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
                      {span === 'all' ? 'All time' : `${span}d`}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-3 w-full">
                <svg
                  viewBox={`0 0 ${svgW} ${svgH}`}
                  role="img"
                  aria-label="Dual focus and completed tasks trend chart"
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
                      stroke="#5A9BC2"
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
                            stroke="#5A9BC2"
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
                  <span className="h-[2.5px] w-5 rounded-full bg-[#5A9BC2]" />
                  <span>Completed Tasks</span>
                </span>
              </div>
            </section>

            {/* Tall Centered Big Progress Ring Card */}
            <section className="flex flex-col items-center justify-between rounded-2xl bg-white p-5 text-center shadow-[0_4px_20px_rgba(14,78,123,0.05)] ring-1 ring-[#E4ECF3] lg:col-span-4 dark:bg-[#1B2632] dark:ring-[#263647]">
              <div className="w-full text-left">
                <h2 className="text-[14px] font-semibold text-[#12263A] dark:text-[#E6EDF5]">
                  Daily Progress
                </h2>
                <p className="text-[11px] text-[#7D90A4] dark:text-[#8CA3B8]">
                  {selectedLabel} · {formatShortHoursMinutes(totalTrackedSelectedSeconds) || '0m'} focused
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
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-[32px] font-bold leading-none tabular-nums text-[#12263A] dark:text-white">
                    {adjustedRate}%
                  </span>
                </div>
              </div>

              <div className="w-full space-y-3">
                <p className="text-xs text-[#60758B] dark:text-[#98AFC4]">
                  {positiveDone} of {effectiveDenominator} tasks completed
                </p>
                <button
                  type="button"
                  onClick={onOpenTasksTab}
                  className="w-full rounded-full bg-[#0E4E7B] px-4 py-2 text-xs font-semibold text-white shadow-[0_3px_10px_rgba(14,78,123,0.22)] transition-colors hover:bg-[#135D90]"
                >
                  Open Daily Tasks
                </button>
              </div>
            </section>
          </div>

          {/* ROW 3: Horizontal Segmented Stacked Bars (5 cols) | Grouped Vertical Bars (7 cols) */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-stretch">
            {/* Horizontal Stacked Bars */}
            <section className="flex flex-col justify-between rounded-2xl bg-white p-5 shadow-[0_4px_20px_rgba(14,78,123,0.05)] ring-1 ring-[#E4ECF3] lg:col-span-5 dark:bg-[#1B2632] dark:ring-[#263647]">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[13px] font-semibold text-[#12263A] dark:text-[#E6EDF5]">
                  Last 4 Days Mix
                </h2>
                <button
                  type="button"
                  onClick={onOpenHistoryTab}
                  className="text-[11px] font-semibold text-[#0E4E7B] hover:underline dark:text-[#66B2E2]"
                >
                  Reports
                </button>
              </div>

              <div className="mt-4 space-y-3.5">
                {recent4Rows.map((row) => {
                  const pctDone = (row.completed / maxRowTotal) * 100;
                  const pctAlt = (row.alternative / maxRowTotal) * 100;
                  const pctAdj = (row.adjusted / maxRowTotal) * 100;
                  const pctPend = (row.pending / maxRowTotal) * 100;
                  return (
                    <button
                      key={row.dateKey}
                      type="button"
                      onClick={() => onSelectDateKey(row.dateKey)}
                      className="flex w-full items-center gap-3 text-left group"
                    >
                      <span className="w-8 shrink-0 text-[10px] font-semibold text-[#60758B] group-hover:text-[#0E4E7B] dark:text-[#98AFC4]">
                        {row.label}
                      </span>
                      <div className="flex h-3 flex-1 overflow-hidden rounded-full bg-[#F1F5F9] dark:bg-[#243445]">
                        {pctDone > 0 && (
                          <div style={{ width: `${pctDone}%` }} className="h-full bg-[#0E4E7B]" />
                        )}
                        {pctAlt > 0 && (
                          <div style={{ width: `${pctAlt}%` }} className="h-full bg-[#2A72A1]" />
                        )}
                        {pctAdj > 0 && (
                          <div style={{ width: `${pctAdj}%` }} className="h-full bg-[#5A9BC2]" />
                        )}
                        {pctPend > 0 && (
                          <div style={{ width: `${pctPend}%` }} className="h-full bg-[#B7D5E8] dark:bg-[#2F536E]" />
                        )}
                      </div>
                      <span className="w-6 shrink-0 text-right text-[11px] font-semibold tabular-nums text-[#3B526B] dark:text-[#B4C5D6]">
                        {row.total}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-center gap-3.5 text-[10px] font-medium text-[#60758B] dark:text-[#98AFC4]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-xs bg-[#0E4E7B]" /> Done
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-xs bg-[#2A72A1]" /> Alt
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-xs bg-[#5A9BC2]" /> Adjusted
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-xs bg-[#B7D5E8] dark:bg-[#2F536E]" /> Pending
                </span>
              </div>
            </section>

            {/* Grouped Vertical Bars (Sun–Sat warm coral-peach harmony matching ref) */}
            <section className="flex flex-col justify-between rounded-2xl bg-white p-5 shadow-[0_4px_20px_rgba(14,78,123,0.05)] ring-1 ring-[#E4ECF3] lg:col-span-7 dark:bg-[#1B2632] dark:ring-[#263647]">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[13px] font-semibold text-[#12263A] dark:text-[#E6EDF5]">
                  Weekly Activity
                </h2>
                <div className="flex items-center gap-3 text-[10px] font-medium text-[#60758B] dark:text-[#98AFC4]">
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2 w-2 rounded-xs bg-[#2A72A1]" /> Done
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2 w-2 rounded-xs bg-[#9BC4DF]" /> Pending
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2 w-2 rounded-xs bg-[#0E4E7B]" /> Focus
                  </span>
                </div>
              </div>

              <div className="mt-4 flex h-32 items-end justify-between gap-2 px-1">
                {weeklyBars.map((bar) => {
                  const isSelected = bar.dateKey === selectedDateKey;
                  const isHovered = bar.dateKey === hoveredBarDate;
                  const doneH = Math.max(bar.completed > 0 ? 12 : 4, Math.round((bar.completed / maxBarVal) * 96));
                  const pendH = Math.max(bar.pending > 0 ? 12 : 4, Math.round((bar.pending / maxBarVal) * 96));
                  const focusH = Math.max(bar.focusBlocks > 0 ? 12 : 4, Math.round((bar.focusBlocks / maxBarVal) * 96));
                  return (
                    <button
                      key={bar.dateKey}
                      type="button"
                      onClick={() => onSelectDateKey(bar.dateKey)}
                      onMouseEnter={() => setHoveredBarDate(bar.dateKey)}
                      onMouseLeave={() => setHoveredBarDate(null)}
                      title={`${bar.dayLabel}: ${bar.completed} done, ${bar.pending} pending, ${formatShortHoursMinutes(bar.seconds) || '0m'} focus`}
                      className={`flex flex-1 flex-col items-center gap-2 rounded-xl px-1 py-1 transition-colors ${
                        isSelected || isHovered
                          ? 'bg-[#F3F7FB] dark:bg-[#243445]/60'
                          : ''
                      }`}
                    >
                      <div className="flex h-24 items-end gap-1">
                        <span
                          style={{ height: `${doneH}px` }}
                          className="w-2 rounded-t-sm bg-[#2A72A1] transition-all sm:w-2.5"
                        />
                        <span
                          style={{ height: `${pendH}px` }}
                          className="w-2 rounded-t-sm bg-[#9BC4DF] transition-all sm:w-2.5 dark:bg-[#3A6584]"
                        />
                        <span
                          style={{ height: `${focusH}px` }}
                          className="w-2 rounded-t-sm bg-[#0E4E7B] transition-all sm:w-2.5 dark:bg-[#5BA8D8]"
                        />
                      </div>
                      <span
                        className={`text-[10px] ${
                          isSelected
                            ? 'font-bold text-[#0E4E7B] dark:text-[#66B2E2]'
                            : 'font-medium text-[#7D90A4]'
                        }`}
                      >
                        {bar.dayLabel}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>
        </div>

        {/* RIGHT 3-COLUMN STACK (Search Pill, Dual Sparkline Waves, Priority Bar, Split Donut) */}
        <div className="space-y-4 xl:col-span-3">
          {/* Search Pill */}
          <form
            onSubmit={handleSearchSubmit}
            className="flex items-center rounded-full bg-white p-1.5 pl-4 shadow-[0_4px_20px_rgba(14,78,123,0.05)] ring-1 ring-[#E4ECF3] dark:bg-[#1B2632] dark:ring-[#263647]"
          >
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Search tasks..."
              aria-label="Search tasks"
              className="min-w-0 flex-1 bg-transparent text-xs text-[#12263A] placeholder:text-[#8598AB] focus:outline-none dark:text-[#E6EDF5]"
            />
            <button
              type="submit"
              aria-label="Search tasks"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#0E4E7B] text-white transition-colors hover:bg-[#135D90]"
            >
              <Search className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </form>

          {/* Dual Sparkline Waves Card */}
          <section className="rounded-2xl bg-white p-5 shadow-[0_4px_20px_rgba(14,78,123,0.05)] ring-1 ring-[#E4ECF3] dark:bg-[#1B2632] dark:ring-[#263647]">
            <h2 className="text-[13px] font-semibold text-[#12263A] dark:text-[#E6EDF5]">
              7-Day Momentum
            </h2>
            <p className="mt-0.5 text-[11px] tabular-nums text-[#7D90A4] dark:text-[#8CA3B8]">
              {formatShortHoursMinutes(weekTotals.seconds) || '0m'} focused · {weekTotals.done} done
            </p>

            <div className="mt-4 space-y-3">
              <div>
                <div className="mb-1 flex items-center justify-between text-[10px] font-medium text-[#60758B] dark:text-[#98AFC4]">
                  <span>Focus rhythm</span>
                  <span className="tabular-nums text-[#0E4E7B] dark:text-[#66B2E2]">
                    {formatShortHoursMinutes(weekTotals.seconds) || '0m'}
                  </span>
                </div>
                <svg viewBox="0 0 212 50" className="h-12 w-full overflow-visible">
                  <defs>
                    <linearGradient id="sparkOcean" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#0E4E7B" stopOpacity="0.45" />
                      <stop offset="100%" stopColor="#0E4E7B" stopOpacity="0.06" />
                    </linearGradient>
                  </defs>
                  <path d={sparkFocusArea} fill="url(#sparkOcean)" />
                  <path d={sparkFocusLine} fill="none" stroke="#0E4E7B" strokeWidth="1.8" strokeLinecap="round" />
                </svg>
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between text-[10px] font-medium text-[#60758B] dark:text-[#98AFC4]">
                  <span>Completion rhythm</span>
                  <span className="tabular-nums text-[#2A72A1] dark:text-[#9BC4DF]">{weekTotals.done} tasks</span>
                </div>
                <svg viewBox="0 0 212 50" className="h-12 w-full overflow-visible">
                  <defs>
                    <linearGradient id="sparkOceanSoft" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#5A9BC2" stopOpacity="0.45" />
                      <stop offset="100%" stopColor="#5A9BC2" stopOpacity="0.06" />
                    </linearGradient>
                  </defs>
                  <path d={sparkDoneArea} fill="url(#sparkOceanSoft)" />
                  <path d={sparkDoneLine} fill="none" stroke="#5A9BC2" strokeWidth="1.8" strokeLinecap="round" />
                </svg>
              </div>
            </div>
          </section>

          {/* Single Segmented Priority Distribution Bar */}
          <section className="rounded-2xl bg-white p-5 shadow-[0_4px_20px_rgba(14,78,123,0.05)] ring-1 ring-[#E4ECF3] dark:bg-[#1B2632] dark:ring-[#263647]">
            <h2 className="text-[13px] font-semibold text-[#12263A] dark:text-[#E6EDF5]">
              Priority Split
            </h2>
            <div className="mt-3 flex h-3 w-full overflow-hidden rounded-full bg-[#EDF2F7] dark:bg-[#243445]">
              {lowCount > 0 && (
                <div style={{ width: `${lowPct}%` }} className="h-full bg-[#9BC4DF]" />
              )}
              {mediumCount > 0 && (
                <div style={{ width: `${medPct}%` }} className="h-full bg-[#4F93BD]" />
              )}
              {highCount > 0 && (
                <div style={{ width: `${highPct}%` }} className="h-full bg-[#0E4E7B]" />
              )}
            </div>
            <div className="mt-2.5 flex items-center justify-between text-[11px] text-[#60758B] dark:text-[#98AFC4]">
              <span className="inline-flex items-center gap-1.5 tabular-nums">
                <span className="h-2 w-2 rounded-xs bg-[#9BC4DF]" /> Low ({lowCount})
              </span>
              <span className="inline-flex items-center gap-1.5 tabular-nums">
                <span className="h-2 w-2 rounded-xs bg-[#4F93BD]" /> Med ({mediumCount})
              </span>
              <span className="inline-flex items-center gap-1.5 tabular-nums">
                <span className="h-2 w-2 rounded-xs bg-[#0E4E7B]" /> High ({highCount})
              </span>
            </div>
          </section>

          {/* 2-Tone Split Donut Chart */}
          <section className="rounded-2xl bg-white p-5 shadow-[0_4px_20px_rgba(14,78,123,0.05)] ring-1 ring-[#E4ECF3] dark:bg-[#1B2632] dark:ring-[#263647]">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[13px] font-semibold text-[#12263A] dark:text-[#E6EDF5]">
                Completion Split
              </h2>
              <button
                type="button"
                onClick={() => setDonutScope((s) => (s === 'today' ? 'week' : 'today'))}
                className="rounded-full border border-[#DCE5EE] bg-[#F5F8FB] px-2.5 py-0.5 text-[11px] font-medium text-[#4F647A] transition-colors hover:border-[#0E4E7B]/40 hover:text-[#0E4E7B] dark:border-[#2A3B4E] dark:bg-[#141E28] dark:text-[#A3B8CC]"
              >
                {donutScope === 'today' ? 'Today' : 'Week'}
              </button>
            </div>

            <div className="relative mx-auto mt-3 flex h-40 w-40 items-center justify-center">
              <svg viewBox="0 0 140 140" className="h-full w-full">
                {donutTotal === 0 ? (
                  <circle
                    cx="70"
                    cy="70"
                    r="50"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="16"
                    className="text-[#EDF2F7] dark:text-[#243445]"
                  />
                ) : (
                  <>
                    {doneDeg > 0 && (
                      <path
                        d={buildArcPath(70, 70, 50, 0, doneDeg)}
                        fill="none"
                        stroke="#0E4E7B"
                        strokeWidth="16"
                      />
                    )}
                    {doneDeg < 360 && (
                      <path
                        d={buildArcPath(70, 70, 50, doneDeg, 360)}
                        fill="none"
                        stroke="#85B8D6"
                        strokeWidth="16"
                      />
                    )}
                    {doneDeg > 2 && doneDeg < 358 && (
                      <>
                        <line
                          x1="70"
                          y1="10"
                          x2="70"
                          y2="30"
                          stroke="currentColor"
                          strokeWidth="2.5"
                          className="text-white dark:text-[#1B2632]"
                        />
                        <line
                          x1={70 + 40 * Math.cos(((doneDeg - 90) * Math.PI) / 180)}
                          y1={70 + 40 * Math.sin(((doneDeg - 90) * Math.PI) / 180)}
                          x2={70 + 60 * Math.cos(((doneDeg - 90) * Math.PI) / 180)}
                          y2={70 + 60 * Math.sin(((doneDeg - 90) * Math.PI) / 180)}
                          stroke="currentColor"
                          strokeWidth="2.5"
                          className="text-white dark:text-[#1B2632]"
                        />
                      </>
                    )}
                  </>
                )}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center leading-tight">
                <span className="text-base font-bold tabular-nums text-[#0E4E7B] dark:text-[#66B2E2]">
                  {donutDonePct}%
                </span>
                <span className="text-[10px] text-[#7D90A4]">done</span>
                <div className="my-1 h-px w-8 bg-[#DCE5EE] dark:bg-[#2A3B4E]" />
                <span className="text-xs font-bold tabular-nums text-[#4F93BD] dark:text-[#9BC4DF]">
                  {donutRemPct}%
                </span>
                <span className="text-[10px] text-[#7D90A4]">left</span>
              </div>
            </div>

            <div className="mt-2 flex items-center justify-between text-[11px] text-[#60758B] dark:text-[#98AFC4]">
              <span className="tabular-nums font-medium text-[#0E4E7B] dark:text-[#66B2E2]">
                {donutDone} completed
              </span>
              <span className="tabular-nums font-medium text-[#4F93BD] dark:text-[#9BC4DF]">
                {donutRem} remaining
              </span>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
