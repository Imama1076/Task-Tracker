import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Briefcase,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Columns3,
  FileText,
  Layers,
  LayoutList,
  Moon,
  Pause,
  Play,
  Plus,
  Repeat,
  RotateCcw,
  Search,
  Target,
  Trash2,
  X,
} from 'lucide-react';
import { BackupSettingsView } from './components/BackupSettingsView';
import {
  ActiveBreakSession,
  BreakTimerBanner,
  playBreakChime,
} from './components/BreakTimerBanner';
import { CalendarView } from './components/CalendarView';
import { DailyNotesPanel } from './components/DailyNotesPanel';
import { DailyReflectionCard } from './components/DailyReflectionCard';
import { DashboardOverview } from './components/DashboardOverview';
import { DayOverridesView } from './components/DayOverridesView';
import { DaySummaryRail } from './components/DaySummaryRail';
import {
  GoalCheckInModal,
  GoalCheckInSubmission,
} from './components/GoalCheckInModal';
import { HistoryAnalyticsView } from './components/HistoryAnalyticsView';
import { PrivacyLockScreen } from './components/PrivacyLockScreen';
import { Sidebar } from './components/Sidebar';
import { TaskComposerModal } from './components/TaskComposerModal';
import { TaskItem } from './components/TaskItem';
import { TopBar } from './components/TopBar';
import { WaterTrackerCard } from './components/WaterTrackerCard';
import { WeeklyGoalsView } from './components/WeeklyGoalsView';
import {
  AppState,
  DailyHistoryTaskSnapshot,
  FullDayOverride,
  OneOffTask,
  Priority,
  PriorityFilter,
  RecurringDayOverride,
  SortOption,
  StatusFilter,
  StickyNoteColor,
  TaskCategory,
  TaskPerformanceRating,
  TaskType,
  TypeFilter,
  UnifiedTaskView,
  WeeklyGoal,
  WorkspaceTab,
} from './types/tracker';
import {
  formatReadableDate,
  getLocalDateKey,
  getWeekRangeLabel,
  getWeekStartKey,
  parseDateKey,
  shiftDateKey,
} from './utils/date';
import {
  applyDateRollover,
  buildDailySnapshot,
  calculateStreak,
  createEmptyState,
  createId,
  formatFocusDuration,
  formatShortHoursMinutes,
  getEffectiveRecurringTask,
  getPastDayBaseTasks,
  loadAppState,
  recomputeDailyHistoryEntry,
  saveAppState,
} from './utils/storage';

const PRIORITY_RANK: Record<Priority, number> = {
  high: 0,
  medium: 1,
  low: 2,
};

const STATUS_RANK: Record<UnifiedTaskView['status'], number> = {
  active: 0,
  alternative: 1,
  client_deferred: 2,
  skipped: 3,
  completed: 4,
};

export default function App() {
  const [initialLoad] = useState(() => loadAppState());
  const [state, setState] = useState<AppState>(initialLoad.state);
  const [isLocked, setIsLocked] = useState<boolean>(() =>
    Boolean(initialLoad.state.settings.passcodeHash && initialLoad.state.settings.passcodeSalt)
  );
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('dashboard');
  const [dashboardDateKey, setDashboardDateKey] = useState<string>(
    () => initialLoad.state.lastActiveDate
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [overrideInitialDate, setOverrideInitialDate] = useState<string | undefined>(undefined);
  const [isNewTaskModalOpen, setIsNewTaskModalOpen] = useState(false);
  const [isAfterMidnight, setIsAfterMidnight] = useState<boolean>(() => new Date().getHours() < 6);
  const [midnightNoticeDismissed, setMidnightNoticeDismissed] = useState(false);
  const [currentHour, setCurrentHour] = useState<number>(() => new Date().getHours());
  const [goalCheckInPrompt, setGoalCheckInPrompt] = useState<{
    dateKey: string;
    triggerReason: 'previous_day' | 'tasks_done' | 'end_of_day';
    isMandatory: boolean;
  } | null>(null);
  const [sameDayGoalPromptDismissedDate, setSameDayGoalPromptDismissedDate] = useState<
    string | null
  >(null);

  // General TopBar timer (persisted in state.activeGeneralTimer so it survives reloads/shutdowns)
  const [generalTimerRunning, setGeneralTimerRunning] = useState<boolean>(() =>
    Boolean(initialLoad.state.activeGeneralTimer)
  );

  // Adjustable work-to-break cycle & active break session
  const [cycleFocusSeconds, setCycleFocusSeconds] = useState(0);
  const [breakSession, setBreakSession] = useState<ActiveBreakSession | null>(null);
  const focusLastTickMsRef = useRef<number | null>(null);
  const breakLastTickMsRef = useRef<number | null>(null);
  const cycleFocusRef = useRef<number>(0);

  // Quick-add inline bar state
  const [quickTitle, setQuickTitle] = useState('');
  const [quickType, setQuickType] = useState<TaskType>('one-off');
  const [quickCategory, setQuickCategory] = useState<TaskCategory>('general');
  const [quickPriority, setQuickPriority] = useState<Priority>('medium');
  const [inlineCreateOpen, setInlineCreateOpen] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});

  // Filters & sorting
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [priorityFilter, setPriorityFilter] = useState<PriorityFilter>('all');
  const [sortBy, setSortBy] = useState<SortOption>('priority');
  const [taskViewMode, setTaskViewMode] = useState<'list' | 'board'>('list');

  const [toastMessage, setToastMessage] = useState<string | null>(() => {
    if (initialLoad.rolledOverDay && initialLoad.recoveredTimerSeconds > 0) {
      return `New day started — saved ${formatShortHoursMinutes(
        initialLoad.recoveredTimerSeconds
      )} from your previous session.`;
    }
    if (initialLoad.rolledOverDay) {
      return 'New day started — recurring checklist refreshed.';
    }
    if (initialLoad.recoveredTimerSeconds > 0) {
      const stillRunning = Boolean(
        initialLoad.state.activeTaskTimer || initialLoad.state.activeGeneralTimer
      );
      return stillRunning
        ? `Recovered ${formatShortHoursMinutes(
            initialLoad.recoveredTimerSeconds
          )} while away — timer is still running.`
        : `Recovered ${formatShortHoursMinutes(
            initialLoad.recoveredTimerSeconds
          )} from your previous session.`;
    }
    return null;
  });

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 3400);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  // Sync theme class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (state.settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [state.settings.theme]);

  // Persist to localStorage on every state update
  useEffect(() => {
    saveAppState(state);
  }, [state]);

  // Helper to update state while keeping today's live history snapshot accurate
  const updateStateWithSnapshot = useCallback(
    (updater: (prev: AppState) => AppState) => {
      setState((prev) => {
        const next = updater(prev);
        const todayKey = next.lastActiveDate;
        const todaySnapshot = buildDailySnapshot(
          todayKey,
          next.recurringTasks,
          next.oneOffTasks,
          next.recurringOverridesByDate,
          next.focusSecondsByDate[todayKey] ?? 0,
          next.fullDayOverridesByDate
        );
        return {
          ...next,
          historyByDate: {
            ...next.historyByDate,
            [todayKey]: todaySnapshot,
          },
        };
      });
    },
    []
  );

  const applyFocusSecondsDelta = useCallback(
    (
      prev: AppState,
      deltaSeconds: number,
      nowMs: number,
      options?: { stopActiveTimer?: boolean }
    ): AppState => {
      const safeDelta = Math.max(0, Math.min(86400, Math.floor(deltaSeconds)));
      const todayKey = prev.lastActiveDate;
      const timerDateKey = prev.activeTaskTimer?.dateKey ?? todayKey;
      const shouldStop = Boolean(options?.stopActiveTimer);

      if (safeDelta === 0 && !shouldStop) {
        return prev;
      }

      // Continuing a previous day's task timer (e.g. post-midnight work)
      if (prev.activeTaskTimer && timerDateKey < todayKey) {
        const { taskId } = prev.activeTaskTimer;
        const baseTasks = getPastDayBaseTasks(prev, timerDateKey);
        const nextTasks = baseTasks.map((t) =>
          t.id === taskId
            ? {
                ...t,
                timeSpentSeconds: Math.min(86400, (t.timeSpentSeconds ?? 0) + safeDelta),
              }
            : t
        );
        const prevFocus =
          prev.focusSecondsByDate[timerDateKey] ??
          prev.historyByDate[timerDateKey]?.focusSeconds ??
          0;
        const taskSum = nextTasks.reduce((s, t) => s + (t.timeSpentSeconds ?? 0), 0);
        const nextFocus = Math.min(86400, Math.max(taskSum, prevFocus + safeDelta));
        const updatedEntry = recomputeDailyHistoryEntry(timerDateKey, nextTasks, nextFocus);
        const nextActiveTimer = shouldStop
          ? null
          : { ...prev.activeTaskTimer, lastCheckpointMs: nowMs };

        return {
          ...prev,
          activeTaskTimer: nextActiveTimer,
          activeGeneralTimer: shouldStop ? null : prev.activeGeneralTimer ?? null,
          focusSecondsByDate: {
            ...prev.focusSecondsByDate,
            [timerDateKey]: updatedEntry.focusSeconds,
          },
          historyByDate: {
            ...prev.historyByDate,
            [timerDateKey]: updatedEntry,
          },
        };
      }

      let nextRecurring = prev.recurringTasks;
      let nextOneOffs = prev.oneOffTasks;
      let nextActiveTimer = prev.activeTaskTimer;
      let nextGeneralTimer = prev.activeGeneralTimer ?? null;

      if (prev.activeTaskTimer) {
        const { taskId, taskType } = prev.activeTaskTimer;
        if (safeDelta > 0) {
          if (taskType === 'recurring') {
            nextRecurring = prev.recurringTasks.map((t) =>
              t.id === taskId
                ? {
                    ...t,
                    timeSpentSeconds: Math.min(86400, (t.timeSpentSeconds ?? 0) + safeDelta),
                  }
                : t
            );
          } else {
            nextOneOffs = prev.oneOffTasks.map((t) =>
              t.id === taskId
                ? {
                    ...t,
                    timeSpentSeconds: Math.min(86400, (t.timeSpentSeconds ?? 0) + safeDelta),
                  }
                : t
            );
          }
        }

        nextActiveTimer = shouldStop
          ? null
          : { ...prev.activeTaskTimer, lastCheckpointMs: nowMs };
      }

      if (nextGeneralTimer) {
        nextGeneralTimer = shouldStop
          ? null
          : { ...nextGeneralTimer, lastCheckpointMs: nowMs };
      }

      const taskSecsSum =
        nextRecurring.reduce((s, t) => s + (t.timeSpentSeconds ?? 0), 0) +
        nextOneOffs
          .filter((t) => !t.archived && t.scheduledDate <= todayKey)
          .reduce((s, t) => s + (t.timeSpentSeconds ?? 0), 0);

      const prevExtra = prev.focusSecondsByDate[todayKey] ?? 0;
      const nextFocusSeconds = Math.min(86400, Math.max(taskSecsSum, prevExtra + safeDelta));

      const nextSnapshot = buildDailySnapshot(
        todayKey,
        nextRecurring,
        nextOneOffs,
        prev.recurringOverridesByDate,
        nextFocusSeconds,
        prev.fullDayOverridesByDate
      );

      return {
        ...prev,
        recurringTasks: nextRecurring,
        oneOffTasks: nextOneOffs,
        activeTaskTimer: nextActiveTimer,
        activeGeneralTimer: nextGeneralTimer,
        focusSecondsByDate: {
          ...prev.focusSecondsByDate,
          [todayKey]: nextFocusSeconds,
        },
        historyByDate: {
          ...prev.historyByDate,
          [todayKey]: nextSnapshot,
        },
      };
    },
    []
  );

  // Flush exact checkpoint timestamp & elapsed seconds synchronously on tab close / pagehide / shutdown
  useEffect(() => {
    const flushCheckpoint = () => {
      setState((prev) => {
        if (!prev.activeTaskTimer && !prev.activeGeneralTimer) return prev;
        const nowMs = Date.now();
        const fallbackCheckpoint =
          prev.activeTaskTimer?.lastCheckpointMs ??
          prev.activeGeneralTimer?.lastCheckpointMs ??
          nowMs;
        const lastMs = focusLastTickMsRef.current ?? fallbackCheckpoint;
        const deltaSec = Math.max(0, Math.floor((nowMs - lastMs) / 1000));
        if (deltaSec > 0) {
          focusLastTickMsRef.current = lastMs + deltaSec * 1000;
        }
        const synced = applyFocusSecondsDelta(prev, deltaSec, nowMs);
        saveAppState(synced);
        return synced;
      });
    };
    window.addEventListener('beforeunload', flushCheckpoint);
    window.addEventListener('pagehide', flushCheckpoint);
    return () => {
      window.removeEventListener('beforeunload', flushCheckpoint);
      window.removeEventListener('pagehide', flushCheckpoint);
    };
  }, [applyFocusSecondsDelta]);

  // Check every 30s (and on tab return) for midnight local date rollover while keeping active timers alive
  useEffect(() => {
    const checkRollover = () => {
      const nowH = new Date().getHours();
      setIsAfterMidnight(nowH < 6);
      setCurrentHour(nowH);
      const todayKey = getLocalDateKey();
      const weekKey = getWeekStartKey();
      setState((prev) => {
        if (prev.lastActiveDate === todayKey && prev.lastActiveWeek === weekKey) {
          return prev;
        }
        const { state: rolled, rolledOverDay } = applyDateRollover(prev, todayKey, weekKey, {
          preserveActiveTimer: true,
        });
        if (rolledOverDay) {
          setMidnightNoticeDismissed(false);
          showToast(
            rolled.activeTaskTimer
              ? 'Midnight passed — your running timer continues on yesterday’s session.'
              : 'New day started — recurring tasks reset automatically.'
          );
        }
        return rolled;
      });
    };
    const id = window.setInterval(checkRollover, 30000);
    document.addEventListener('visibilitychange', checkRollover);
    window.addEventListener('focus', checkRollover);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', checkRollover);
      window.removeEventListener('focus', checkRollover);
    };
  }, [showToast]);

  const todayKey = state.lastActiveDate;
  const currentWeekStart = state.lastActiveWeek;
  const todayFocusSeconds = state.focusSecondsByDate[todayKey] ?? 0;

  // Keep selected dashboardDateKey valid when today rolls over
  useEffect(() => {
    setDashboardDateKey((cur) => (cur > todayKey ? todayKey : cur));
  }, [todayKey]);

  // Build unified daily task list
  const unifiedTasks: UnifiedTaskView[] = useMemo(() => {
    const recurring: UnifiedTaskView[] = state.recurringTasks
      .map((t) => getEffectiveRecurringTask(t, todayKey, state.recurringOverridesByDate))
      .filter((t) => !t.hiddenForDay)
      .map((t) => ({
        id: t.id,
        title: t.title,
        type: 'recurring',
        category: t.category,
        priority: t.priority,
        status: t.status,
        timeSpentSeconds: t.timeSpentSeconds ?? 0,
        targetMinutes: t.targetMinutes,
        createdAt: t.createdAt,
        completedAt: t.completedAt,
        alternativeText: t.alternativeText,
        justification: t.justification,
        comments: t.comments,
        performanceRating: t.performanceRating,
        deferredByTaskId: t.deferredByTaskId,
        hasTodayOverride: t.hasTodayOverride,
      }));

    const oneOffs: UnifiedTaskView[] = state.oneOffTasks
      .filter((t) => !t.archived && t.scheduledDate <= todayKey)
      .map((t) => ({
        id: t.id,
        title: t.title,
        type: 'one-off',
        category: t.category,
        priority: t.priority,
        status: t.status,
        timeSpentSeconds: t.timeSpentSeconds ?? 0,
        targetMinutes: t.targetMinutes,
        scheduledDate: t.scheduledDate,
        createdAt: t.createdAt,
        completedAt: t.completedAt,
        alternativeText: t.alternativeText,
        justification: t.justification,
        comments: t.comments,
        performanceRating: t.performanceRating,
        deferredByTaskId: t.deferredByTaskId,
      }));

    const allTasks = [...recurring, ...oneOffs];
    const fullOverride = state.fullDayOverridesByDate?.[todayKey];
    if (fullOverride && !fullOverride.includeDailyTasks) {
      if (fullOverride.mode === 'text') return [];
      return oneOffs.filter((t) =>
        fullOverride.taskId
          ? t.id === fullOverride.taskId
          : t.scheduledDate === todayKey && t.title === fullOverride.content
      );
    }
    return allTasks;
  }, [
    state.recurringTasks,
    state.oneOffTasks,
    state.recurringOverridesByDate,
    state.fullDayOverridesByDate,
    todayKey,
  ]);

  const targetChecklistDate = dashboardDateKey;
  const isChecklistPastDay = targetChecklistDate < todayKey;
  const isChecklistFutureDay = targetChecklistDate > todayKey;

  const lastRecordedPastDate = useMemo(() => {
    return Object.keys(state.historyByDate)
      .filter((k) => {
        if (k >= todayKey) return false;
        const entry = state.historyByDate[k];
        return Boolean(entry && (entry.tasks.length > 0 || (entry.focusSeconds ?? 0) > 0));
      })
      .sort((a, b) => (a < b ? 1 : -1))[0];
  }, [state.historyByDate, todayKey]);

  const dashboardPastTasks: UnifiedTaskView[] = useMemo(() => {
    if (dashboardDateKey >= todayKey) return [];
    const baseTasks = getPastDayBaseTasks(state, dashboardDateKey);
    return baseTasks.map((t) => ({
      id: t.id,
      title: t.title,
      type: t.type,
      category: t.category,
      priority: t.priority,
      status: t.status,
      timeSpentSeconds: t.timeSpentSeconds ?? 0,
      targetMinutes: t.targetMinutes,
      scheduledDate: dashboardDateKey,
      createdAt: `${dashboardDateKey}T00:00:00.000Z`,
      completedAt: t.completedAt,
      alternativeText: t.alternativeText,
      justification: t.justification,
      comments: t.comments,
      performanceRating: t.performanceRating,
    }));
  }, [dashboardDateKey, todayKey, state]);

  const dashboardFutureTasks: UnifiedTaskView[] = useMemo(() => {
    if (dashboardDateKey <= todayKey) return [];
    const oneOffs: UnifiedTaskView[] = state.oneOffTasks
      .filter((t) => !t.archived && t.scheduledDate === dashboardDateKey)
      .map((t) => ({
        id: t.id,
        title: t.title,
        type: 'one-off',
        category: t.category,
        priority: t.priority,
        status: t.status,
        timeSpentSeconds: 0,
        targetMinutes: t.targetMinutes,
        scheduledDate: t.scheduledDate,
        createdAt: t.createdAt,
        comments: t.comments,
      }));

    const fullOverride = state.fullDayOverridesByDate?.[dashboardDateKey];
    if (fullOverride && !fullOverride.includeDailyTasks) {
      if (fullOverride.mode === 'text') return [];
      return oneOffs.filter((t) =>
        fullOverride.taskId
          ? t.id === fullOverride.taskId
          : t.scheduledDate === dashboardDateKey && t.title === fullOverride.content
      );
    }

    const recurring: UnifiedTaskView[] = state.recurringTasks
      .map((t) => getEffectiveRecurringTask(t, dashboardDateKey, state.recurringOverridesByDate))
      .filter((t) => !t.hiddenForDay)
      .map((t) => ({
        id: t.id,
        title: t.title,
        type: 'recurring',
        category: t.category,
        priority: t.priority,
        status: 'active',
        timeSpentSeconds: 0,
        targetMinutes: t.targetMinutes,
        createdAt: t.createdAt,
        hasTodayOverride: t.hasTodayOverride,
      }));

    return [...recurring, ...oneOffs];
  }, [
    dashboardDateKey,
    todayKey,
    state.recurringTasks,
    state.oneOffTasks,
    state.recurringOverridesByDate,
    state.fullDayOverridesByDate,
  ]);

  const dashboardTasks =
    dashboardDateKey < todayKey
      ? dashboardPastTasks
      : dashboardDateKey > todayKey
      ? dashboardFutureTasks
      : unifiedTasks;
  const dashboardFocusSeconds =
    dashboardDateKey > todayKey
      ? 0
      : dashboardDateKey < todayKey
      ? Math.max(
          dashboardPastTasks.reduce((s, t) => s + (t.timeSpentSeconds ?? 0), 0),
          state.historyByDate[dashboardDateKey]?.focusSeconds ??
            state.focusSecondsByDate[dashboardDateKey] ??
            0
        )
      : todayFocusSeconds;

  const checklistSourceTasks = isChecklistPastDay
    ? dashboardPastTasks
    : isChecklistFutureDay
    ? dashboardFutureTasks
    : unifiedTasks;

  const activeTimerDateKey = state.activeTaskTimer?.dateKey ?? todayKey;
  const isPastDayTimerRunning = Boolean(state.activeTaskTimer && activeTimerDateKey < todayKey);

  const activeTimerTask: UnifiedTaskView | undefined = useMemo(() => {
    if (!state.activeTaskTimer) return undefined;
    if (activeTimerDateKey < todayKey) {
      const found = getPastDayBaseTasks(state, activeTimerDateKey).find(
        (t) => t.id === state.activeTaskTimer?.taskId
      );
      if (!found) return undefined;
      return {
        id: found.id,
        title: found.title,
        type: found.type,
        category: found.category,
        priority: found.priority,
        status: found.status,
        timeSpentSeconds: found.timeSpentSeconds ?? 0,
        targetMinutes: found.targetMinutes,
        scheduledDate: activeTimerDateKey,
        createdAt: `${activeTimerDateKey}T00:00:00.000Z`,
        completedAt: found.completedAt,
        alternativeText: found.alternativeText,
        justification: found.justification,
        comments: found.comments,
        performanceRating: found.performanceRating,
      };
    }
    return unifiedTasks.find((t) => t.id === state.activeTaskTimer?.taskId);
  }, [state, activeTimerDateKey, todayKey, unifiedTasks]);

  const activeTimerTaskDateLabel = isPastDayTimerRunning
    ? formatReadableDate(activeTimerDateKey, todayKey)
    : undefined;

  const topBarFocusSeconds = isPastDayTimerRunning
    ? Math.max(
        (state.historyByDate[activeTimerDateKey]?.tasks ?? []).reduce(
          (sum, t) => sum + (t.timeSpentSeconds ?? 0),
          0
        ),
        state.historyByDate[activeTimerDateKey]?.focusSeconds ??
          state.focusSecondsByDate[activeTimerDateKey] ??
          0
      )
    : todayFocusSeconds;

  const weekRangeLabel = useMemo(
    () => getWeekRangeLabel(currentWeekStart),
    [currentWeekStart]
  );

  const weeklyDayBreakdown = useMemo(() => {
    const todayTaskSum =
      state.recurringTasks.reduce((s, t) => s + (t.timeSpentSeconds ?? 0), 0) +
      state.oneOffTasks
        .filter((t) => !t.archived && t.scheduledDate <= todayKey)
        .reduce((s, t) => s + (t.timeSpentSeconds ?? 0), 0);

    return Array.from({ length: 7 }, (_, i) => {
      const dk = shiftDateKey(currentWeekStart, i);
      const label = parseDateKey(dk).toLocaleDateString('en-US', { weekday: 'short' });
      let seconds = 0;
      if (dk === todayKey) {
        seconds = Math.max(todayFocusSeconds, todayTaskSum);
      } else if (dk < todayKey) {
        const entry = state.historyByDate[dk];
        const taskSum = (entry?.tasks ?? []).reduce(
          (s, t) => s + (t.timeSpentSeconds ?? 0),
          0
        );
        seconds = Math.max(
          state.focusSecondsByDate[dk] ?? 0,
          entry?.focusSeconds ?? 0,
          taskSum
        );
      }
      return {
        dateKey: dk,
        label,
        seconds,
        isToday: dk === todayKey,
      };
    });
  }, [
    currentWeekStart,
    todayKey,
    todayFocusSeconds,
    state.recurringTasks,
    state.oneOffTasks,
    state.historyByDate,
    state.focusSecondsByDate,
  ]);

  const weeklyFocusSeconds = useMemo(
    () => weeklyDayBreakdown.reduce((sum, d) => sum + d.seconds, 0),
    [weeklyDayBreakdown]
  );

  // Keep browser tab title informative while timer or break runs in the background
  useEffect(() => {
    if (breakSession) {
      if (breakSession.mode === 'reminder') {
        const displaySec = activeTimerTask
          ? activeTimerTask.timeSpentSeconds
          : topBarFocusSeconds;
        document.title = `Break reminder · ${formatFocusDuration(displaySec)} — TaskSession`;
        return;
      }
      const remMins = Math.ceil(breakSession.remainingSeconds / 60);
      const extraMins = Math.floor(breakSession.elapsedSinceBreakStarted / 60);
      if (breakSession.completed) {
        document.title =
          extraMins >= 1
            ? `Break done (+${extraMins}m waiting) — TaskSession`
            : 'Break done — TaskSession';
      } else {
        document.title = `Break ${remMins}m left — TaskSession`;
      }
      return;
    }

    if (state.activeTaskTimer || generalTimerRunning) {
      const displaySec = activeTimerTask
        ? activeTimerTask.timeSpentSeconds
        : topBarFocusSeconds;
      const taskLabel =
        activeTimerTask && !state.settings.privacyBlur
          ? ` · ${activeTimerTask.title.slice(0, 28)}`
          : '';
      document.title = `${formatFocusDuration(displaySec)}${taskLabel} — TaskSession`;
      return;
    }

    document.title = 'TaskSession — Daily & Weekly Task Manager';
  }, [
    breakSession,
    state.activeTaskTimer,
    generalTimerRunning,
    activeTimerTask,
    topBarFocusSeconds,
    state.settings.privacyBlur,
  ]);

  const activeHighClientTasks = useMemo(
    () =>
      checklistSourceTasks.filter(
        (t) => t.priority === 'high' && t.category === 'client' && t.status === 'active'
      ),
    [checklistSourceTasks]
  );

  const adjustableLowerTasks = useMemo(
    () =>
      checklistSourceTasks.filter(
        (t) =>
          t.status === 'active' &&
          !(t.priority === 'high' && t.category === 'client') &&
          (t.priority === 'low' || t.priority === 'medium')
      ),
    [checklistSourceTasks]
  );

  const filteredTasks = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return checklistSourceTasks
      .filter((t) => {
        if (statusFilter !== 'all' && t.status !== statusFilter) return false;
        if (typeFilter === 'client' && t.category !== 'client') return false;
        if (
          (typeFilter === 'recurring' || typeFilter === 'one-off') &&
          t.type !== typeFilter
        )
          return false;
        if (priorityFilter !== 'all' && t.priority !== priorityFilter) return false;
        if (
          query &&
          !t.title.toLowerCase().includes(query) &&
          !t.comments?.some((c) => c.text.toLowerCase().includes(query))
        )
          return false;
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'priority') {
          if (a.status === 'completed' && b.status !== 'completed') return 1;
          if (a.status !== 'completed' && b.status === 'completed') return -1;
          const pDiff = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
          if (pDiff !== 0) return pDiff;
          return a.createdAt < b.createdAt ? -1 : 1;
        }
        if (sortBy === 'status') {
          const sDiff = STATUS_RANK[a.status] - STATUS_RANK[b.status];
          if (sDiff !== 0) return sDiff;
          return PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
        }
        return a.createdAt < b.createdAt ? 1 : -1;
      });
  }, [checklistSourceTasks, statusFilter, typeFilter, priorityFilter, searchQuery, sortBy]);

  const streak = useMemo(
    () => calculateStreak(state.historyByDate, todayKey),
    [state.historyByDate, todayKey]
  );

  // Mutate a previous day's history snapshot & focus time cleanly
  const mutatePastDayTasks = useCallback(
    (
      dateKey: string,
      updater: (
        tasks: DailyHistoryTaskSnapshot[],
        prevFocusSeconds: number
      ) => { tasks: DailyHistoryTaskSnapshot[]; nextFocusSeconds?: number }
    ) => {
      setState((prev) => {
        const existingEntry = prev.historyByDate[dateKey];
        const baseTasks = getPastDayBaseTasks(prev, dateKey);

        const prevFocus =
          existingEntry?.focusSeconds ?? prev.focusSecondsByDate[dateKey] ?? 0;
        const { tasks: nextTasks, nextFocusSeconds } = updater(baseTasks, prevFocus);
        const targetFocus = nextFocusSeconds ?? prevFocus;
        const updatedEntry = recomputeDailyHistoryEntry(dateKey, nextTasks, targetFocus);

        return {
          ...prev,
          focusSecondsByDate: {
            ...prev.focusSecondsByDate,
            [dateKey]: updatedEntry.focusSeconds,
          },
          historyByDate: {
            ...prev.historyByDate,
            [dateKey]: updatedEntry,
          },
        };
      });
    },
    []
  );

  const handleLoadRoutinesIntoPastDay = (dateKey: string) => {
    mutatePastDayTasks(dateKey, (tasks) => {
      const existingIds = new Set(tasks.map((t) => t.id));
      const additions: DailyHistoryTaskSnapshot[] = state.recurringTasks
        .map((t) => getEffectiveRecurringTask(t, dateKey, state.recurringOverridesByDate))
        .filter((t) => !t.hiddenForDay && !existingIds.has(t.id))
        .map((t) => ({
          id: t.id,
          title: t.title,
          type: 'recurring' as const,
          category: t.category,
          priority: t.priority,
          status: 'active' as const,
          timeSpentSeconds: 0,
          targetMinutes: t.targetMinutes,
        }));
      return { tasks: [...additions, ...tasks] };
    });
    showToast(`Loaded daily routines into ${dateKey}.`);
  };

  // Keep latest break & timer metadata in refs so wall-clock sync never uses stale closures
  const focusRuntimeRef = useRef({
    breakEnabled: state.settings.breakEnabled,
    breakAutoPause: state.settings.breakAutoPause,
    workIntervalMinutes: state.settings.workIntervalMinutes,
    breakDurationMinutes: state.settings.breakDurationMinutes,
    hasBreakSession: Boolean(breakSession),
    activeTaskTimer: state.activeTaskTimer,
    activeTaskTitle: activeTimerTask?.title,
    generalTimerRunning,
    todayKey,
  });
  focusRuntimeRef.current = {
    breakEnabled: state.settings.breakEnabled,
    breakAutoPause: state.settings.breakAutoPause,
    workIntervalMinutes: state.settings.workIntervalMinutes,
    breakDurationMinutes: state.settings.breakDurationMinutes,
    hasBreakSession: Boolean(breakSession),
    activeTaskTimer: state.activeTaskTimer,
    activeTaskTitle: activeTimerTask?.title,
    generalTimerRunning,
    todayKey,
  };

  const startBreakSession = useCallback(
    (source: 'auto' | 'manual' = 'manual', overflowSeconds = 0) => {
      const durationSec = Math.max(60, state.settings.breakDurationMinutes * 60);
      const safeOverflow = Math.max(0, Math.floor(overflowSeconds));
      const remSec = Math.max(0, durationSec - safeOverflow);
      const isCompleted = safeOverflow >= durationSec;
      const pausedTask = state.activeTaskTimer;
      const wasGeneral = !pausedTask && generalTimerRunning;

      const nowMs = Date.now();
      const lastMs = focusLastTickMsRef.current;
      const pendingDeltaSec =
        (pausedTask || wasGeneral) && lastMs !== null
          ? Math.max(0, Math.floor((nowMs - lastMs) / 1000))
          : 0;

      focusRuntimeRef.current.hasBreakSession = true;
      focusLastTickMsRef.current = null;
      cycleFocusRef.current = 0;
      setGeneralTimerRunning(false);
      if (pausedTask || wasGeneral || pendingDeltaSec > 0) {
        setState((prev) => {
          const flushed = applyFocusSecondsDelta(prev, pendingDeltaSec, nowMs, {
            stopActiveTimer: true,
          });
          saveAppState(flushed);
          return flushed;
        });
      }
      setCycleFocusSeconds(0);
      setBreakSession({
        mode: 'break',
        totalSeconds: durationSec,
        remainingSeconds: remSec,
        paused: false,
        completed: isCompleted,
        workIntervalMinutes: state.settings.workIntervalMinutes,
        elapsedSinceBreakStarted: safeOverflow,
        pausedTaskId: pausedTask?.taskId,
        pausedTaskType: pausedTask?.taskType,
        pausedTaskDateKey: pausedTask?.dateKey ?? todayKey,
        pausedTaskTitle: activeTimerTask?.title,
        wasGeneralTimer: wasGeneral,
      });
      playBreakChime(isCompleted ? 'end' : 'start');
      showToast(
        source === 'auto'
          ? `Focus block complete — enjoy your ${state.settings.breakDurationMinutes}m break!`
          : `Started a ${state.settings.breakDurationMinutes}m break.`
      );
    },
    [
      state.settings.breakDurationMinutes,
      state.settings.workIntervalMinutes,
      state.activeTaskTimer,
      generalTimerRunning,
      todayKey,
      activeTimerTask?.title,
      applyFocusSecondsDelta,
      showToast,
    ]
  );

  // Drift-free wall-clock focus timer (survives background tab throttling & system sleep)
  const hasActiveTaskTimer = Boolean(state.activeTaskTimer);
  useEffect(() => {
    if (!hasActiveTaskTimer && !generalTimerRunning) {
      focusLastTickMsRef.current = null;
      return;
    }

    if (focusLastTickMsRef.current === null) {
      focusLastTickMsRef.current = Date.now();
    }

    const syncFocusWallClock = () => {
      const nowMs = Date.now();
      const lastMs = focusLastTickMsRef.current ?? nowMs;
      const deltaSec = Math.floor((nowMs - lastMs) / 1000);
      if (deltaSec <= 0) return;

      focusLastTickMsRef.current = lastMs + deltaSec * 1000;
      const safeDelta = Math.min(86400, deltaSec);
      const runtime = focusRuntimeRef.current;

      if (runtime.breakEnabled && !runtime.hasBreakSession) {
        const limitSec = Math.max(60, runtime.workIntervalMinutes * 60);
        const remainingBeforeBreak = Math.max(0, limitSec - cycleFocusRef.current);

        if (safeDelta >= remainingBeforeBreak) {
          const durationSec = Math.max(60, runtime.breakDurationMinutes * 60);

          if (!runtime.breakAutoPause) {
            // Non-mandatory break reminder: keep timer running accurately!
            const nextCycle = cycleFocusRef.current + safeDelta;
            cycleFocusRef.current = nextCycle;
            setCycleFocusSeconds(nextCycle);
            setState((prev) => applyFocusSecondsDelta(prev, safeDelta, nowMs));

            runtime.hasBreakSession = true;
            setBreakSession({
              mode: 'reminder',
              totalSeconds: durationSec,
              remainingSeconds: durationSec,
              paused: true,
              completed: false,
              workIntervalMinutes: runtime.workIntervalMinutes,
              elapsedSinceBreakStarted: 0,
              pausedTaskId: runtime.activeTaskTimer?.taskId,
              pausedTaskType: runtime.activeTaskTimer?.taskType,
              pausedTaskDateKey: runtime.activeTaskTimer?.dateKey ?? runtime.todayKey,
              pausedTaskTitle: runtime.activeTaskTitle,
              wasGeneralTimer: !runtime.activeTaskTimer && runtime.generalTimerRunning,
            });
            playBreakChime('start');
            showToast(
              `${runtime.workIntervalMinutes}m done — take a ${runtime.breakDurationMinutes}m break if you like (timer still running).`
            );
            return;
          }

          // Auto-pause mode (optional toggle)
          const creditSec = remainingBeforeBreak;
          const overflowSec = safeDelta - remainingBeforeBreak;
          const remBreakSec = Math.max(0, durationSec - overflowSec);
          const isBreakDone = overflowSec >= durationSec;
          const pausedTask = runtime.activeTaskTimer;
          const wasGeneral = !pausedTask && runtime.generalTimerRunning;

          runtime.hasBreakSession = true;
          focusLastTickMsRef.current = null;
          cycleFocusRef.current = 0;
          setCycleFocusSeconds(0);
          setGeneralTimerRunning(false);
          setState((prev) =>
            applyFocusSecondsDelta(prev, creditSec, nowMs, { stopActiveTimer: true })
          );
          setBreakSession({
            mode: 'break',
            totalSeconds: durationSec,
            remainingSeconds: remBreakSec,
            paused: false,
            completed: isBreakDone,
            workIntervalMinutes: runtime.workIntervalMinutes,
            elapsedSinceBreakStarted: overflowSec,
            pausedTaskId: pausedTask?.taskId,
            pausedTaskType: pausedTask?.taskType,
            pausedTaskDateKey: pausedTask?.dateKey ?? runtime.todayKey,
            pausedTaskTitle: runtime.activeTaskTitle,
            wasGeneralTimer: wasGeneral,
          });
          playBreakChime(isBreakDone ? 'end' : 'start');
          showToast(
            overflowSec >= 60
              ? `Auto-paused after ${runtime.workIntervalMinutes}m focus block (${formatShortHoursMinutes(overflowSec)} ago).`
              : `Focus block complete — enjoy your ${runtime.breakDurationMinutes}m break!`
          );
          return;
        }
      }

      const nextCycle = cycleFocusRef.current + safeDelta;
      cycleFocusRef.current = nextCycle;
      setCycleFocusSeconds(nextCycle);
      setState((prev) => applyFocusSecondsDelta(prev, safeDelta, nowMs));
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        setState((prev) => {
          if (!prev.activeTaskTimer && !prev.activeGeneralTimer) return prev;
          const nowMs = Date.now();
          const fallbackCheckpoint =
            prev.activeTaskTimer?.lastCheckpointMs ??
            prev.activeGeneralTimer?.lastCheckpointMs ??
            nowMs;
          const lastMs = focusLastTickMsRef.current ?? fallbackCheckpoint;
          const deltaSec = Math.max(0, Math.floor((nowMs - lastMs) / 1000));
          if (deltaSec > 0) {
            focusLastTickMsRef.current = lastMs + deltaSec * 1000;
          }
          const updated = applyFocusSecondsDelta(prev, deltaSec, nowMs);
          saveAppState(updated);
          return updated;
        });
        return;
      }
      syncFocusWallClock();
    };

    const id = window.setInterval(syncFocusWallClock, 1000);
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', syncFocusWallClock);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', syncFocusWallClock);
    };
  }, [hasActiveTaskTimer, generalTimerRunning, applyFocusSecondsDelta, showToast]);

  const resumeWorkFromBreak = useCallback(
    (session: ActiveBreakSession, customToast?: string) => {
      focusRuntimeRef.current.hasBreakSession = false;
      breakLastTickMsRef.current = null;
      cycleFocusRef.current = 0;
      setBreakSession(null);
      setCycleFocusSeconds(0);
      if (session.pausedTaskId && session.pausedTaskType) {
        const targetDate = session.pausedTaskDateKey ?? state.lastActiveDate;
        const stillExists =
          targetDate < state.lastActiveDate
            ? getPastDayBaseTasks(state, targetDate).some((t) => t.id === session.pausedTaskId)
            : session.pausedTaskType === 'recurring'
            ? state.recurringTasks.some((t) => t.id === session.pausedTaskId)
            : state.oneOffTasks.some((t) => t.id === session.pausedTaskId && !t.archived);

        if (!stillExists) {
          showToast(customToast ?? 'Break finished — paused task was removed.');
          return;
        }

        const nowMs = Date.now();
        focusLastTickMsRef.current = nowMs;
        setGeneralTimerRunning(false);
        setState((prev) => {
          const next: AppState = {
            ...prev,
            activeGeneralTimer: null,
            activeTaskTimer: {
              taskId: session.pausedTaskId!,
              taskType: session.pausedTaskType!,
              dateKey: targetDate,
              startedAtMs: nowMs,
              lastCheckpointMs: nowMs,
            },
          };
          saveAppState(next);
          return next;
        });
        showToast(customToast ?? 'Break finished — task timer resumed.');
      } else if (session.wasGeneralTimer) {
        const nowMs = Date.now();
        focusLastTickMsRef.current = nowMs;
        setGeneralTimerRunning(true);
        setState((prev) => {
          const next: AppState = {
            ...prev,
            activeTaskTimer: null,
            activeGeneralTimer: {
              dateKey: prev.lastActiveDate,
              startedAtMs: nowMs,
              lastCheckpointMs: nowMs,
            },
          };
          saveAppState(next);
          return next;
        });
        showToast(customToast ?? 'Break finished — focus timer resumed.');
      } else {
        showToast(customToast ?? 'Break finished — ready to focus.');
      }
    },
    [state, showToast]
  );

  const creditElapsedAndResumeFromBreak = useCallback(
    (session: ActiveBreakSession) => {
      const extraSeconds = Math.max(
        0,
        Math.min(86400, Math.round(session.elapsedSinceBreakStarted))
      );
      if (extraSeconds > 0) {
        if (session.pausedTaskId && session.pausedTaskType) {
          const targetDate = session.pausedTaskDateKey ?? todayKey;
          if (targetDate < todayKey) {
            mutatePastDayTasks(targetDate, (tasks, prevFocus) => {
              const nextTasks = tasks.map((t) =>
                t.id === session.pausedTaskId
                  ? {
                      ...t,
                      timeSpentSeconds: Math.min(86400, (t.timeSpentSeconds ?? 0) + extraSeconds),
                    }
                  : t
              );
              const taskSum = nextTasks.reduce((s, t) => s + (t.timeSpentSeconds ?? 0), 0);
              return {
                tasks: nextTasks,
                nextFocusSeconds: Math.min(86400, Math.max(taskSum, prevFocus + extraSeconds)),
              };
            });
          } else {
            updateStateWithSnapshot((prev) => {
              const nextRecurring =
                session.pausedTaskType === 'recurring'
                  ? prev.recurringTasks.map((t) =>
                      t.id === session.pausedTaskId
                        ? {
                            ...t,
                            timeSpentSeconds: Math.min(
                              86400,
                              (t.timeSpentSeconds ?? 0) + extraSeconds
                            ),
                          }
                        : t
                    )
                  : prev.recurringTasks;
              const nextOneOffs =
                session.pausedTaskType === 'one-off'
                  ? prev.oneOffTasks.map((t) =>
                      t.id === session.pausedTaskId
                        ? {
                            ...t,
                            timeSpentSeconds: Math.min(
                              86400,
                              (t.timeSpentSeconds ?? 0) + extraSeconds
                            ),
                          }
                        : t
                    )
                  : prev.oneOffTasks;
              const taskSum =
                nextRecurring.reduce((s, t) => s + (t.timeSpentSeconds ?? 0), 0) +
                nextOneOffs
                  .filter((t) => !t.archived && t.scheduledDate <= prev.lastActiveDate)
                  .reduce((s, t) => s + (t.timeSpentSeconds ?? 0), 0);
              const prevFocus = prev.focusSecondsByDate[prev.lastActiveDate] ?? 0;
              return {
                ...prev,
                recurringTasks: nextRecurring,
                oneOffTasks: nextOneOffs,
                focusSecondsByDate: {
                  ...prev.focusSecondsByDate,
                  [prev.lastActiveDate]: Math.min(86400, Math.max(taskSum, prevFocus)),
                },
              };
            });
          }
        } else if (session.wasGeneralTimer) {
          updateStateWithSnapshot((prev) => ({
            ...prev,
            focusSecondsByDate: {
              ...prev.focusSecondsByDate,
              [prev.lastActiveDate]: Math.min(
                86400,
                (prev.focusSecondsByDate[prev.lastActiveDate] ?? 0) + extraSeconds
              ),
            },
          }));
        }
      }

      const label = formatShortHoursMinutes(extraSeconds);
      resumeWorkFromBreak(
        session,
        extraSeconds >= 60 ? `Added ${label} & resumed timer.` : 'Resumed timer.'
      );
    },
    [todayKey, mutatePastDayTasks, updateStateWithSnapshot, resumeWorkFromBreak]
  );

  // Wall-clock break countdown tick (only runs when actively on a break, not reminder banner)
  const hasActiveBreak = Boolean(breakSession && breakSession.mode !== 'reminder');
  const isBreakPaused = Boolean(breakSession?.paused);
  const isBreakCompleted = Boolean(breakSession?.completed);

  useEffect(() => {
    if (!hasActiveBreak || isBreakPaused || isBreakCompleted) {
      breakLastTickMsRef.current = null;
      return;
    }

    if (breakLastTickMsRef.current === null) {
      breakLastTickMsRef.current = Date.now();
    }

    const syncBreakWallClock = () => {
      const nowMs = Date.now();
      const lastMs = breakLastTickMsRef.current ?? nowMs;
      const deltaSec = Math.floor((nowMs - lastMs) / 1000);
      if (deltaSec <= 0) return;

      breakLastTickMsRef.current = lastMs + deltaSec * 1000;
      setBreakSession((prev) => {
        if (!prev || prev.mode === 'reminder' || prev.paused || prev.completed) return prev;
        const nextRem = Math.max(0, prev.remainingSeconds - deltaSec);
        const nextElapsed = prev.elapsedSinceBreakStarted + deltaSec;
        return {
          ...prev,
          remainingSeconds: nextRem,
          elapsedSinceBreakStarted: nextElapsed,
          completed: nextRem === 0,
        };
      });
    };

    const id = window.setInterval(syncBreakWallClock, 1000);
    document.addEventListener('visibilitychange', syncBreakWallClock);
    window.addEventListener('focus', syncBreakWallClock);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', syncBreakWallClock);
      window.removeEventListener('focus', syncBreakWallClock);
    };
  }, [hasActiveBreak, isBreakPaused, isBreakCompleted]);

  // Play chime & handle auto-resume when break finishes
  const prevBreakCompletedRef = useRef(false);
  useEffect(() => {
    const completedNow = Boolean(breakSession?.completed);
    const justCompleted = completedNow && !prevBreakCompletedRef.current;
    prevBreakCompletedRef.current = completedNow;

    if (!breakSession?.completed) return;

    if (
      state.settings.autoResumeAfterBreak &&
      breakSession.elapsedSinceBreakStarted <= breakSession.totalSeconds + 30
    ) {
      resumeWorkFromBreak(breakSession);
      return;
    }

    if (justCompleted) {
      playBreakChime('end');
    }
  }, [breakSession, state.settings.autoResumeAfterBreak, resumeWorkFromBreak]);

  // Per-Task Timer Controls (always flushes elapsed seconds synchronously before pausing or switching)
  const handleToggleTaskTimer = (task: UnifiedTaskView) => {
    const nowMs = Date.now();
    const lastMs = focusLastTickMsRef.current;
    const isRunningAny = Boolean(state.activeTaskTimer) || generalTimerRunning;
    const pendingDeltaSec =
      isRunningAny && lastMs !== null
        ? Math.max(0, Math.floor((nowMs - lastMs) / 1000))
        : 0;

    const currentTimerDate = state.activeTaskTimer?.dateKey ?? state.lastActiveDate;
    const isStoppingSameTask =
      state.activeTaskTimer?.taskId === task.id && currentTimerDate === targetChecklistDate;

    focusRuntimeRef.current.hasBreakSession = false;
    setBreakSession(null);
    setGeneralTimerRunning(false);
    focusLastTickMsRef.current = isStoppingSameTask ? null : nowMs;

    setState((prev) => {
      const flushed =
        pendingDeltaSec > 0 ? applyFocusSecondsDelta(prev, pendingDeltaSec, nowMs) : prev;
      if (isStoppingSameTask) {
        const stopped = { ...flushed, activeTaskTimer: null, activeGeneralTimer: null };
        saveAppState(stopped);
        return stopped;
      }
      const started: AppState = {
        ...flushed,
        activeGeneralTimer: null,
        activeTaskTimer: {
          taskId: task.id,
          taskType: task.type,
          dateKey: targetChecklistDate,
          startedAtMs: nowMs,
          lastCheckpointMs: nowMs,
        },
      };
      saveAppState(started);
      return started;
    });
  };

  const handleResetTaskTimer = (task: UnifiedTaskView, overrideDateKey?: string) => {
    const effectiveDateKey = overrideDateKey ?? targetChecklistDate;
    const isPast = effectiveDateKey < todayKey;
    const activeTimerMatches =
      state.activeTaskTimer?.taskId === task.id &&
      (state.activeTaskTimer?.dateKey ?? state.lastActiveDate) === effectiveDateKey;

    if (activeTimerMatches) {
      focusLastTickMsRef.current = null;
    }

    if (isPast) {
      mutatePastDayTasks(effectiveDateKey, (tasks, prevFocus) => {
        const target = tasks.find((t) => t.id === task.id);
        const prevSec = target?.timeSpentSeconds ?? 0;
        const nextTasks = tasks.map((t) =>
          t.id === task.id ? { ...t, timeSpentSeconds: 0 } : t
        );
        return {
          tasks: nextTasks,
          nextFocusSeconds: Math.max(0, prevFocus - prevSec),
        };
      });
      if (activeTimerMatches) {
        setState((prev) => ({ ...prev, activeTaskTimer: null }));
      }
      showToast('Task timer reset.');
      return;
    }

    updateStateWithSnapshot((prev) => {
      const currentTimerDate = prev.activeTaskTimer?.dateKey ?? prev.lastActiveDate;
      const stopIfActive =
        prev.activeTaskTimer?.taskId === task.id && currentTimerDate === prev.lastActiveDate
          ? null
          : prev.activeTaskTimer;
      const prevTaskSeconds =
        (task.type === 'recurring'
          ? prev.recurringTasks.find((t) => t.id === task.id)?.timeSpentSeconds
          : prev.oneOffTasks.find((t) => t.id === task.id)?.timeSpentSeconds) ?? 0;

      const updater = <T extends { id: string; timeSpentSeconds: number }>(t: T) =>
        t.id === task.id ? { ...t, timeSpentSeconds: 0 } : t;

      const nextRecurring =
        task.type === 'recurring' ? prev.recurringTasks.map(updater) : prev.recurringTasks;
      const nextOneOffs =
        task.type === 'one-off' ? prev.oneOffTasks.map(updater) : prev.oneOffTasks;

      const newTaskSum =
        nextRecurring.reduce((s, t) => s + (t.timeSpentSeconds ?? 0), 0) +
        nextOneOffs
          .filter((t) => !t.archived && t.scheduledDate <= prev.lastActiveDate)
          .reduce((s, t) => s + (t.timeSpentSeconds ?? 0), 0);

      const prevFocus = prev.focusSecondsByDate[prev.lastActiveDate] ?? 0;
      const nextFocus = Math.max(newTaskSum, Math.max(0, prevFocus - prevTaskSeconds));

      return {
        ...prev,
        activeTaskTimer: stopIfActive,
        recurringTasks: nextRecurring,
        oneOffTasks: nextOneOffs,
        focusSecondsByDate: {
          ...prev.focusSecondsByDate,
          [prev.lastActiveDate]: nextFocus,
        },
      };
    });
    showToast('Task timer reset.');
  };

  const handleAdjustTaskTimer = (
    task: UnifiedTaskView,
    deltaSeconds: number,
    overrideDateKey?: string
  ) => {
    const effectiveDateKey = overrideDateKey ?? targetChecklistDate;
    if (effectiveDateKey < todayKey) {
      mutatePastDayTasks(effectiveDateKey, (tasks, prevFocus) => {
        const target = tasks.find((t) => t.id === task.id);
        const prevSec = target?.timeSpentSeconds ?? 0;
        const nextSec = Math.max(0, Math.min(86400, prevSec + deltaSeconds));
        const actualDelta = nextSec - prevSec;
        const nextTasks = tasks.map((t) =>
          t.id === task.id ? { ...t, timeSpentSeconds: nextSec } : t
        );
        return {
          tasks: nextTasks,
          nextFocusSeconds: Math.min(86400, Math.max(0, prevFocus + actualDelta)),
        };
      });
      return;
    }

    updateStateWithSnapshot((prev) => {
      const prevTaskSeconds =
        (task.type === 'recurring'
          ? prev.recurringTasks.find((t) => t.id === task.id)?.timeSpentSeconds
          : prev.oneOffTasks.find((t) => t.id === task.id)?.timeSpentSeconds) ?? 0;
      const nextTaskSeconds = Math.max(0, Math.min(86400, prevTaskSeconds + deltaSeconds));
      const actualDelta = nextTaskSeconds - prevTaskSeconds;

      const updater = <T extends { id: string; timeSpentSeconds: number }>(t: T) =>
        t.id === task.id ? { ...t, timeSpentSeconds: nextTaskSeconds } : t;

      const nextRecurring =
        task.type === 'recurring' ? prev.recurringTasks.map(updater) : prev.recurringTasks;
      const nextOneOffs =
        task.type === 'one-off' ? prev.oneOffTasks.map(updater) : prev.oneOffTasks;

      const newTaskSum =
        nextRecurring.reduce((s, t) => s + (t.timeSpentSeconds ?? 0), 0) +
        nextOneOffs
          .filter((t) => !t.archived && t.scheduledDate <= prev.lastActiveDate)
          .reduce((s, t) => s + (t.timeSpentSeconds ?? 0), 0);

      const prevFocus = prev.focusSecondsByDate[prev.lastActiveDate] ?? 0;
      const nextFocus = Math.min(86400, Math.max(newTaskSum, Math.max(0, prevFocus + actualDelta)));

      return {
        ...prev,
        recurringTasks: nextRecurring,
        oneOffTasks: nextOneOffs,
        focusSecondsByDate: {
          ...prev.focusSecondsByDate,
          [prev.lastActiveDate]: nextFocus,
        },
      };
    });
  };

  const handleSetTaskTimerSeconds = (
    task: UnifiedTaskView,
    totalSeconds: number,
    overrideDateKey?: string
  ) => {
    const clampedSeconds = Math.max(0, Math.min(86400, Math.round(totalSeconds)));
    const effectiveDateKey = overrideDateKey ?? targetChecklistDate;
    if (effectiveDateKey < todayKey) {
      mutatePastDayTasks(effectiveDateKey, (tasks, prevFocus) => {
        const target = tasks.find((t) => t.id === task.id);
        const prevSec = target?.timeSpentSeconds ?? 0;
        const actualDelta = clampedSeconds - prevSec;
        const nextTasks = tasks.map((t) =>
          t.id === task.id ? { ...t, timeSpentSeconds: clampedSeconds } : t
        );
        return {
          tasks: nextTasks,
          nextFocusSeconds: Math.min(86400, Math.max(0, prevFocus + actualDelta)),
        };
      });
      showToast(`Timer updated to ${formatShortHoursMinutes(clampedSeconds) || '0m'}.`);
      return;
    }

    updateStateWithSnapshot((prev) => {
      const prevTaskSeconds =
        (task.type === 'recurring'
          ? prev.recurringTasks.find((t) => t.id === task.id)?.timeSpentSeconds
          : prev.oneOffTasks.find((t) => t.id === task.id)?.timeSpentSeconds) ?? 0;
      const actualDelta = clampedSeconds - prevTaskSeconds;

      const updater = <T extends { id: string; timeSpentSeconds: number }>(t: T) =>
        t.id === task.id ? { ...t, timeSpentSeconds: clampedSeconds } : t;

      const nextRecurring =
        task.type === 'recurring' ? prev.recurringTasks.map(updater) : prev.recurringTasks;
      const nextOneOffs =
        task.type === 'one-off' ? prev.oneOffTasks.map(updater) : prev.oneOffTasks;

      const newTaskSum =
        nextRecurring.reduce((s, t) => s + (t.timeSpentSeconds ?? 0), 0) +
        nextOneOffs
          .filter((t) => !t.archived && t.scheduledDate <= prev.lastActiveDate)
          .reduce((s, t) => s + (t.timeSpentSeconds ?? 0), 0);

      const prevFocus = prev.focusSecondsByDate[prev.lastActiveDate] ?? 0;
      const nextFocus = Math.min(86400, Math.max(newTaskSum, Math.max(0, prevFocus + actualDelta)));

      return {
        ...prev,
        recurringTasks: nextRecurring,
        oneOffTasks: nextOneOffs,
        focusSecondsByDate: {
          ...prev.focusSecondsByDate,
          [prev.lastActiveDate]: nextFocus,
        },
      };
    });
    showToast(`Timer updated to ${formatShortHoursMinutes(clampedSeconds) || '0m'}.`);
  };

  const handleAdjustFocusTime = (deltaSeconds: number) => {
    if (activeTimerTask) {
      handleAdjustTaskTimer(activeTimerTask, deltaSeconds, activeTimerDateKey);
      showToast('Active task timer updated.');
      return;
    }
    updateStateWithSnapshot((prev) => {
      const current = prev.focusSecondsByDate[prev.lastActiveDate] ?? 0;
      const nextVal = Math.max(0, Math.min(86400, current + deltaSeconds));
      return {
        ...prev,
        focusSecondsByDate: {
          ...prev.focusSecondsByDate,
          [prev.lastActiveDate]: nextVal,
        },
      };
    });
    showToast('Focus timer updated.');
  };

  const handleSetFocusTime = (totalSeconds: number) => {
    const clamped = Math.max(0, Math.min(86400, Math.round(totalSeconds)));
    if (activeTimerTask) {
      handleSetTaskTimerSeconds(activeTimerTask, clamped, activeTimerDateKey);
      return;
    }
    updateStateWithSnapshot((prev) => ({
      ...prev,
      focusSecondsByDate: {
        ...prev.focusSecondsByDate,
        [prev.lastActiveDate]: clamped,
      },
    }));
    showToast(`Focus timer set to ${formatShortHoursMinutes(clamped) || '0m'}.`);
  };

  const handleSetTaskTargetMinutes = (task: UnifiedTaskView, targetMinutes?: number) => {
    if (isChecklistPastDay) {
      mutatePastDayTasks(targetChecklistDate, (tasks) => ({
        tasks: tasks.map((t) => (t.id === task.id ? { ...t, targetMinutes } : t)),
      }));
      return;
    }
    updateStateWithSnapshot((prev) => {
      const updater = <T extends { id: string; targetMinutes?: number }>(t: T) =>
        t.id === task.id ? { ...t, targetMinutes } : t;
      return task.type === 'recurring'
        ? { ...prev, recurringTasks: prev.recurringTasks.map(updater) }
        : { ...prev, oneOffTasks: prev.oneOffTasks.map(updater) };
    });
  };

  // Client-priority deferral
  const excuseLowerTasksForClientWork = useCallback(
    (clientTaskId: string, clientTaskTitle: string) => {
      const reason = `Adjusted automatically due to high-priority client work: "${clientTaskTitle}".`;
      if (isChecklistPastDay) {
        mutatePastDayTasks(targetChecklistDate, (tasks) => ({
          tasks: tasks.map((t) =>
            t.status === 'active' &&
            t.id !== clientTaskId &&
            (t.priority === 'low' || t.priority === 'medium')
              ? {
                  ...t,
                  status: 'client_deferred' as const,
                  justification: reason,
                  completedAt: undefined,
                }
              : t
          ),
        }));
        showToast('Lower-priority tasks adjusted for urgent client work.');
        return;
      }

      updateStateWithSnapshot((prev) => ({
        ...prev,
        recurringTasks: prev.recurringTasks.map((t) => {
          const eff = getEffectiveRecurringTask(
            t,
            prev.lastActiveDate,
            prev.recurringOverridesByDate
          );
          if (
            t.status === 'active' &&
            t.id !== clientTaskId &&
            (eff.priority === 'low' || eff.priority === 'medium')
          ) {
            return {
              ...t,
              status: 'client_deferred',
              justification: reason,
              deferredByTaskId: clientTaskId,
              completedAt: undefined,
            };
          }
          return t;
        }),
        oneOffTasks: prev.oneOffTasks.map((t) => {
          if (
            !t.archived &&
            t.scheduledDate <= prev.lastActiveDate &&
            t.status === 'active' &&
            t.id !== clientTaskId &&
            (t.priority === 'low' || t.priority === 'medium')
          ) {
            return {
              ...t,
              status: 'client_deferred',
              justification: reason,
              deferredByTaskId: clientTaskId,
              completedAt: undefined,
            };
          }
          return t;
        }),
      }));
      showToast('Lower-priority tasks adjusted for urgent client work.');
    },
    [isChecklistPastDay, targetChecklistDate, mutatePastDayTasks, updateStateWithSnapshot, showToast]
  );

  // Task CRUD handlers
  const handleAddTask = (payload: {
    title: string;
    type: TaskType;
    priority: Priority;
    category: TaskCategory;
    scheduledDate: string;
    targetMinutes?: number;
    initialComment?: string;
    autoAdjustLowerTasks?: boolean;
  }) => {
    const nowIso = new Date().toISOString();
    const newId = createId(payload.type === 'recurring' ? 'rec' : 'todo');
    const initialComments = payload.initialComment?.trim()
      ? [{ id: createId('cmt'), text: payload.initialComment.trim(), createdAt: nowIso }]
      : undefined;

    if (payload.scheduledDate < todayKey) {
      mutatePastDayTasks(payload.scheduledDate, (tasks) => ({
        tasks: [
          ...tasks,
          {
            id: newId,
            title: payload.title,
            type: payload.type,
            category: payload.category,
            priority: payload.priority,
            status: 'active',
            timeSpentSeconds: 0,
            targetMinutes: payload.targetMinutes,
            comments: initialComments,
          },
        ],
      }));
      if (payload.type === 'recurring') {
        updateStateWithSnapshot((prev) => ({
          ...prev,
          recurringTasks: [
            ...prev.recurringTasks,
            {
              id: newId,
              title: payload.title,
              priority: payload.priority,
              category: payload.category,
              createdAt: nowIso,
              status: 'active',
              timeSpentSeconds: 0,
              targetMinutes: payload.targetMinutes,
            },
          ],
        }));
      }
      showToast(`Added activity to ${payload.scheduledDate}.`);
      return;
    }

    const shouldAutoAdjust =
      (payload.autoAdjustLowerTasks || state.settings.autoAdjustForClientPriority) &&
      payload.priority === 'high' &&
      payload.category === 'client' &&
      payload.scheduledDate <= todayKey;

    updateStateWithSnapshot((prev) => {
      const reason = `Adjusted automatically due to high-priority client work: "${payload.title}".`;
      const maybeDeferRecurring = (t: AppState['recurringTasks'][number]) => {
        if (!shouldAutoAdjust) return t;
        const eff = getEffectiveRecurringTask(
          t,
          prev.lastActiveDate,
          prev.recurringOverridesByDate
        );
        if (t.status === 'active' && (eff.priority === 'low' || eff.priority === 'medium')) {
          return {
            ...t,
            status: 'client_deferred' as const,
            justification: reason,
            deferredByTaskId: newId,
          };
        }
        return t;
      };

      const maybeDeferOneOff = (t: AppState['oneOffTasks'][number]) => {
        if (!shouldAutoAdjust) return t;
        if (
          !t.archived &&
          t.scheduledDate <= prev.lastActiveDate &&
          t.status === 'active' &&
          (t.priority === 'low' || t.priority === 'medium')
        ) {
          return {
            ...t,
            status: 'client_deferred' as const,
            justification: reason,
            deferredByTaskId: newId,
          };
        }
        return t;
      };

      if (payload.type === 'recurring') {
        return {
          ...prev,
          recurringTasks: [
            ...prev.recurringTasks.map(maybeDeferRecurring),
            {
              id: newId,
              title: payload.title,
              priority: payload.priority,
              category: payload.category,
              createdAt: nowIso,
              status: 'active',
              timeSpentSeconds: 0,
              targetMinutes: payload.targetMinutes,
              comments: initialComments,
            },
          ],
          oneOffTasks: prev.oneOffTasks.map(maybeDeferOneOff),
        };
      }

      return {
        ...prev,
        recurringTasks: prev.recurringTasks.map(maybeDeferRecurring),
        oneOffTasks: [
          ...prev.oneOffTasks.map(maybeDeferOneOff),
          {
            id: newId,
            title: payload.title,
            priority: payload.priority,
            category: payload.category,
            scheduledDate: payload.scheduledDate,
            createdDate: prev.lastActiveDate,
            createdAt: nowIso,
            status: 'active',
            timeSpentSeconds: 0,
            targetMinutes: payload.targetMinutes,
            comments: initialComments,
          },
        ],
      };
    });

    if (shouldAutoAdjust) {
      showToast('Client task added & lower-priority tasks adjusted.');
    } else if (payload.type === 'one-off' && payload.scheduledDate > todayKey) {
      showToast(`Scheduled for ${payload.scheduledDate}.`);
    } else {
      showToast(
        payload.type === 'recurring' ? 'Added to recurring daily checklist.' : 'Added task.'
      );
    }
  };

  const handleQuickAddSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = quickTitle.trim();
    if (!trimmed) return;
    if (isChecklistPastDay) {
      mutatePastDayTasks(targetChecklistDate, (tasks) => ({
        tasks: [
          ...tasks,
          {
            id: createId(quickType === 'recurring' ? 'rec' : 'todo'),
            title: trimmed,
            type: quickType,
            category: quickCategory,
            priority: quickPriority,
            status: 'active',
            timeSpentSeconds: 0,
          },
        ],
      }));
      setQuickTitle('');
      showToast(`Added activity to ${targetChecklistDate}.`);
      return;
    }
    handleAddTask({
      title: trimmed,
      type: quickType,
      priority: quickPriority,
      category: quickCategory,
      scheduledDate: isChecklistFutureDay ? targetChecklistDate : todayKey,
    });
    setQuickTitle('');
  };

  const handleToggleComplete = (task: UnifiedTaskView) => {
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const nextStatus = task.status === 'completed' ? ('active' as const) : ('completed' as const);
    const currentTimerDate = state.activeTaskTimer?.dateKey ?? state.lastActiveDate;
    const isThisTaskRunning =
      nextStatus === 'completed' &&
      state.activeTaskTimer?.taskId === task.id &&
      currentTimerDate === targetChecklistDate;

    let pendingDeltaSec = 0;
    if (isThisTaskRunning && focusLastTickMsRef.current !== null) {
      pendingDeltaSec = Math.max(0, Math.floor((nowMs - focusLastTickMsRef.current) / 1000));
      focusLastTickMsRef.current = null;
    }

    if (isChecklistPastDay) {
      mutatePastDayTasks(targetChecklistDate, (tasks, prevFocus) => {
        const nextTasks = tasks.map((t) =>
          t.id === task.id
            ? {
                ...t,
                status: nextStatus,
                timeSpentSeconds: Math.min(86400, (t.timeSpentSeconds ?? 0) + pendingDeltaSec),
                completedAt: nextStatus === 'completed' ? nowIso : undefined,
                alternativeText: undefined,
                justification: undefined,
              }
            : t
        );
        const taskSum = nextTasks.reduce((s, t) => s + (t.timeSpentSeconds ?? 0), 0);
        return {
          tasks: nextTasks,
          nextFocusSeconds:
            pendingDeltaSec > 0
              ? Math.min(86400, Math.max(taskSum, prevFocus + pendingDeltaSec))
              : undefined,
        };
      });
      if (isThisTaskRunning) {
        setState((prev) => ({ ...prev, activeTaskTimer: null }));
      }
      return;
    }

    updateStateWithSnapshot((prev) => {
      const base =
        isThisTaskRunning && pendingDeltaSec > 0
          ? applyFocusSecondsDelta(prev, pendingDeltaSec, nowMs, { stopActiveTimer: true })
          : isThisTaskRunning
          ? { ...prev, activeTaskTimer: null }
          : prev;

      if (task.type === 'recurring') {
        return {
          ...base,
          recurringTasks: base.recurringTasks.map((t) =>
            t.id === task.id
              ? {
                  ...t,
                  status: nextStatus,
                  completedAt: nextStatus === 'completed' ? nowIso : undefined,
                  alternativeText: undefined,
                  justification: undefined,
                  deferredByTaskId: undefined,
                }
              : t
          ),
        };
      }
      return {
        ...base,
        oneOffTasks: base.oneOffTasks.map((t) =>
          t.id === task.id
            ? {
                ...t,
                status: nextStatus,
                completedAt: nextStatus === 'completed' ? nowIso : undefined,
                alternativeText: undefined,
                justification: undefined,
                deferredByTaskId: undefined,
              }
            : t
        ),
      };
    });

    if (
      nextStatus === 'completed' &&
      !isChecklistPastDay &&
      !isChecklistFutureDay &&
      state.settings.goalCheckInEnabled &&
      sameDayGoalPromptDismissedDate !== todayKey
    ) {
      const remainingActive = unifiedTasks.filter(
        (t) => t.id !== task.id && t.status === 'active'
      ).length;
      const unloggedToday = getUnloggedGoalsForDate(state.weeklyGoals, todayKey);
      if (remainingActive === 0 && unloggedToday.length > 0) {
        setGoalCheckInPrompt({
          dateKey: todayKey,
          triggerReason: 'tasks_done',
          isMandatory: false,
        });
      }
    }
  };

  const handleSaveAlternative = (task: UnifiedTaskView, alternativeText: string) => {
    const nowMs = Date.now();
    const currentTimerDate = state.activeTaskTimer?.dateKey ?? state.lastActiveDate;
    const isThisTaskRunning =
      state.activeTaskTimer?.taskId === task.id && currentTimerDate === targetChecklistDate;
    let pendingDeltaSec = 0;
    if (isThisTaskRunning && focusLastTickMsRef.current !== null) {
      pendingDeltaSec = Math.max(0, Math.floor((nowMs - focusLastTickMsRef.current) / 1000));
      focusLastTickMsRef.current = null;
    }

    if (isChecklistPastDay) {
      mutatePastDayTasks(targetChecklistDate, (tasks, prevFocus) => {
        const nextTasks = tasks.map((t) =>
          t.id === task.id
            ? {
                ...t,
                status: 'alternative' as const,
                timeSpentSeconds: Math.min(86400, (t.timeSpentSeconds ?? 0) + pendingDeltaSec),
                completedAt: undefined,
                alternativeText,
                justification: undefined,
              }
            : t
        );
        const taskSum = nextTasks.reduce((s, t) => s + (t.timeSpentSeconds ?? 0), 0);
        return {
          tasks: nextTasks,
          nextFocusSeconds:
            pendingDeltaSec > 0
              ? Math.min(86400, Math.max(taskSum, prevFocus + pendingDeltaSec))
              : undefined,
        };
      });
      if (isThisTaskRunning) {
        setState((prev) => ({ ...prev, activeTaskTimer: null }));
      }
      showToast('Alternative activity logged.');
      return;
    }

    updateStateWithSnapshot((prev) => {
      const base =
        isThisTaskRunning && pendingDeltaSec > 0
          ? applyFocusSecondsDelta(prev, pendingDeltaSec, nowMs, { stopActiveTimer: true })
          : isThisTaskRunning
          ? { ...prev, activeTaskTimer: null }
          : prev;
      const updater = <
        T extends {
          id: string;
          status: string;
          completedAt?: string;
          alternativeText?: string;
          justification?: string;
          deferredByTaskId?: string;
        }
      >(
        t: T
      ) =>
        t.id === task.id
          ? {
              ...t,
              status: 'alternative' as const,
              completedAt: undefined,
              alternativeText,
              justification: undefined,
              deferredByTaskId: undefined,
            }
          : t;

      return task.type === 'recurring'
        ? { ...base, recurringTasks: base.recurringTasks.map(updater) }
        : { ...base, oneOffTasks: base.oneOffTasks.map(updater) };
    });
    showToast('Alternative activity logged.');
  };

  const handleSaveJustification = (task: UnifiedTaskView, justification: string) => {
    const nowMs = Date.now();
    const currentTimerDate = state.activeTaskTimer?.dateKey ?? state.lastActiveDate;
    const isThisTaskRunning =
      state.activeTaskTimer?.taskId === task.id && currentTimerDate === targetChecklistDate;
    let pendingDeltaSec = 0;
    if (isThisTaskRunning && focusLastTickMsRef.current !== null) {
      pendingDeltaSec = Math.max(0, Math.floor((nowMs - focusLastTickMsRef.current) / 1000));
      focusLastTickMsRef.current = null;
    }

    if (isChecklistPastDay) {
      mutatePastDayTasks(targetChecklistDate, (tasks, prevFocus) => {
        const nextTasks = tasks.map((t) =>
          t.id === task.id
            ? {
                ...t,
                status: 'skipped' as const,
                timeSpentSeconds: Math.min(86400, (t.timeSpentSeconds ?? 0) + pendingDeltaSec),
                completedAt: undefined,
                alternativeText: undefined,
                justification,
              }
            : t
        );
        const taskSum = nextTasks.reduce((s, t) => s + (t.timeSpentSeconds ?? 0), 0);
        return {
          tasks: nextTasks,
          nextFocusSeconds:
            pendingDeltaSec > 0
              ? Math.min(86400, Math.max(taskSum, prevFocus + pendingDeltaSec))
              : undefined,
        };
      });
      if (isThisTaskRunning) {
        setState((prev) => ({ ...prev, activeTaskTimer: null }));
      }
      showToast('Justification recorded.');
      return;
    }

    updateStateWithSnapshot((prev) => {
      const base =
        isThisTaskRunning && pendingDeltaSec > 0
          ? applyFocusSecondsDelta(prev, pendingDeltaSec, nowMs, { stopActiveTimer: true })
          : isThisTaskRunning
          ? { ...prev, activeTaskTimer: null }
          : prev;
      const updater = <
        T extends {
          id: string;
          status: string;
          completedAt?: string;
          alternativeText?: string;
          justification?: string;
          deferredByTaskId?: string;
        }
      >(
        t: T
      ) =>
        t.id === task.id
          ? {
              ...t,
              status: 'skipped' as const,
              completedAt: undefined,
              alternativeText: undefined,
              justification,
              deferredByTaskId: undefined,
            }
          : t;

      return task.type === 'recurring'
        ? { ...base, recurringTasks: base.recurringTasks.map(updater) }
        : { ...base, oneOffTasks: base.oneOffTasks.map(updater) };
    });
    showToast('Justification recorded.');
  };

  const handleRestoreActive = (task: UnifiedTaskView) => {
    if (isChecklistPastDay) {
      mutatePastDayTasks(targetChecklistDate, (tasks) => ({
        tasks: tasks.map((t) =>
          t.id === task.id
            ? {
                ...t,
                status: 'active' as const,
                completedAt: undefined,
                alternativeText: undefined,
                justification: undefined,
              }
            : t
        ),
      }));
      return;
    }

    updateStateWithSnapshot((prev) => {
      const updater = <
        T extends {
          id: string;
          status: string;
          completedAt?: string;
          alternativeText?: string;
          justification?: string;
          deferredByTaskId?: string;
        }
      >(
        t: T
      ) =>
        t.id === task.id
          ? {
              ...t,
              status: 'active' as const,
              completedAt: undefined,
              alternativeText: undefined,
              justification: undefined,
              deferredByTaskId: undefined,
            }
          : t;

      return task.type === 'recurring'
        ? { ...prev, recurringTasks: prev.recurringTasks.map(updater) }
        : { ...prev, oneOffTasks: prev.oneOffTasks.map(updater) };
    });
  };

  const handleSetTaskPerformance = (
    task: UnifiedTaskView,
    rating: TaskPerformanceRating | undefined,
    overrideDateKey?: string
  ) => {
    const effectiveDateKey = overrideDateKey ?? dashboardDateKey;
    if (effectiveDateKey < todayKey) {
      mutatePastDayTasks(effectiveDateKey, (tasks) => ({
        tasks: tasks.map((t) =>
          t.id === task.id ? { ...t, performanceRating: rating } : t
        ),
      }));
      showToast(rating ? 'Learning & effort rating saved.' : 'Rating cleared.');
      return;
    }

    updateStateWithSnapshot((prev) => {
      const updater = <T extends { id: string; performanceRating?: TaskPerformanceRating }>(
        t: T
      ) => (t.id === task.id ? { ...t, performanceRating: rating } : t);
      return task.type === 'recurring'
        ? { ...prev, recurringTasks: prev.recurringTasks.map(updater) }
        : { ...prev, oneOffTasks: prev.oneOffTasks.map(updater) };
    });
    showToast(rating ? 'Learning & effort rating saved.' : 'Rating cleared.');
  };

  const handleSetRecurringDayOverride = useCallback(
    (dateKey: string, taskId: string, override: Partial<RecurringDayOverride> | null) => {
      updateStateWithSnapshot((prev) => {
        const dayMap = { ...(prev.recurringOverridesByDate[dateKey] ?? {}) };
        if (override === null) {
          delete dayMap[taskId];
        } else {
          dayMap[taskId] = {
            ...(dayMap[taskId] ?? { taskId, dateKey }),
            ...override,
            taskId,
            dateKey,
          };
        }

        const nextRecurringOverrides = {
          ...prev.recurringOverridesByDate,
          [dateKey]: dayMap,
        };

        const nextHistory = { ...prev.historyByDate };
        if (dateKey < prev.lastActiveDate && prev.historyByDate[dateKey]) {
          const existingEntry = prev.historyByDate[dateKey];
          const taskOverride = dayMap[taskId];
          let nextTasks = existingEntry.tasks;

          if (taskOverride?.hiddenForDay) {
            nextTasks = nextTasks.filter((t) => !(t.type === 'recurring' && t.id === taskId));
          } else {
            const existsInHistory = nextTasks.some((t) => t.type === 'recurring' && t.id === taskId);
            const baseTask = prev.recurringTasks.find((t) => t.id === taskId);
            if (existsInHistory && baseTask) {
              const eff = getEffectiveRecurringTask(baseTask, dateKey, nextRecurringOverrides);
              nextTasks = nextTasks.map((t) =>
                t.type === 'recurring' && t.id === taskId
                  ? { ...t, title: eff.title, priority: eff.priority, category: eff.category }
                  : t
              );
            } else if (!existsInHistory && baseTask) {
              const eff = getEffectiveRecurringTask(baseTask, dateKey, nextRecurringOverrides);
              nextTasks = [
                ...nextTasks,
                {
                  id: eff.id,
                  title: eff.title,
                  type: 'recurring' as const,
                  category: eff.category,
                  priority: eff.priority,
                  status: 'active' as const,
                  timeSpentSeconds: 0,
                  targetMinutes: eff.targetMinutes,
                },
              ];
            }
          }

          nextHistory[dateKey] = recomputeDailyHistoryEntry(
            dateKey,
            nextTasks,
            prev.focusSecondsByDate[dateKey] ?? existingEntry.focusSeconds ?? 0
          );
        }

        return {
          ...prev,
          recurringOverridesByDate: nextRecurringOverrides,
          historyByDate: nextHistory,
        };
      });

      if (override === null) {
        showToast(`Routine reverted to default for ${dateKey}.`);
      } else if (override.hiddenForDay === true) {
        showToast(`Hidden from Daily Tasks on ${dateKey}.`);
      } else if (override.hiddenForDay === false) {
        showToast(`Restored for ${dateKey}.`);
      } else {
        showToast(`Routine override saved for ${dateKey}.`);
      }
    },
    [updateStateWithSnapshot, showToast]
  );

  const handleSaveFullDayOverride = useCallback(
    (payload: {
      dateKey: string;
      mode: 'task' | 'text';
      content: string;
      priority: Priority;
      category: TaskCategory;
      includeDailyTasks: boolean;
    }) => {
      const nowIso = new Date().toISOString();
      updateStateWithSnapshot((prev) => {
        const existing = prev.fullDayOverridesByDate?.[payload.dateKey];
        let nextOneOffs = prev.oneOffTasks;
        let linkedTaskId = existing?.taskId;

        if (payload.mode === 'task') {
          const existingTask = linkedTaskId
            ? prev.oneOffTasks.find((t) => t.id === linkedTaskId && !t.archived)
            : undefined;
          if (existingTask) {
            nextOneOffs = prev.oneOffTasks.map((t) =>
              t.id === existingTask.id
                ? {
                    ...t,
                    title: payload.content,
                    priority: payload.priority,
                    category: payload.category,
                    scheduledDate: payload.dateKey,
                  }
                : t
            );
          } else {
            const newId = createId('ovr');
            linkedTaskId = newId;
            const newOverrideTask: OneOffTask = {
              id: newId,
              title: payload.content,
              priority: payload.priority,
              category: payload.category,
              scheduledDate: payload.dateKey,
              createdDate: prev.lastActiveDate,
              createdAt: nowIso,
              status: 'active',
              timeSpentSeconds: 0,
            };
            nextOneOffs = [...prev.oneOffTasks, newOverrideTask];
          }
        } else {
          linkedTaskId = undefined;
        }

        const nextFullOverrides: Record<string, FullDayOverride> = {
          ...(prev.fullDayOverridesByDate ?? {}),
          [payload.dateKey]: {
            dateKey: payload.dateKey,
            mode: payload.mode,
            content: payload.content,
            priority: payload.mode === 'task' ? payload.priority : undefined,
            category: payload.mode === 'task' ? payload.category : undefined,
            includeDailyTasks: payload.includeDailyTasks,
            taskId: linkedTaskId,
            updatedAt: nowIso,
          },
        };

        const nextHistory = { ...prev.historyByDate };
        if (payload.dateKey < prev.lastActiveDate) {
          nextHistory[payload.dateKey] = buildDailySnapshot(
            payload.dateKey,
            prev.recurringTasks,
            nextOneOffs,
            prev.recurringOverridesByDate,
            prev.focusSecondsByDate[payload.dateKey] ??
              prev.historyByDate[payload.dateKey]?.focusSeconds ??
              0,
            nextFullOverrides
          );
        }

        return {
          ...prev,
          oneOffTasks: nextOneOffs,
          fullDayOverridesByDate: nextFullOverrides,
          historyByDate: nextHistory,
        };
      });
      showToast(
        payload.includeDailyTasks
          ? `Day override saved for ${payload.dateKey} (with daily tasks).`
          : `Day override active for ${payload.dateKey} — regular tasks hidden.`
      );
    },
    [updateStateWithSnapshot, showToast]
  );

  const handleToggleFullDayIncludeDaily = useCallback(
    (dateKey: string) => {
      updateStateWithSnapshot((prev) => {
        const existing = prev.fullDayOverridesByDate?.[dateKey];
        if (!existing) return prev;
        const nextInclude = !existing.includeDailyTasks;
        const nextFullOverrides: Record<string, FullDayOverride> = {
          ...prev.fullDayOverridesByDate,
          [dateKey]: {
            ...existing,
            includeDailyTasks: nextInclude,
            updatedAt: new Date().toISOString(),
          },
        };
        const nextHistory = { ...prev.historyByDate };
        if (dateKey < prev.lastActiveDate) {
          nextHistory[dateKey] = buildDailySnapshot(
            dateKey,
            prev.recurringTasks,
            prev.oneOffTasks,
            prev.recurringOverridesByDate,
            prev.focusSecondsByDate[dateKey] ?? prev.historyByDate[dateKey]?.focusSeconds ?? 0,
            nextFullOverrides
          );
        }
        return {
          ...prev,
          fullDayOverridesByDate: nextFullOverrides,
          historyByDate: nextHistory,
        };
      });
    },
    [updateStateWithSnapshot]
  );

  const handleClearFullDayOverride = useCallback(
    (dateKey: string) => {
      updateStateWithSnapshot((prev) => {
        const existing = prev.fullDayOverridesByDate?.[dateKey];
        if (!existing) return prev;
        const nextFullOverrides = { ...prev.fullDayOverridesByDate };
        delete nextFullOverrides[dateKey];

        const nextOneOffs = existing.taskId
          ? prev.oneOffTasks.filter(
              (t) =>
                !(
                  t.id === existing.taskId &&
                  t.timeSpentSeconds === 0 &&
                  t.status === 'active'
                )
            )
          : prev.oneOffTasks;

        const nextHistory = { ...prev.historyByDate };
        if (dateKey < prev.lastActiveDate) {
          nextHistory[dateKey] = buildDailySnapshot(
            dateKey,
            prev.recurringTasks,
            nextOneOffs,
            prev.recurringOverridesByDate,
            prev.focusSecondsByDate[dateKey] ?? prev.historyByDate[dateKey]?.focusSeconds ?? 0,
            nextFullOverrides
          );
        }

        return {
          ...prev,
          oneOffTasks: nextOneOffs,
          fullDayOverridesByDate: nextFullOverrides,
          historyByDate: nextHistory,
        };
      });
      showToast(`Day override cleared for ${dateKey}. Daily tasks restored.`);
    },
    [updateStateWithSnapshot, showToast]
  );

  const handleUpdateTask = (
    task: UnifiedTaskView,
    updates: {
      title: string;
      priority: Priority;
      category: TaskCategory;
      type: TaskType;
      scope: 'today-only' | 'template';
    }
  ) => {
    if (isChecklistPastDay) {
      mutatePastDayTasks(targetChecklistDate, (tasks) => ({
        tasks: tasks.map((t) =>
          t.id === task.id
            ? {
                ...t,
                title: updates.title,
                priority: updates.priority,
                category: updates.category,
                type: updates.type,
              }
            : t
        ),
      }));
      showToast('Previous day activity updated.');
      return;
    }

    if (task.type === 'recurring' && updates.type === 'recurring' && updates.scope === 'today-only') {
      handleSetRecurringDayOverride(todayKey, task.id, {
        title: updates.title,
        priority: updates.priority,
        category: updates.category,
        hiddenForDay: false,
      });
      showToast('Updated for today only.');
      return;
    }

    updateStateWithSnapshot((prev) => {
      if (updates.type === task.type) {
        if (task.type === 'recurring') {
          return {
            ...prev,
            recurringTasks: prev.recurringTasks.map((t) =>
              t.id === task.id
                ? {
                    ...t,
                    title: updates.title,
                    priority: updates.priority,
                    category: updates.category,
                  }
                : t
            ),
          };
        }
        return {
          ...prev,
          oneOffTasks: prev.oneOffTasks.map((t) =>
            t.id === task.id
              ? {
                  ...t,
                  title: updates.title,
                  priority: updates.priority,
                  category: updates.category,
                }
              : t
          ),
        };
      }

      if (task.type === 'recurring' && updates.type === 'one-off') {
        const source = prev.recurringTasks.find((t) => t.id === task.id);
        if (!source) return prev;
        return {
          ...prev,
          recurringTasks: prev.recurringTasks.filter((t) => t.id !== task.id),
          oneOffTasks: [
            ...prev.oneOffTasks,
            {
              id: createId('todo'),
              title: updates.title,
              priority: updates.priority,
              category: updates.category,
              scheduledDate: prev.lastActiveDate,
              createdDate: prev.lastActiveDate,
              createdAt: source.createdAt,
              status: source.status,
              timeSpentSeconds: source.timeSpentSeconds ?? 0,
              targetMinutes: source.targetMinutes,
              completedAt: source.completedAt,
              alternativeText: source.alternativeText,
              justification: source.justification,
              comments: source.comments,
            },
          ],
        };
      }

      const sourceOneOff = prev.oneOffTasks.find((t) => t.id === task.id);
      if (!sourceOneOff) return prev;
      return {
        ...prev,
        oneOffTasks: prev.oneOffTasks.filter((t) => t.id !== task.id),
        recurringTasks: [
          ...prev.recurringTasks,
          {
            id: createId('rec'),
            title: updates.title,
            priority: updates.priority,
            category: updates.category,
            createdAt: sourceOneOff.createdAt,
            status: sourceOneOff.status,
            timeSpentSeconds: sourceOneOff.timeSpentSeconds ?? 0,
            targetMinutes: sourceOneOff.targetMinutes,
            completedAt: sourceOneOff.completedAt,
            alternativeText: sourceOneOff.alternativeText,
            justification: sourceOneOff.justification,
            comments: sourceOneOff.comments,
          },
        ],
      };
    });
    showToast('Task updated.');
  };

  // Per-task comment handlers
  const handleAddTaskComment = (
    taskId: string,
    taskType: TaskType,
    text: string
  ) => {
    const cleaned = text.trim();
    if (!cleaned) return;
    if (isChecklistPastDay) {
      const nowIso = new Date().toISOString();
      const newComment = { id: createId('cmt'), text: cleaned, createdAt: nowIso };
      mutatePastDayTasks(targetChecklistDate, (tasks) => ({
        tasks: tasks.map((t) =>
          t.id === taskId ? { ...t, comments: [...(t.comments ?? []), newComment] } : t
        ),
      }));
      showToast('Comment added.');
      return;
    }

    const nowIso = new Date().toISOString();
    const newComment = { id: createId('cmt'), text: cleaned, createdAt: nowIso };
    updateStateWithSnapshot((prev) => {
      const append = <T extends { id: string; comments?: AppState['recurringTasks'][number]['comments'] }>(
        t: T
      ) =>
        t.id === taskId ? { ...t, comments: [...(t.comments ?? []), newComment] } : t;
      return taskType === 'recurring'
        ? { ...prev, recurringTasks: prev.recurringTasks.map(append) }
        : { ...prev, oneOffTasks: prev.oneOffTasks.map(append) };
    });
    showToast('Comment added.');
  };

  const handleEditTaskComment = (
    taskId: string,
    taskType: TaskType,
    commentId: string,
    text: string
  ) => {
    const cleaned = text.trim();
    if (!cleaned) return;
    if (isChecklistPastDay) {
      const nowIso = new Date().toISOString();
      mutatePastDayTasks(targetChecklistDate, (tasks) => ({
        tasks: tasks.map((t) =>
          t.id === taskId
            ? {
                ...t,
                comments: (t.comments ?? []).map((c) =>
                  c.id === commentId ? { ...c, text: cleaned, updatedAt: nowIso } : c
                ),
              }
            : t
        ),
      }));
      showToast('Comment updated.');
      return;
    }

    const nowIso = new Date().toISOString();
    updateStateWithSnapshot((prev) => {
      const patch = <T extends { id: string; comments?: AppState['recurringTasks'][number]['comments'] }>(
        t: T
      ) =>
        t.id === taskId
          ? {
              ...t,
              comments: (t.comments ?? []).map((c) =>
                c.id === commentId ? { ...c, text: cleaned, updatedAt: nowIso } : c
              ),
            }
          : t;
      return taskType === 'recurring'
        ? { ...prev, recurringTasks: prev.recurringTasks.map(patch) }
        : { ...prev, oneOffTasks: prev.oneOffTasks.map(patch) };
    });
    showToast('Comment updated.');
  };

  const handleDeleteTaskComment = (
    taskId: string,
    taskType: TaskType,
    commentId: string
  ) => {
    if (isChecklistPastDay) {
      mutatePastDayTasks(targetChecklistDate, (tasks) => ({
        tasks: tasks.map((t) => {
          if (t.id !== taskId) return t;
          const remaining = (t.comments ?? []).filter((c) => c.id !== commentId);
          return { ...t, comments: remaining.length > 0 ? remaining : undefined };
        }),
      }));
      showToast('Comment deleted.');
      return;
    }

    updateStateWithSnapshot((prev) => {
      const remove = <T extends { id: string; comments?: AppState['recurringTasks'][number]['comments'] }>(
        t: T
      ) => {
        if (t.id !== taskId) return t;
        const remaining = (t.comments ?? []).filter((c) => c.id !== commentId);
        return { ...t, comments: remaining.length > 0 ? remaining : undefined };
      };
      return taskType === 'recurring'
        ? { ...prev, recurringTasks: prev.recurringTasks.map(remove) }
        : { ...prev, oneOffTasks: prev.oneOffTasks.map(remove) };
    });
    showToast('Comment deleted.');
  };

  // Weekly goal comment handlers
  const handleAddGoalComment = (goalId: string, text: string) => {
    const cleaned = text.trim();
    if (!cleaned) return;
    const nowIso = new Date().toISOString();
    const newComment = { id: createId('cmt'), text: cleaned, createdAt: nowIso };
    setState((prev) => ({
      ...prev,
      weeklyGoals: prev.weeklyGoals.map((g) =>
        g.id === goalId ? { ...g, comments: [...(g.comments ?? []), newComment] } : g
      ),
    }));
    showToast('Comment added to weekly goal.');
  };

  const handleEditGoalComment = (goalId: string, commentId: string, text: string) => {
    const cleaned = text.trim();
    if (!cleaned) return;
    const nowIso = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      weeklyGoals: prev.weeklyGoals.map((g) =>
        g.id === goalId
          ? {
              ...g,
              comments: (g.comments ?? []).map((c) =>
                c.id === commentId ? { ...c, text: cleaned, updatedAt: nowIso } : c
              ),
            }
          : g
      ),
    }));
    showToast('Comment updated.');
  };

  const handleDeleteGoalComment = (goalId: string, commentId: string) => {
    setState((prev) => ({
      ...prev,
      weeklyGoals: prev.weeklyGoals.map((g) => {
        if (g.id !== goalId) return g;
        const remaining = (g.comments ?? []).filter((c) => c.id !== commentId);
        return { ...g, comments: remaining.length > 0 ? remaining : undefined };
      }),
    }));
    showToast('Comment deleted.');
  };

  // History log comment handlers (syncs with live tasks if editing todayKey)
  const handleAddHistoryTaskComment = (dateKey: string, taskId: string, text: string) => {
    const entry = state.historyByDate[dateKey];
    const snapTask = entry?.tasks.find((t) => t.id === taskId);
    if (dateKey === todayKey && snapTask) {
      handleAddTaskComment(taskId, snapTask.type, text);
      return;
    }
    const cleaned = text.trim();
    if (!cleaned || !entry) return;
    const nowIso = new Date().toISOString();
    const newComment = { id: createId('cmt'), text: cleaned, createdAt: nowIso };
    setState((prev) => {
      const target = prev.historyByDate[dateKey];
      if (!target) return prev;
      return {
        ...prev,
        historyByDate: {
          ...prev.historyByDate,
          [dateKey]: {
            ...target,
            tasks: target.tasks.map((t) =>
              t.id === taskId ? { ...t, comments: [...(t.comments ?? []), newComment] } : t
            ),
          },
        },
      };
    });
    showToast('Comment added.');
  };

  const handleEditHistoryTaskComment = (
    dateKey: string,
    taskId: string,
    commentId: string,
    text: string
  ) => {
    const entry = state.historyByDate[dateKey];
    const snapTask = entry?.tasks.find((t) => t.id === taskId);
    if (dateKey === todayKey && snapTask) {
      handleEditTaskComment(taskId, snapTask.type, commentId, text);
      return;
    }
    const cleaned = text.trim();
    if (!cleaned || !entry) return;
    const nowIso = new Date().toISOString();
    setState((prev) => {
      const target = prev.historyByDate[dateKey];
      if (!target) return prev;
      return {
        ...prev,
        historyByDate: {
          ...prev.historyByDate,
          [dateKey]: {
            ...target,
            tasks: target.tasks.map((t) =>
              t.id === taskId
                ? {
                    ...t,
                    comments: (t.comments ?? []).map((c) =>
                      c.id === commentId ? { ...c, text: cleaned, updatedAt: nowIso } : c
                    ),
                  }
                : t
            ),
          },
        },
      };
    });
    showToast('Comment updated.');
  };

  const handleDeleteHistoryTaskComment = (
    dateKey: string,
    taskId: string,
    commentId: string
  ) => {
    const entry = state.historyByDate[dateKey];
    const snapTask = entry?.tasks.find((t) => t.id === taskId);
    if (dateKey === todayKey && snapTask) {
      handleDeleteTaskComment(taskId, snapTask.type, commentId);
      return;
    }
    if (!entry) return;
    setState((prev) => {
      const target = prev.historyByDate[dateKey];
      if (!target) return prev;
      return {
        ...prev,
        historyByDate: {
          ...prev.historyByDate,
          [dateKey]: {
            ...target,
            tasks: target.tasks.map((t) => {
              if (t.id !== taskId) return t;
              const remaining = (t.comments ?? []).filter((c) => c.id !== commentId);
              return { ...t, comments: remaining.length > 0 ? remaining : undefined };
            }),
          },
        },
      };
    });
    showToast('Comment deleted.');
  };

  const handleHideRecurringForToday = (task: UnifiedTaskView) => {
    handleSetRecurringDayOverride(todayKey, task.id, { hiddenForDay: true });
    showToast('Routine paused for today only.');
  };

  const handleDeleteTask = (task: UnifiedTaskView) => {
    const activeTimerDate = state.activeTaskTimer?.dateKey ?? state.lastActiveDate;
    if (
      state.activeTaskTimer?.taskId === task.id &&
      activeTimerDate === targetChecklistDate
    ) {
      focusLastTickMsRef.current = null;
    }
    if (isChecklistPastDay) {
      mutatePastDayTasks(targetChecklistDate, (tasks, prevFocus) => {
        const target = tasks.find((t) => t.id === task.id);
        const removedSec = target?.timeSpentSeconds ?? 0;
        return {
          tasks: tasks.filter((t) => t.id !== task.id),
          nextFocusSeconds: Math.max(0, prevFocus - removedSec),
        };
      });
      setState((prev) => {
        const currentTimerDate = prev.activeTaskTimer?.dateKey ?? prev.lastActiveDate;
        const stopTimer =
          prev.activeTaskTimer?.taskId === task.id && currentTimerDate === targetChecklistDate
            ? null
            : prev.activeTaskTimer;
        return {
          ...prev,
          activeTaskTimer: stopTimer,
          oneOffTasks: prev.oneOffTasks.filter(
            (t) => !(t.id === task.id && t.scheduledDate === targetChecklistDate)
          ),
        };
      });
      showToast('Activity removed from past day.');
      return;
    }

    updateStateWithSnapshot((prev) => {
      const currentTimerDate = prev.activeTaskTimer?.dateKey ?? prev.lastActiveDate;
      const stopActiveTimer =
        prev.activeTaskTimer?.taskId === task.id && currentTimerDate === prev.lastActiveDate
          ? null
          : prev.activeTaskTimer;
      if (task.type === 'recurring') {
        return {
          ...prev,
          activeTaskTimer: stopActiveTimer,
          recurringTasks: prev.recurringTasks.filter((t) => t.id !== task.id),
        };
      }
      return {
        ...prev,
        activeTaskTimer: stopActiveTimer,
        oneOffTasks: prev.oneOffTasks.filter((t) => t.id !== task.id),
      };
    });
    showToast('Task deleted.');
  };

  const handleResetTodayRecurring = () => {
    updateStateWithSnapshot((prev) => ({
      ...prev,
      recurringTasks: prev.recurringTasks.map((t) => ({
        ...t,
        status: 'active',
        timeSpentSeconds: 0,
        completedAt: undefined,
        alternativeText: undefined,
        justification: undefined,
        comments: undefined,
        performanceRating: undefined,
        deferredByTaskId: undefined,
      })),
    }));
    showToast("Today's recurring checklist reset.");
  };

  const handleArchiveCompletedOneOffs = () => {
    updateStateWithSnapshot((prev) => ({
      ...prev,
      oneOffTasks: prev.oneOffTasks.map((t) =>
        t.status !== 'active' ? { ...t, archived: true } : t
      ),
    }));
    showToast('Finished one-off tasks archived.');
  };

  const handleDeleteDay = (dateKey: string) => {
    setState((prev) => {
      const nextHistory = { ...prev.historyByDate };
      delete nextHistory[dateKey];
      const nextNotes = { ...prev.notesByDate };
      delete nextNotes[dateKey];
      const nextWater = { ...prev.waterByDate };
      delete nextWater[dateKey];
      const nextFocus = { ...prev.focusSecondsByDate };
      delete nextFocus[dateKey];
      const nextOverrides = { ...prev.recurringOverridesByDate };
      delete nextOverrides[dateKey];
      const nextFullOverrides = { ...(prev.fullDayOverridesByDate ?? {}) };
      delete nextFullOverrides[dateKey];

      const removedTaskIds = new Set(
        prev.oneOffTasks.filter((t) => t.scheduledDate === dateKey).map((t) => t.id)
      );
      const nextOneOffs = prev.oneOffTasks.filter((t) => t.scheduledDate !== dateKey);

      const isRemovingToday = dateKey === prev.lastActiveDate;
      const nextRecurring = isRemovingToday
        ? prev.recurringTasks.map((t) => ({
            ...t,
            status: 'active' as const,
            timeSpentSeconds: 0,
            completedAt: undefined,
            alternativeText: undefined,
            justification: undefined,
            comments: undefined,
            performanceRating: undefined,
            deferredByTaskId: undefined,
          }))
        : prev.recurringTasks;

      const activeDate = prev.activeTaskTimer?.dateKey ?? prev.lastActiveDate;
      const stopTimer =
        isRemovingToday ||
        activeDate === dateKey ||
        (prev.activeTaskTimer && removedTaskIds.has(prev.activeTaskTimer.taskId))
          ? null
          : prev.activeTaskTimer;

      if (stopTimer === null && isRemovingToday) {
        setGeneralTimerRunning(false);
      }

      if (!isRemovingToday && nextHistory[prev.lastActiveDate]) {
        nextHistory[prev.lastActiveDate] = buildDailySnapshot(
          prev.lastActiveDate,
          nextRecurring,
          nextOneOffs,
          nextOverrides,
          nextFocus[prev.lastActiveDate] ?? 0,
          nextFullOverrides
        );
      }

      return {
        ...prev,
        activeTaskTimer: stopTimer,
        recurringTasks: nextRecurring,
        oneOffTasks: nextOneOffs,
        recurringOverridesByDate: nextOverrides,
        fullDayOverridesByDate: nextFullOverrides,
        notesByDate: nextNotes,
        waterByDate: nextWater,
        focusSecondsByDate: nextFocus,
        historyByDate: nextHistory,
      };
    });
    showToast(`Removed all data for ${dateKey}.`);
  };

  const handleClearOverdueOneOffs = () => {
    updateStateWithSnapshot((prev) => {
      const overdueIds = new Set(
        prev.oneOffTasks
          .filter((t) => !t.archived && t.scheduledDate < prev.lastActiveDate)
          .map((t) => t.id)
      );
      return {
        ...prev,
        activeTaskTimer:
          prev.activeTaskTimer && overdueIds.has(prev.activeTaskTimer.taskId)
            ? null
            : prev.activeTaskTimer,
        oneOffTasks: prev.oneOffTasks.filter((t) => !overdueIds.has(t.id)),
      };
    });
    showToast('Removed tasks from previous days.');
  };

  const handleMoveOverdueToToday = () => {
    updateStateWithSnapshot((prev) => ({
      ...prev,
      oneOffTasks: prev.oneOffTasks.map((t) =>
        !t.archived && t.scheduledDate < prev.lastActiveDate
          ? { ...t, scheduledDate: prev.lastActiveDate }
          : t
      ),
    }));
    showToast('Previous day tasks moved to today.');
  };

  // Notes & Water handlers
  const handleUpdateNote = (dateKey: string, content: string) => {
    const nowIso = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      notesByDate: {
        ...prev.notesByDate,
        [dateKey]: { dateKey, content, updatedAt: nowIso },
      },
    }));
  };

  const handleClearNote = (dateKey: string) => {
    setState((prev) => {
      const nextNotes = { ...prev.notesByDate };
      delete nextNotes[dateKey];
      return { ...prev, notesByDate: nextNotes };
    });
    showToast('Daily note cleared.');
  };

  const handleAddStickyNote = (payload: {
    title: string;
    content: string;
    color: StickyNoteColor;
  }) => {
    const nowIso = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      stickyNotes: [
        {
          id: createId('note'),
          title: payload.title.trim() || 'Untitled note',
          content: payload.content,
          color: payload.color,
          createdAt: nowIso,
          updatedAt: nowIso,
        },
        ...(prev.stickyNotes ?? []),
      ],
    }));
  };

  const handleUpdateStickyNote = (
    id: string,
    payload: { title: string; content: string; color: StickyNoteColor }
  ) => {
    const nowIso = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      stickyNotes: (prev.stickyNotes ?? []).map((n) =>
        n.id === id
          ? {
              ...n,
              title: payload.title.trim() || 'Untitled note',
              content: payload.content,
              color: payload.color,
              updatedAt: nowIso,
            }
          : n
      ),
    }));
  };

  const handleDeleteStickyNote = (id: string) => {
    setState((prev) => ({
      ...prev,
      stickyNotes: (prev.stickyNotes ?? []).filter((n) => n.id !== id),
    }));
    showToast('Note deleted.');
  };

  const handleUpdateWater = (dateKey: string, glasses: number, goal: number) => {
    setState((prev) => ({
      ...prev,
      waterByDate: {
        ...prev.waterByDate,
        [dateKey]: { dateKey, glasses, goal },
      },
    }));
  };

  // Weekly & custom-duration goals handlers
  const handleAddWeeklyGoal = (payload: {
    title: string;
    weekStart: string;
    startDate: string;
    endDate: string;
    priority: Priority;
    category: TaskCategory;
    targetCount: number;
  }) => {
    const nowIso = new Date().toISOString();
    const safeStart = payload.startDate;
    const safeEnd = payload.endDate < safeStart ? safeStart : payload.endDate;
    setState((prev) => ({
      ...prev,
      weeklyGoals: [
        ...prev.weeklyGoals,
        {
          id: createId('wg'),
          title: payload.title,
          weekStart: payload.weekStart,
          startDate: safeStart,
          endDate: safeEnd,
          priority: payload.priority,
          category: payload.category,
          targetCount: payload.targetCount,
          currentCount: 0,
          status: 'active',
          createdAt: nowIso,
        },
      ],
    }));
    showToast('Goal added.');
  };

  const handleUpdateWeeklyProgress = (goalId: string, delta: number) => {
    const nowIso = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      weeklyGoals: prev.weeklyGoals.map((g) => {
        if (g.id !== goalId) return g;
        const nextCount = Math.max(0, g.currentCount + delta);
        const autoAchieved = nextCount >= g.targetCount;
        return {
          ...g,
          currentCount: nextCount,
          status: autoAchieved ? 'achieved' : g.status === 'achieved' ? 'active' : g.status,
          completedAt: autoAchieved ? nowIso : undefined,
        };
      }),
    }));
  };

  const handleMarkWeeklyAchieved = (goalId: string) => {
    const nowIso = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      weeklyGoals: prev.weeklyGoals.map((g) =>
        g.id === goalId
          ? {
              ...g,
              currentCount: Math.max(g.currentCount, g.targetCount),
              status: 'achieved',
              completedAt: nowIso,
              alternativeText: undefined,
              justification: undefined,
            }
          : g
      ),
    }));
    showToast('Weekly goal marked achieved.');
  };

  const handleMarkWeeklyAlternative = (goalId: string, alternativeText: string) => {
    setState((prev) => ({
      ...prev,
      weeklyGoals: prev.weeklyGoals.map((g) =>
        g.id === goalId
          ? {
              ...g,
              status: 'alternative',
              alternativeText,
              justification: undefined,
              completedAt: undefined,
            }
          : g
      ),
    }));
    showToast('Weekly goal alternative logged.');
  };

  const handleMarkWeeklyMissed = (goalId: string, justification: string) => {
    setState((prev) => ({
      ...prev,
      weeklyGoals: prev.weeklyGoals.map((g) =>
        g.id === goalId
          ? {
              ...g,
              status: 'missed',
              justification,
              alternativeText: undefined,
              completedAt: undefined,
            }
          : g
      ),
    }));
    showToast('Weekly goal justification saved.');
  };

  const handleReopenWeeklyGoal = (goalId: string) => {
    setState((prev) => ({
      ...prev,
      weeklyGoals: prev.weeklyGoals.map((g) =>
        g.id === goalId
          ? {
              ...g,
              status: 'active',
              alternativeText: undefined,
              justification: undefined,
              completedAt: undefined,
            }
          : g
      ),
    }));
  };

  const handleEditWeeklyGoal = (
    goalId: string,
    updates: {
      title: string;
      priority: Priority;
      targetCount: number;
      startDate: string;
      endDate: string;
    }
  ) => {
    const safeStart = updates.startDate;
    const safeEnd = updates.endDate < safeStart ? safeStart : updates.endDate;
    setState((prev) => ({
      ...prev,
      weeklyGoals: prev.weeklyGoals.map((g) =>
        g.id === goalId
          ? {
              ...g,
              title: updates.title,
              priority: updates.priority,
              targetCount: updates.targetCount,
              startDate: safeStart,
              endDate: safeEnd,
              weekStart: getWeekStartKey(parseDateKey(safeStart)),
              status: g.currentCount >= updates.targetCount ? 'achieved' : g.status,
            }
          : g
      ),
    }));
    showToast('Goal updated.');
  };

  const handleDeleteWeeklyGoal = (goalId: string) => {
    setState((prev) => ({
      ...prev,
      weeklyGoals: prev.weeklyGoals.filter((g) => g.id !== goalId),
    }));
    showToast('Goal removed.');
  };

  const handleCarryGoalToCurrentWeek = (goal: WeeklyGoal) => {
    const oldStart = goal.startDate ?? goal.weekStart;
    const oldEnd = goal.endDate ?? shiftDateKey(goal.weekStart, 6);
    const spanDays = Math.max(
      1,
      Math.round(
        (parseDateKey(oldEnd).getTime() - parseDateKey(oldStart).getTime()) / 86400000
      ) + 1
    );
    const newStart = todayKey;
    const newEnd = shiftDateKey(newStart, spanDays - 1);
    setState((prev) => ({
      ...prev,
      weeklyGoals: prev.weeklyGoals.map((g) =>
        g.id === goal.id
          ? {
              ...g,
              weekStart: currentWeekStart,
              startDate: newStart,
              endDate: newEnd,
              status: 'active',
              alternativeText: undefined,
              justification: undefined,
            }
          : g
      ),
    }));
    showToast('Goal rescheduled starting today.');
  };

  // Daily Goal Progress Log handlers
  const handleAddGoalDailyLog = (payload: {
    goalId: string;
    dateKey: string;
    workDone: string;
    minutesSpent?: number;
    progressDelta?: number;
  }) => {
    const logId = createId('glog');
    const nowIso = new Date().toISOString();
    const delta = payload.progressDelta ?? 0;

    setState((prev) => ({
      ...prev,
      weeklyGoals: prev.weeklyGoals.map((g) => {
        if (g.id !== payload.goalId) return g;
        const nextCount = Math.max(0, g.currentCount + delta);
        const nextLogs = [
          {
            id: logId,
            dateKey: payload.dateKey,
            workDone: payload.workDone,
            minutesSpent: payload.minutesSpent,
            progressDelta: delta > 0 ? delta : undefined,
            createdAt: nowIso,
          },
          ...(g.dailyLogs ?? []),
        ];
        return {
          ...g,
          currentCount: nextCount,
          dailyLogs: nextLogs,
          status:
            g.status === 'active' && nextCount >= g.targetCount ? 'achieved' : g.status,
          completedAt:
            g.status === 'active' && nextCount >= g.targetCount ? nowIso : g.completedAt,
        };
      }),
    }));
    showToast('Daily goal work logged.');
  };

  const getUnloggedGoalsForDate = useCallback(
    (goalsList: WeeklyGoal[], dateKey: string): WeeklyGoal[] =>
      goalsList.filter((g) => {
        if (g.status !== 'active') return false;
        const start = g.startDate ?? g.weekStart;
        const end = g.endDate ?? shiftDateKey(g.weekStart, 6);
        if (dateKey < start || dateKey > end) return false;
        const createdKey = (g.createdAt ?? '').slice(0, 10);
        if (createdKey && createdKey > dateKey) return false;
        return !(g.dailyLogs ?? []).some((l) => l.dateKey === dateKey);
      }),
    []
  );

  // Trigger mandatory previous-day goal check-in when returning on a new day
  useEffect(() => {
    if (!state.settings.goalCheckInEnabled) {
      if (goalCheckInPrompt) setGoalCheckInPrompt(null);
      return;
    }
    if (goalCheckInPrompt) return;
    const prevKey = shiftDateKey(state.lastActiveDate, -1);
    const hasPrevActivity = Boolean(state.historyByDate[prevKey]);
    if (!hasPrevActivity) return;
    const unloggedPrev = getUnloggedGoalsForDate(state.weeklyGoals, prevKey);
    if (unloggedPrev.length > 0) {
      setGoalCheckInPrompt({
        dateKey: prevKey,
        triggerReason: 'previous_day',
        isMandatory: true,
      });
    }
  }, [
    state.settings.goalCheckInEnabled,
    state.lastActiveDate,
    state.historyByDate,
    state.weeklyGoals,
    goalCheckInPrompt,
    getUnloggedGoalsForDate,
  ]);

  const handleSubmitGoalCheckInLogs = (entries: GoalCheckInSubmission[]) => {
    if (entries.length === 0) return;
    const nowIso = new Date().toISOString();
    const byGoal = new Map(entries.map((e) => [e.goalId, e]));
    setState((prev) => ({
      ...prev,
      weeklyGoals: prev.weeklyGoals.map((g) => {
        const entry = byGoal.get(g.id);
        if (!entry) return g;
        const delta = entry.progressDelta ?? 0;
        const nextCount = Math.max(0, g.currentCount + delta);
        const nextLogs = [
          {
            id: createId('glog'),
            dateKey: entry.dateKey,
            workDone: entry.workDone,
            progressDelta: delta > 0 ? delta : undefined,
            createdAt: nowIso,
          },
          ...(g.dailyLogs ?? []),
        ];
        const hitTarget = g.status === 'active' && nextCount >= g.targetCount;
        return {
          ...g,
          currentCount: nextCount,
          dailyLogs: nextLogs,
          status: hitTarget ? 'achieved' : g.status,
          completedAt: hitTarget ? nowIso : g.completedAt,
        };
      }),
    }));
    setGoalCheckInPrompt(null);
    showToast('Goal check-in saved.');
  };

  const handleDeleteGoalDailyLog = (goalId: string, logId: string) => {
    setState((prev) => ({
      ...prev,
      weeklyGoals: prev.weeklyGoals.map((g) => {
        if (g.id !== goalId) return g;
        const targetLog = g.dailyLogs?.find((l) => l.id === logId);
        const nextLogs = (g.dailyLogs ?? []).filter((l) => l.id !== logId);
        const dec = targetLog?.progressDelta ?? 0;
        return {
          ...g,
          currentCount: dec > 0 ? Math.max(0, g.currentCount - dec) : g.currentCount,
          dailyLogs: nextLogs.length > 0 ? nextLogs : undefined,
        };
      }),
    }));
    showToast('Goal log entry removed.');
  };

  // Daily Learning & What I Did reflection handler
  const handleUpdateReflection = (
    dateKey: string,
    updates: { learned?: string; didToday?: string }
  ) => {
    const nowIso = new Date().toISOString();
    setState((prev) => {
      const existing = prev.dailyReflectionsByDate[dateKey] ?? {
        dateKey,
        learned: '',
        didToday: '',
        updatedAt: nowIso,
      };
      return {
        ...prev,
        dailyReflectionsByDate: {
          ...prev.dailyReflectionsByDate,
          [dateKey]: {
            ...existing,
            learned: updates.learned !== undefined ? updates.learned : existing.learned,
            didToday: updates.didToday !== undefined ? updates.didToday : existing.didToday,
            updatedAt: nowIso,
          },
        },
      };
    });
  };

  const toggleTheme = (nextTheme?: 'light' | 'dark') => {
    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        theme: nextTheme ?? (prev.settings.theme === 'dark' ? 'light' : 'dark'),
      },
    }));
  };

  const hasActiveFilters =
    statusFilter !== 'all' ||
    typeFilter !== 'all' ||
    priorityFilter !== 'all' ||
    searchQuery.trim().length > 0;

  const primaryClientTask = activeHighClientTasks[0];
  const anyTimerRunning = Boolean(state.activeTaskTimer) || generalTimerRunning;
  const overduePastTasks = useMemo(
    () => unifiedTasks.filter((t) => t.type === 'one-off' && t.scheduledDate && t.scheduledDate < todayKey),
    [unifiedTasks, todayKey]
  );

  const renderChecklistWorkspace = () => {
    const yesterdayKey = shiftDateKey(todayKey, -1);
    const yesterdayTasks = getPastDayBaseTasks(state, yesterdayKey);
    const allYesterdayTicked =
      yesterdayTasks.length > 0 && yesterdayTasks.every((t) => t.status !== 'active');
    const allTodayTicked =
      checklistSourceTasks.length > 0 &&
      checklistSourceTasks.every((t) => t.status !== 'active');

    const dayDoneCount = checklistSourceTasks.filter(
      (t) => t.status === 'completed' || t.status === 'alternative'
    ).length;
    const dayDeferredCount = checklistSourceTasks.filter(
      (t) => t.status === 'client_deferred'
    ).length;
    const dayDenom = Math.max(0, checklistSourceTasks.length - dayDeferredCount);
    const dayRate =
      dayDenom > 0
        ? Math.round((dayDoneCount / dayDenom) * 100)
        : checklistSourceTasks.length > 0 && dayDeferredCount === checklistSourceTasks.length
        ? 100
        : 0;
    const dayTotalTimeSeconds = isChecklistFutureDay
      ? 0
      : isChecklistPastDay
      ? dashboardFocusSeconds
      : todayFocusSeconds;
    const tomorrowKey = shiftDateKey(todayKey, 1);
    const activeFullOverride = state.fullDayOverridesByDate?.[targetChecklistDate];
    const hiddenRecurringForDayCount = Object.values(
      state.recurringOverridesByDate[targetChecklistDate] ?? {}
    ).filter((ov) => ov.hiddenForDay).length;

    const taskKeyMap = new Map<string, string>();
    let recIdx = 1;
    let clientIdx = 1;
    let todoIdx = 1;
    checklistSourceTasks.forEach((t) => {
      if (t.category === 'client') {
        taskKeyMap.set(t.id, `CL-${clientIdx++}`);
      } else if (t.type === 'recurring') {
        taskKeyMap.set(t.id, `DR-${recIdx++}`);
      } else {
        taskKeyMap.set(t.id, `TS-${todoIdx++}`);
      }
    });

    const toggleGroup = (id: string) => {
      setCollapsedGroups((prev) => ({ ...prev, [id]: !prev[id] }));
    };

    return (
      <div className="space-y-4">
        {/* Clean Jira Day Header & Date Switcher */}
        <div className="flex flex-col gap-3 border-b border-[#DFE1E6] pb-3 lg:flex-row lg:items-center lg:justify-between dark:border-[#2C333A]">
          <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
            <h2 className="font-display text-[17px] font-semibold tracking-tight text-[#172B4D] dark:text-[#DEE4EA]">
              {formatReadableDate(targetChecklistDate, todayKey)}
            </h2>
            <span className="font-mono text-xs tabular-nums text-[#626F86] dark:text-[#8C9BAB]">
              {targetChecklistDate}
            </span>
            <span aria-hidden="true" className="text-[#C1C7D0] dark:text-[#454F59]">·</span>
            <span className="font-mono text-xs tabular-nums text-[#44546F] dark:text-[#9FADBC]">
              {dayDoneCount}/{checklistSourceTasks.length} done ({dayRate}%)
            </span>
            <span aria-hidden="true" className="text-[#C1C7D0] dark:text-[#454F59]">·</span>
            <span className="inline-flex items-center gap-1 font-mono text-xs tabular-nums text-[#44546F] dark:text-[#9FADBC]">
              <Clock className="h-3 w-3 text-[#0E4E7B] dark:text-[#66B2E2]" aria-hidden="true" />
              {formatShortHoursMinutes(dayTotalTimeSeconds)}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <div className="inline-flex items-center gap-0.5 rounded-[4px] border border-[#DFE1E6] bg-[#F7F8F9] p-0.5 dark:border-[#38414A] dark:bg-[#161A1D]">
              <button
                type="button"
                onClick={() => setDashboardDateKey(shiftDateKey(targetChecklistDate, -1))}
                title="Previous day"
                aria-label="Previous day"
                className="rounded-[3px] p-1 text-[#44546F] transition-colors hover:bg-white hover:text-[#172B4D] dark:text-[#9FADBC] dark:hover:bg-[#22272B]"
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => setDashboardDateKey(yesterdayKey)}
                className={`rounded-[3px] px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  targetChecklistDate === yesterdayKey
                    ? 'bg-white text-[#172B4D] shadow-2xs dark:bg-[#2C333A] dark:text-[#DEE4EA]'
                    : 'text-[#44546F] hover:text-[#172B4D] dark:text-[#9FADBC]'
                }`}
              >
                Yesterday
              </button>

              {lastRecordedPastDate && lastRecordedPastDate !== yesterdayKey && (
                <button
                  type="button"
                  onClick={() => setDashboardDateKey(lastRecordedPastDate)}
                  title={`Jump to your last recorded day (${lastRecordedPastDate})`}
                  className={`rounded-[3px] px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    targetChecklistDate === lastRecordedPastDate
                      ? 'bg-white text-[#172B4D] shadow-2xs dark:bg-[#2C333A] dark:text-[#DEE4EA]'
                      : 'text-[#974F0C] hover:text-[#172B4D] dark:text-amber-300'
                  }`}
                >
                  Last Active
                </button>
              )}

              <button
                type="button"
                onClick={() => setDashboardDateKey(todayKey)}
                className={`rounded-[3px] px-2 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                  targetChecklistDate === todayKey
                    ? 'bg-[#0E4E7B] text-white dark:bg-[#66B2E2] dark:text-[#1D2125]'
                    : 'text-[#44546F] hover:text-[#172B4D] dark:text-[#9FADBC]'
                }`}
              >
                Today
              </button>

              <button
                type="button"
                onClick={() => setDashboardDateKey(tomorrowKey)}
                className={`rounded-[3px] px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  targetChecklistDate === tomorrowKey
                    ? 'bg-white text-[#172B4D] shadow-2xs dark:bg-[#2C333A] dark:text-[#DEE4EA]'
                    : 'text-[#44546F] hover:text-[#172B4D] dark:text-[#9FADBC]'
                }`}
              >
                Tomorrow
              </button>

              <button
                type="button"
                onClick={() => setDashboardDateKey(shiftDateKey(targetChecklistDate, 1))}
                title="Next day"
                aria-label="Next day"
                className="rounded-[3px] p-1 text-[#44546F] transition-colors hover:bg-white hover:text-[#172B4D] dark:text-[#9FADBC] dark:hover:bg-[#22272B]"
              >
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            <label className="inline-flex items-center gap-1.5 rounded-[4px] border border-[#DFE1E6] bg-white px-2 py-1 text-xs text-[#44546F] dark:border-[#38414A] dark:bg-[#22272B] dark:text-[#B6C2CF]">
              <Calendar className="h-3.5 w-3.5 text-[#0E4E7B] dark:text-[#66B2E2]" aria-hidden="true" />
              <input
                type="date"
                value={targetChecklistDate}
                onChange={(e) => {
                  if (e.target.value) setDashboardDateKey(e.target.value);
                }}
                aria-label="Select task date"
                className="bg-transparent font-mono text-xs text-[#172B4D] focus:outline-none dark:text-[#DEE4EA]"
              />
            </label>

            {isChecklistPastDay && state.recurringTasks.length > 0 && (
              <button
                type="button"
                onClick={() => handleLoadRoutinesIntoPastDay(targetChecklistDate)}
                className="inline-flex items-center gap-1 rounded-[4px] border border-[#DFE1E6] bg-white px-2.5 py-1 text-xs font-medium text-[#44546F] hover:bg-[#F1F2F4] dark:border-[#38414A] dark:bg-[#22272B] dark:text-[#B6C2CF]"
              >
                <Repeat className="h-3 w-3" aria-hidden="true" />
                <span>Load Routines</span>
              </button>
            )}

            {(isChecklistPastDay || isChecklistFutureDay) && (
              <button
                type="button"
                onClick={() => setDashboardDateKey(todayKey)}
                className="rounded-[4px] bg-[#0E4E7B] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#135D90] dark:bg-[#66B2E2] dark:text-[#1D2125]"
              >
                Back to Today
              </button>
            )}
          </div>
        </div>

        {/* Post-Midnight Continuation Notice (12:00 AM - 05:59 AM) */}
        <AnimatePresence>
          {!isChecklistPastDay &&
            isAfterMidnight &&
            !midnightNoticeDismissed &&
            yesterdayTasks.length > 0 && (
              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sky-200 bg-sky-50/80 px-4 py-3 text-xs text-slate-900 dark:border-sky-900/60 dark:bg-sky-950/35 dark:text-sky-100"
              >
                <div className="flex items-start gap-2.5">
                  <Moon className="mt-0.5 h-4 w-4 shrink-0 text-[#0E4E7B] dark:text-sky-400" aria-hidden="true" />
                  <div>
                    <p className="font-semibold">
                      Past midnight · Continue yesterday&apos;s session
                    </p>
                    <p className="mt-0.5 text-slate-600 dark:text-sky-300">
                      {allYesterdayTicked || allTodayTicked
                        ? 'All tasks are ticked for that day — you can still switch to Yesterday and continue timing any task.'
                        : 'Working past 12:00 AM? Open Yesterday to continue running your timer on yesterday’s tasks.'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setDashboardDateKey(yesterdayKey)}
                    className="rounded-lg bg-[#0E4E7B] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#135D90]"
                  >
                    Continue Yesterday
                  </button>
                  <button
                    type="button"
                    onClick={() => setMidnightNoticeDismissed(true)}
                    aria-label="Dismiss post-midnight suggestion"
                    className="rounded-lg p-1 text-slate-500 hover:bg-sky-100 hover:text-slate-900 dark:text-sky-400 dark:hover:bg-sky-900/50 dark:hover:text-sky-100"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </motion.div>
            )}
        </AnimatePresence>

        {/* Carried-Over Past Day Tasks Banner (Live Today Only) */}
        <AnimatePresence>
          {!isChecklistPastDay && overduePastTasks.length > 0 && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-xs text-amber-950 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-100"
            >
              <div className="flex items-start gap-2.5">
                <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                <div>
                  <p className="font-semibold">
                    {overduePastTasks.length}{' '}
                    {overduePastTasks.length === 1 ? 'task' : 'tasks'} carried over from previous days
                  </p>
                  <p className="mt-0.5 text-amber-800 dark:text-amber-300">
                    Remove old day tasks quickly or move them into today&apos;s list.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleMoveOverdueToToday}
                  className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-medium text-amber-900 transition-colors hover:bg-amber-100 dark:border-amber-800 dark:bg-slate-900 dark:text-amber-200"
                >
                  Move to Today
                </button>
                <button
                  type="button"
                  onClick={handleClearOverdueOneOffs}
                  className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-red-700"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Remove Past Tasks</span>
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Future Schedule Preview Banner */}
        {isChecklistFutureDay && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-xs text-amber-950 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-100">
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
              <span>
                Scheduled preview for <strong>{targetChecklistDate}</strong> — timers and completion unlock on that day.
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setOverrideInitialDate(targetChecklistDate);
                setActiveTab('schedule');
              }}
              className="rounded-lg border border-amber-300 bg-white px-3 py-1 text-xs font-semibold text-amber-900 hover:bg-amber-50 dark:border-amber-800 dark:bg-slate-900 dark:text-amber-200"
            >
              Edit Day Overrides
            </button>
          </div>
        )}

        {/* Active Full-Day Override Banner */}
        {activeFullOverride && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#0E4E7B]/35 bg-sky-50/90 px-4 py-3 text-xs dark:border-sky-700/60 dark:bg-sky-950/35">
            <div className="flex items-start gap-2.5 min-w-0">
              {activeFullOverride.mode === 'text' ? (
                <FileText className="mt-0.5 h-4 w-4 shrink-0 text-[#0E4E7B] dark:text-sky-400" aria-hidden="true" />
              ) : (
                <Layers className="mt-0.5 h-4 w-4 shrink-0 text-[#0E4E7B] dark:text-sky-400" aria-hidden="true" />
              )}
              <div className="min-w-0">
                <p className="font-semibold text-slate-900 dark:text-slate-100">
                  Day Override Active{' '}
                  <span className="font-normal text-[#0E4E7B] dark:text-sky-300">
                    ({activeFullOverride.includeDailyTasks ? 'with daily tasks' : 'override only'})
                  </span>
                </p>
                <p
                  className={`mt-0.5 text-slate-700 dark:text-slate-300 ${
                    state.settings.privacyBlur ? 'blur-[4px] select-none' : ''
                  }`}
                >
                  {activeFullOverride.content}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleToggleFullDayIncludeDaily(targetChecklistDate)}
                className="rounded-lg bg-[#0E4E7B] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#135D90]"
              >
                {activeFullOverride.includeDailyTasks ? 'Show Override Only' : 'Include Daily Tasks'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setOverrideInitialDate(targetChecklistDate);
                  setActiveTab('schedule');
                }}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                Edit
              </button>
              <button
                type="button"
                onClick={() => handleClearFullDayOverride(targetChecklistDate)}
                className="rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 dark:border-red-900/60 dark:bg-slate-900 dark:text-red-400"
              >
                Clear
              </button>
            </div>
          </div>
        )}

        {/* Dynamic High-Priority Client Work Adjustment Banner */}
        <AnimatePresence>
          {primaryClientTask && adjustableLowerTasks.length > 0 && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sky-200 bg-sky-50/80 px-4 py-3 text-xs text-sky-950 dark:border-sky-900/60 dark:bg-sky-950/30 dark:text-sky-100"
            >
              <div className="flex items-start gap-2.5">
                <Briefcase className="mt-0.5 h-4 w-4 shrink-0 text-[#0E4E7B]" aria-hidden="true" />
                <div>
                  <p className="font-semibold">
                    High-priority client work active:{' '}
                    <span className={state.settings.privacyBlur ? 'blur-[5px] select-none' : ''}>
                      &ldquo;{primaryClientTask.title}&rdquo;
                    </span>
                  </p>
                  <p className="mt-0.5 text-sky-800 dark:text-sky-300">
                    {adjustableLowerTasks.length} lower/medium priority{' '}
                    {adjustableLowerTasks.length === 1 ? 'task' : 'tasks'} can be adjusted without affecting your completion rate.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() =>
                  excuseLowerTasksForClientWork(primaryClientTask.id, primaryClientTask.title)
                }
                className="rounded-lg bg-[#0E4E7B] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#135D90] whitespace-nowrap shrink-0"
              >
                Adjust Lower Tasks
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Single-Row Jira Search, Filter & View Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 min-w-0 flex-1">
            <div className="relative w-full max-w-[240px]">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#626F86] dark:text-[#8C9BAB]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search tasks"
                aria-label="Search tasks"
                className="w-full rounded-[4px] border border-[#DFE1E6] bg-white py-1.5 pl-8 pr-2.5 text-[13px] text-[#172B4D] placeholder:text-[#626F86] focus:border-[#0E4E7B] focus:outline-none dark:border-[#38414A] dark:bg-[#22272B] dark:text-[#DEE4EA] dark:placeholder:text-[#8C9BAB]"
              />
            </div>

            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
              className="rounded-[4px] border border-[#DFE1E6] bg-white px-2.5 py-1.5 text-xs font-medium text-[#44546F] hover:bg-[#F7F8F9] focus:border-[#0E4E7B] focus:outline-none dark:border-[#38414A] dark:bg-[#22272B] dark:text-[#B6C2CF]"
            >
              <option value="all">Status: All</option>
              <option value="active">To Do</option>
              <option value="completed">Done</option>
              <option value="alternative">Alternative</option>
              <option value="skipped">Justified</option>
              <option value="client_deferred">Adjusted</option>
            </select>

            <select
              aria-label="Filter by type"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as TypeFilter)}
              className="rounded-[4px] border border-[#DFE1E6] bg-white px-2.5 py-1.5 text-xs font-medium text-[#44546F] hover:bg-[#F7F8F9] focus:border-[#0E4E7B] focus:outline-none dark:border-[#38414A] dark:bg-[#22272B] dark:text-[#B6C2CF]"
            >
              <option value="all">Type: All</option>
              <option value="recurring">Daily Routine</option>
              <option value="one-off">One-Time</option>
              <option value="client">Client Work</option>
            </select>

            <select
              aria-label="Filter by priority"
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value as PriorityFilter)}
              className="rounded-[4px] border border-[#DFE1E6] bg-white px-2.5 py-1.5 text-xs font-medium text-[#44546F] hover:bg-[#F7F8F9] focus:border-[#0E4E7B] focus:outline-none dark:border-[#38414A] dark:bg-[#22272B] dark:text-[#B6C2CF]"
            >
              <option value="all">Priority: All</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>

            <select
              aria-label="Sort tasks"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="rounded-[4px] border border-[#DFE1E6] bg-white px-2.5 py-1.5 text-xs font-medium text-[#44546F] hover:bg-[#F7F8F9] focus:border-[#0E4E7B] focus:outline-none dark:border-[#38414A] dark:bg-[#22272B] dark:text-[#B6C2CF]"
            >
              <option value="priority">Sort: Priority</option>
              <option value="status">Sort: Status</option>
              <option value="created">Sort: Newest</option>
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setStatusFilter('all');
                  setTypeFilter('all');
                  setPriorityFilter('all');
                  setSearchQuery('');
                }}
                className="text-xs font-medium text-[#0E4E7B] hover:underline dark:text-[#66B2E2]"
              >
                Clear filters
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div
              role="group"
              aria-label="Task view mode"
              className="inline-flex items-center rounded-[4px] border border-[#DFE1E6] bg-[#F7F8F9] p-0.5 dark:border-[#38414A] dark:bg-[#161A1D]"
            >
              <button
                type="button"
                onClick={() => setTaskViewMode('list')}
                title="Backlog list view"
                aria-label="List view"
                className={`inline-flex items-center gap-1 rounded-[3px] px-2 py-1 text-xs font-medium transition-colors ${
                  taskViewMode === 'list'
                    ? 'bg-white text-[#0E4E7B] shadow-2xs dark:bg-[#2C333A] dark:text-[#66B2E2]'
                    : 'text-[#44546F] hover:text-[#172B4D] dark:text-[#9FADBC]'
                }`}
              >
                <LayoutList className="h-3.5 w-3.5" aria-hidden="true" />
                <span>List</span>
              </button>
              <button
                type="button"
                onClick={() => setTaskViewMode('board')}
                title="Board view"
                aria-label="Board view"
                className={`inline-flex items-center gap-1 rounded-[3px] px-2 py-1 text-xs font-medium transition-colors ${
                  taskViewMode === 'board'
                    ? 'bg-white text-[#0E4E7B] shadow-2xs dark:bg-[#2C333A] dark:text-[#66B2E2]'
                    : 'text-[#44546F] hover:text-[#172B4D] dark:text-[#9FADBC]'
                }`}
              >
                <Columns3 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Board</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setInlineCreateOpen((v) => !v)}
              className="inline-flex items-center gap-1 rounded-[4px] bg-[#0E4E7B] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#135D90] dark:bg-[#66B2E2] dark:text-[#1D2125] dark:hover:bg-[#85B8FF] whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Create</span>
            </button>
          </div>
        </div>

        {/* Collapsible Inline Quick-Add Strip */}
        {inlineCreateOpen && (
          <form
            onSubmit={(e) => {
              handleQuickAddSubmit(e);
            }}
            className="flex flex-col gap-2 rounded-[6px] border border-[#0E4E7B]/40 bg-[#F2F7FB]/60 p-2.5 xl:flex-row xl:items-center dark:border-[#66B2E2]/40 dark:bg-[#193A56]/30"
          >
            <input
              type="text"
              autoFocus
              value={quickTitle}
              onChange={(e) => setQuickTitle(e.target.value)}
              placeholder={
                isChecklistPastDay
                  ? `Add an activity to ${formatReadableDate(targetChecklistDate, todayKey)}...`
                  : isChecklistFutureDay
                  ? `Schedule a task for ${targetChecklistDate}...`
                  : 'What needs to be done?'
              }
              aria-label="Quick add task title"
              className="min-w-0 flex-1 rounded-[3px] border border-[#DFE1E6] bg-white px-3 py-1.5 text-[13px] text-[#172B4D] placeholder:text-[#626F86] focus:border-[#0E4E7B] focus:outline-none dark:border-[#38414A] dark:bg-[#22272B] dark:text-[#DEE4EA]"
            />

            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              <select
                aria-label="Task type"
                value={quickType}
                onChange={(e) => setQuickType(e.target.value as TaskType)}
                className="rounded-[3px] border border-[#DFE1E6] bg-white px-2 py-1.5 text-xs font-medium text-[#44546F] dark:border-[#38414A] dark:bg-[#22272B] dark:text-[#B6C2CF]"
              >
                <option value="one-off">One-Time</option>
                <option value="recurring">Daily Routine</option>
              </select>

              <select
                aria-label="Category"
                value={quickCategory}
                onChange={(e) => setQuickCategory(e.target.value as TaskCategory)}
                className="rounded-[3px] border border-[#DFE1E6] bg-white px-2 py-1.5 text-xs font-medium text-[#44546F] dark:border-[#38414A] dark:bg-[#22272B] dark:text-[#B6C2CF]"
              >
                <option value="general">General</option>
                <option value="client">Client Work</option>
              </select>

              <select
                aria-label="Priority"
                value={quickPriority}
                onChange={(e) => setQuickPriority(e.target.value as Priority)}
                className="rounded-[3px] border border-[#DFE1E6] bg-white px-2 py-1.5 text-xs font-medium text-[#44546F] dark:border-[#38414A] dark:bg-[#22272B] dark:text-[#B6C2CF]"
              >
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>

              <button
                type="submit"
                className="rounded-[3px] bg-[#0E4E7B] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#135D90]"
              >
                Add
              </button>
              <button
                type="button"
                onClick={() => setInlineCreateOpen(false)}
                className="rounded-[3px] px-2 py-1.5 text-xs text-[#44546F] hover:bg-[#DFE1E6]/60 dark:text-[#9FADBC]"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

      {/* Checklist Rows */}
      {filteredTasks.length === 0 &&
      activeFullOverride?.mode === 'text' &&
      !activeFullOverride.includeDailyTasks ? (
        <div className="rounded-xl border border-[#0E4E7B]/25 bg-white px-6 py-8 dark:border-sky-800/50 dark:bg-slate-900/60">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[#0E4E7B] dark:text-sky-400">
            Day Override Note
          </p>
          <p
            className={`mt-2 font-display text-base font-bold text-slate-900 dark:text-slate-100 whitespace-pre-line ${
              state.settings.privacyBlur ? 'blur-[5px] select-none' : ''
            }`}
          >
            {activeFullOverride.content}
          </p>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            Regular daily tasks are hidden for {targetChecklistDate}. Click &ldquo;Include Daily Tasks&rdquo; above if you want to add them back.
          </p>
        </div>
      ) : filteredTasks.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white/70 px-6 py-8 dark:border-slate-800 dark:bg-slate-900/50">
          <p className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
            {checklistSourceTasks.length === 0
              ? hiddenRecurringForDayCount > 0
                ? `All daily tasks are hidden for ${targetChecklistDate}`
                : isChecklistPastDay
                ? `No activities recorded for ${targetChecklistDate}`
                : isChecklistFutureDay
                ? `No tasks scheduled for ${targetChecklistDate}`
                : 'No tasks added yet'
              : 'No tasks match your active filters'}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {checklistSourceTasks.length === 0
              ? hiddenRecurringForDayCount > 0
                ? 'Your recurring routines are paused via Day Overrides for this date.'
                : isChecklistPastDay
                ? 'Add an activity above or load your daily routine templates to backfill this day.'
                : isChecklistFutureDay
                ? 'Schedule a task above or configure Day Overrides for this date.'
                : 'Add your own recurring routines, one-time tasks, or client work above.'
              : 'Clear search or switch filters to see your tasks.'}
          </p>
          {hasActiveFilters ? (
            <button
              type="button"
              onClick={() => {
                setStatusFilter('all');
                setTypeFilter('all');
                setPriorityFilter('all');
                setSearchQuery('');
              }}
              className="mt-4 rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              Clear Filters
            </button>
          ) : hiddenRecurringForDayCount > 0 ? (
            <button
              type="button"
              onClick={() => {
                setOverrideInitialDate(targetChecklistDate);
                setActiveTab('schedule');
              }}
              className="mt-4 rounded-lg bg-[#0E4E7B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#135D90]"
            >
              Manage Day Overrides
            </button>
          ) : isChecklistPastDay ? (
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
              {lastRecordedPastDate && lastRecordedPastDate !== targetChecklistDate && (
                <button
                  type="button"
                  onClick={() => setDashboardDateKey(lastRecordedPastDate)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-sky-300 bg-sky-50 px-3.5 py-2 text-xs font-semibold text-sky-800 hover:bg-sky-100 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-200"
                >
                  <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Open Last Active Day ({formatReadableDate(lastRecordedPastDate, todayKey)})</span>
                </button>
              )}
              {state.recurringTasks.length > 0 && (
                <button
                  type="button"
                  onClick={() => handleLoadRoutinesIntoPastDay(targetChecklistDate)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0E4E7B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#135D90]"
                >
                  <Repeat className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Load Daily Routines for This Day</span>
                </button>
              )}
            </div>
          ) : isChecklistFutureDay ? (
            <button
              type="button"
              onClick={() => {
                setOverrideInitialDate(targetChecklistDate);
                setActiveTab('schedule');
              }}
              className="mt-4 rounded-lg bg-[#0E4E7B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#135D90]"
            >
              Open Day Overrides
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setIsNewTaskModalOpen(true)}
              className="mt-4 rounded-lg bg-[#0E4E7B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#135D90]"
            >
              Create First Task
            </button>
          )}
        </div>
      ) : isChecklistFutureDay ? (
        <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900/60">
          {filteredTasks.map((task) => (
            <div key={task.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
              <div className="min-w-0">
                <p
                  className={`text-sm font-medium text-slate-900 dark:text-slate-100 ${
                    state.settings.privacyBlur ? 'blur-[5px] select-none' : ''
                  }`}
                >
                  {task.title}
                </p>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {task.type === 'recurring' ? 'Daily routine' : 'Scheduled task'} ·{' '}
                  {task.category === 'client' ? 'Client Work · ' : ''}
                  {task.priority.charAt(0).toUpperCase() + task.priority.slice(1)} priority
                  {task.hasTodayOverride ? ' · Custom override' : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setOverrideInitialDate(targetChecklistDate);
                  setActiveTab('schedule');
                }}
                className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Adjust
              </button>
            </div>
          ))}
        </div>
      ) : taskViewMode === 'board' ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {(
            [
              {
                id: 'pending',
                title: 'Pending',
                accent: 'bg-[#135D90]',
                items: filteredTasks.filter((t) => t.status === 'active'),
              },
              {
                id: 'adjusted',
                title: 'Adjusted / Alt',
                accent: 'bg-amber-500',
                items: filteredTasks.filter(
                  (t) =>
                    t.status === 'alternative' ||
                    t.status === 'skipped' ||
                    t.status === 'client_deferred'
                ),
              },
              {
                id: 'done',
                title: 'Done',
                accent: 'bg-emerald-600',
                items: filteredTasks.filter((t) => t.status === 'completed'),
              },
            ] as const
          ).map((col) => (
            <section
              key={col.id}
              className="flex flex-col rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/50"
            >
              <header className="mb-3 flex items-center justify-between px-1">
                <div className="flex items-center gap-2">
                  <span className={`h-2 w-2 rounded-full ${col.accent}`} aria-hidden="true" />
                  <h3 className="font-display text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-200">
                    {col.title}
                  </h3>
                </div>
                <span className="font-mono text-xs font-semibold tabular-nums text-slate-500 dark:text-slate-400">
                  {col.items.length}
                </span>
              </header>

              {col.items.length === 0 ? (
                <p className="px-1 py-6 text-xs text-slate-400 dark:text-slate-500">
                  No tasks here.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {col.items.map((task) => {
                    const isRunning =
                      state.activeTaskTimer?.taskId === task.id &&
                      activeTimerDateKey === targetChecklistDate;
                    const note = task.justification || task.alternativeText;
                    return (
                      <article
                        key={task.id}
                        className={`rounded-lg border bg-white p-3.5 shadow-2xs transition-colors dark:bg-slate-950 ${
                          isRunning
                            ? 'border-[#0E4E7B] ring-1 ring-[#0E4E7B]/20'
                            : 'border-slate-200/90 dark:border-slate-800'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <h4
                            className={`text-sm font-semibold leading-snug text-slate-900 dark:text-slate-100 ${
                              task.status === 'completed' ? 'line-through opacity-65' : ''
                            } ${state.settings.privacyBlur ? 'blur-[4px] select-none' : ''}`}
                          >
                            {task.title}
                          </h4>
                          <span
                            className={`shrink-0 text-[10px] font-semibold uppercase tracking-wide ${
                              task.priority === 'high'
                                ? 'text-rose-600 dark:text-rose-400'
                                : task.priority === 'medium'
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            {task.priority}
                          </span>
                        </div>

                        <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                          {task.type === 'recurring' ? 'Daily Routine' : 'One-Time'} ·{' '}
                          {task.category === 'client' ? 'Client Work' : 'General'}
                        </p>

                        {note && (
                          <p
                            className={`mt-2 line-clamp-2 rounded-md bg-slate-50 px-2 py-1 text-[11px] text-slate-600 dark:bg-slate-900 dark:text-slate-300 ${
                              state.settings.privacyBlur ? 'blur-[4px] select-none' : ''
                            }`}
                          >
                            {note}
                          </p>
                        )}

                        <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5 dark:border-slate-800">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleToggleTaskTimer(task)}
                              className={`inline-flex items-center gap-1 rounded-md px-2 py-1 font-mono text-[11px] font-semibold tabular-nums transition-colors ${
                                isRunning
                                  ? 'bg-[#0E4E7B] text-white'
                                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200'
                              }`}
                            >
                              {isRunning ? (
                                <Pause className="h-3 w-3" aria-hidden="true" />
                              ) : (
                                <Play className="h-3 w-3" aria-hidden="true" />
                              )}
                              <span>
                                {(task.timeSpentSeconds ?? 0) > 0 || isRunning
                                  ? formatFocusDuration(task.timeSpentSeconds ?? 0)
                                  : 'Start'}
                              </span>
                            </button>
                          </div>

                          {task.status === 'active' ? (
                            <button
                              type="button"
                              onClick={() => handleToggleComplete(task)}
                              className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-700 transition-colors hover:bg-emerald-100 dark:bg-emerald-950/50 dark:text-emerald-300"
                            >
                              <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                              <span>Done</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleRestoreActive(task)}
                              className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-1 text-[11px] font-medium text-slate-600 transition-colors hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
                            >
                              <RotateCcw className="h-3 w-3" aria-hidden="true" />
                              <span>Reopen</span>
                            </button>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          ))}
        </div>
      ) : statusFilter === 'all' ? (
        <div className="space-y-4">
          {(
            [
              {
                id: 'active',
                label: isChecklistFutureDay ? 'Scheduled Work' : 'Active Sprint',
                subtitle: `${formatReadableDate(targetChecklistDate, todayKey)} · ${targetChecklistDate}`,
                items: filteredTasks.filter((t) => t.status === 'active'),
                showCreateFooter: true,
              },
              {
                id: 'adjusted',
                label: 'Adjusted & Alternative',
                subtitle: 'Alternatives, justified skips & client adjustments',
                items: filteredTasks.filter(
                  (t) =>
                    t.status === 'alternative' ||
                    t.status === 'skipped' ||
                    t.status === 'client_deferred'
                ),
                showCreateFooter: false,
              },
              {
                id: 'completed',
                label: 'Completed',
                subtitle: 'Finished tasks for this day',
                items: filteredTasks.filter((t) => t.status === 'completed'),
                showCreateFooter: false,
              },
            ] as const
          )
            .filter((group) => group.items.length > 0 || group.id === 'active')
            .map((group) => {
              const isCollapsed = Boolean(collapsedGroups[group.id]);
              const grpTodo = group.items.filter((t) => t.status === 'active').length;
              const grpAdj = group.items.filter(
                (t) =>
                  t.status === 'alternative' ||
                  t.status === 'skipped' ||
                  t.status === 'client_deferred'
              ).length;
              const grpDone = group.items.filter((t) => t.status === 'completed').length;

              return (
                <section
                  key={group.id}
                  className="rounded-[6px] border border-[#DFE1E6] bg-[#F7F8F9] p-2 dark:border-[#2C333A] dark:bg-[#161A1D]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 px-1.5 py-1.5">
                    <button
                      type="button"
                      onClick={() => toggleGroup(group.id)}
                      className="flex items-center gap-2 text-left focus:outline-none"
                    >
                      <ChevronDown
                        className={`h-4 w-4 text-[#44546F] transition-transform duration-150 dark:text-[#9FADBC] ${
                          isCollapsed ? '-rotate-90' : ''
                        }`}
                        aria-hidden="true"
                      />
                      <span className="font-display text-[13.5px] font-semibold text-[#172B4D] dark:text-[#DEE4EA]">
                        {group.label}
                      </span>
                      <span className="text-xs text-[#626F86] dark:text-[#8C9BAB]">
                        ({group.items.length} {group.items.length === 1 ? 'task' : 'tasks'})
                      </span>
                    </button>

                    {/* Jira-style compact squared counters */}
                    <div className="flex items-center gap-1.5">
                      <span
                        title="To Do count"
                        className="inline-flex min-w-[24px] items-center justify-center rounded-[3px] bg-[#DFE1E6] px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-[#44546F] dark:bg-[#2C333A] dark:text-[#B6C2CF]"
                      >
                        {grpTodo}
                      </span>
                      <span
                        title="Adjusted / Alternative count"
                        className="inline-flex min-w-[24px] items-center justify-center rounded-[3px] bg-[#D6E7F5] px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-[#0E4E7B] dark:bg-[#193A56] dark:text-[#85B8FF]"
                      >
                        {grpAdj}
                      </span>
                      <span
                        title="Completed count"
                        className="inline-flex min-w-[24px] items-center justify-center rounded-[3px] bg-[#DCFFF1] px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-[#1F845A] dark:bg-emerald-950/70 dark:text-emerald-300"
                      >
                        {grpDone}
                      </span>
                    </div>
                  </div>

                  {!isCollapsed && (
                    <div className="mt-1 overflow-hidden rounded-[4px] border border-[#DFE1E6] bg-white dark:border-[#2C333A] dark:bg-[#22272B]">
                      {group.items.length === 0 ? (
                        <p className="px-4 py-4 text-xs text-[#626F86] dark:text-[#8C9BAB]">
                          All active tasks are finished for {targetChecklistDate}.
                        </p>
                      ) : (
                        <div className="divide-y divide-[#DFE1E6]/80 dark:divide-[#2C333A]">
                          <AnimatePresence initial={false}>
                            {group.items.map((task) => (
                              <TaskItem
                                key={task.id}
                                task={task}
                                taskKey={taskKeyMap.get(task.id)}
                                privacyBlur={state.settings.privacyBlur}
                                isPastDay={isChecklistPastDay}
                                isTimerRunning={
                                  state.activeTaskTimer?.taskId === task.id &&
                                  activeTimerDateKey === targetChecklistDate
                                }
                                activeClientTasks={activeHighClientTasks}
                                minJustificationLength={state.settings.minJustificationLength}
                                onToggleComplete={handleToggleComplete}
                                onToggleTaskTimer={handleToggleTaskTimer}
                                onResetTaskTimer={handleResetTaskTimer}
                                onAdjustTaskTimer={handleAdjustTaskTimer}
                                onSetTaskTimerSeconds={handleSetTaskTimerSeconds}
                                onSetTaskTargetMinutes={handleSetTaskTargetMinutes}
                                onSaveAlternative={handleSaveAlternative}
                                onSaveJustification={handleSaveJustification}
                                onAddComment={(t, text) => handleAddTaskComment(t.id, t.type, text)}
                                onEditComment={(t, commentId, text) =>
                                  handleEditTaskComment(t.id, t.type, commentId, text)
                                }
                                onDeleteComment={(t, commentId) =>
                                  handleDeleteTaskComment(t.id, t.type, commentId)
                                }
                                onRestoreActive={handleRestoreActive}
                                onSetPerformanceRating={(t, rating) =>
                                  handleSetTaskPerformance(t, rating, targetChecklistDate)
                                }
                                onUpdateTask={handleUpdateTask}
                                onHideRecurringForToday={handleHideRecurringForToday}
                                onDeleteTask={handleDeleteTask}
                              />
                            ))}
                          </AnimatePresence>
                        </div>
                      )}

                      {group.showCreateFooter && (
                        <button
                          type="button"
                          onClick={() => setInlineCreateOpen(true)}
                          className="flex w-full items-center gap-1.5 border-t border-[#DFE1E6]/80 bg-white px-3.5 py-2 text-left text-xs font-medium text-[#44546F] transition-colors hover:bg-[#F7F8F9] hover:text-[#172B4D] dark:border-[#2C333A] dark:bg-[#22272B] dark:text-[#9FADBC] dark:hover:bg-[#282E33]"
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Create</span>
                        </button>
                      )}
                    </div>
                  )}
                </section>
              );
            })}
        </div>
      ) : (
        <div className="overflow-hidden rounded-[6px] border border-[#DFE1E6] bg-white dark:border-[#2C333A] dark:bg-[#22272B]">
          <div className="divide-y divide-[#DFE1E6]/80 dark:divide-[#2C333A]">
            <AnimatePresence initial={false}>
              {filteredTasks.map((task) => (
                <TaskItem
                  key={task.id}
                  task={task}
                  taskKey={taskKeyMap.get(task.id)}
                  privacyBlur={state.settings.privacyBlur}
                  isPastDay={isChecklistPastDay}
                  isTimerRunning={
                    state.activeTaskTimer?.taskId === task.id &&
                    activeTimerDateKey === targetChecklistDate
                  }
                  activeClientTasks={activeHighClientTasks}
                  minJustificationLength={state.settings.minJustificationLength}
                  onToggleComplete={handleToggleComplete}
                  onToggleTaskTimer={handleToggleTaskTimer}
                  onResetTaskTimer={handleResetTaskTimer}
                  onAdjustTaskTimer={handleAdjustTaskTimer}
                  onSetTaskTimerSeconds={handleSetTaskTimerSeconds}
                  onSetTaskTargetMinutes={handleSetTaskTargetMinutes}
                  onSaveAlternative={handleSaveAlternative}
                  onSaveJustification={handleSaveJustification}
                  onAddComment={(t, text) => handleAddTaskComment(t.id, t.type, text)}
                  onEditComment={(t, commentId, text) =>
                    handleEditTaskComment(t.id, t.type, commentId, text)
                  }
                  onDeleteComment={(t, commentId) =>
                    handleDeleteTaskComment(t.id, t.type, commentId)
                  }
                  onRestoreActive={handleRestoreActive}
                  onSetPerformanceRating={(t, rating) =>
                    handleSetTaskPerformance(t, rating, targetChecklistDate)
                  }
                  onUpdateTask={handleUpdateTask}
                  onHideRecurringForToday={handleHideRecurringForToday}
                  onDeleteTask={handleDeleteTask}
                />
              ))}
            </AnimatePresence>
          </div>
        </div>
      )}
    </div>
    );
  };

  const hasPasscode = Boolean(state.settings.passcodeHash && state.settings.passcodeSalt);

  if (isLocked && state.settings.passcodeHash && state.settings.passcodeSalt) {
    return (
      <PrivacyLockScreen
        passcodeHash={state.settings.passcodeHash}
        passcodeSalt={state.settings.passcodeSalt}
        onUnlock={() => setIsLocked(false)}
        onForgotResetAll={() => {
          setGeneralTimerRunning(false);
          const empty = createEmptyState(state.settings.theme);
          setState(empty);
          setIsLocked(false);
          showToast('All local data cleared.');
        }}
      />
    );
  }

  const showRightSummaryRail = activeTab === 'tasks';

  return (
    <div className="flex min-h-screen bg-[#EEF3F8] text-[#12263A] transition-colors dark:bg-[#121820] dark:text-[#E6EDF5]">
      <Sidebar
        activeTab={activeTab}
        activeTaskCount={unifiedTasks.filter((t) => t.status === 'active').length}
        activeGoalCount={state.weeklyGoals.filter((g) => g.status === 'active').length}
        onSelectTab={setActiveTab}
        onOpenNewTask={() => setIsNewTaskModalOpen(true)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar
          activeTab={activeTab}
          todayKey={todayKey}
          theme={state.settings.theme}
          focusSeconds={topBarFocusSeconds}
          weeklyFocusSeconds={weeklyFocusSeconds}
          weekRangeLabel={weekRangeLabel}
          weeklyDayBreakdown={weeklyDayBreakdown}
          timerRunning={anyTimerRunning}
          activeTaskTitle={activeTimerTask?.title}
          activeTaskDateLabel={activeTimerTaskDateLabel}
          privacyBlur={state.settings.privacyBlur}
          hasPasscode={hasPasscode}
          breakEnabled={state.settings.breakEnabled}
          breakAutoPause={state.settings.breakAutoPause}
          workIntervalMinutes={state.settings.workIntervalMinutes}
          breakDurationMinutes={state.settings.breakDurationMinutes}
          autoResumeAfterBreak={state.settings.autoResumeAfterBreak}
          cycleFocusSeconds={cycleFocusSeconds}
          isBreakActive={Boolean(breakSession && breakSession.mode !== 'reminder')}
          onUpdateBreakSettings={(updates) =>
            setState((prev) => ({
              ...prev,
              settings: { ...prev.settings, ...updates },
            }))
          }
          onStartBreakNow={() => startBreakSession('manual')}
          onTogglePrivacyBlur={() =>
            setState((prev) => ({
              ...prev,
              settings: { ...prev.settings, privacyBlur: !prev.settings.privacyBlur },
            }))
          }
          onLockWorkspace={() => {
            const nowMs = Date.now();
            const lastMs = focusLastTickMsRef.current;
            const pendingDeltaSec =
              (state.activeTaskTimer || generalTimerRunning) && lastMs !== null
                ? Math.max(0, Math.floor((nowMs - lastMs) / 1000))
                : 0;
            focusRuntimeRef.current.hasBreakSession = false;
            focusLastTickMsRef.current = null;
            breakLastTickMsRef.current = null;
            setGeneralTimerRunning(false);
            setBreakSession(null);
            setState((prev) => {
              const next = applyFocusSecondsDelta(prev, pendingDeltaSec, nowMs, {
                stopActiveTimer: true,
              });
              saveAppState(next);
              return next;
            });
            setIsLocked(true);
          }}
          onToggleTimer={() => {
            const nowMs = Date.now();
            const isRunningAny = Boolean(state.activeTaskTimer) || generalTimerRunning;
            if (isRunningAny) {
              const lastMs = focusLastTickMsRef.current;
              const pendingDeltaSec =
                lastMs !== null ? Math.max(0, Math.floor((nowMs - lastMs) / 1000)) : 0;
              focusLastTickMsRef.current = null;
              setGeneralTimerRunning(false);
              if (breakSession?.mode === 'reminder') {
                focusRuntimeRef.current.hasBreakSession = false;
                setBreakSession(null);
              }
              setState((prev) => {
                const next = applyFocusSecondsDelta(prev, pendingDeltaSec, nowMs, {
                  stopActiveTimer: true,
                });
                saveAppState(next);
                return next;
              });
              return;
            }
            focusRuntimeRef.current.hasBreakSession = false;
            setBreakSession(null);
            focusLastTickMsRef.current = nowMs;
            setGeneralTimerRunning(true);
            setState((prev) => {
              const next: AppState = {
                ...prev,
                activeTaskTimer: null,
                activeGeneralTimer: {
                  dateKey: prev.lastActiveDate,
                  startedAtMs: nowMs,
                  lastCheckpointMs: nowMs,
                },
              };
              saveAppState(next);
              return next;
            });
          }}
          onResetTimer={() => {
            focusLastTickMsRef.current = null;
            cycleFocusRef.current = 0;
            setGeneralTimerRunning(false);
            setCycleFocusSeconds(0);
            if (activeTimerTask) {
              handleResetTaskTimer(activeTimerTask, activeTimerDateKey);
              return;
            }
            updateStateWithSnapshot((prev) => {
              const taskSecsSum =
                prev.recurringTasks.reduce((s, t) => s + (t.timeSpentSeconds ?? 0), 0) +
                prev.oneOffTasks
                  .filter((t) => !t.archived && t.scheduledDate <= prev.lastActiveDate)
                  .reduce((s, t) => s + (t.timeSpentSeconds ?? 0), 0);
              return {
                ...prev,
                activeTaskTimer: null,
                activeGeneralTimer: null,
                focusSecondsByDate: { ...prev.focusSecondsByDate, [prev.lastActiveDate]: taskSecsSum },
              };
            });
            showToast('General focus timer reset.');
          }}
          onAdjustFocusTime={handleAdjustFocusTime}
          onSetFocusTime={handleSetFocusTime}
          onToggleTheme={() => toggleTheme()}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
        />

        <AnimatePresence>
          {breakSession && (
            <BreakTimerBanner
              session={breakSession}
              privacyBlur={state.settings.privacyBlur}
              onAdjustBreakSeconds={(delta) =>
                setBreakSession((prev) => {
                  if (!prev) return prev;
                  const nextRem = Math.max(60, Math.min(7200, prev.remainingSeconds + delta));
                  const nextTotal = Math.max(prev.totalSeconds, nextRem);
                  return {
                    ...prev,
                    remainingSeconds: nextRem,
                    totalSeconds: nextTotal,
                    completed: false,
                  };
                })
              }
              onTogglePauseBreak={() =>
                setBreakSession((prev) => (prev ? { ...prev, paused: !prev.paused } : prev))
              }
              onStartBreakFromReminder={() => startBreakSession('manual')}
              onSnoozeReminder={(snoozeMins) => {
                const targetLimitSec = Math.max(60, state.settings.workIntervalMinutes * 60);
                const snoozedCycle = Math.max(0, targetLimitSec - snoozeMins * 60);
                focusRuntimeRef.current.hasBreakSession = false;
                cycleFocusRef.current = snoozedCycle;
                setCycleFocusSeconds(snoozedCycle);
                setBreakSession(null);
                showToast(`Okay — I’ll remind you again in ${snoozeMins}m.`);
              }}
              onResumeWork={() => resumeWorkFromBreak(breakSession)}
              onCreditElapsedAndResume={() => creditElapsedAndResumeFromBreak(breakSession)}
              onDismissBreak={() => {
                focusRuntimeRef.current.hasBreakSession = false;
                breakLastTickMsRef.current = null;
                cycleFocusRef.current = 0;
                setBreakSession(null);
                setCycleFocusSeconds(0);
              }}
            />
          )}
        </AnimatePresence>

        {state.settings.goalCheckInEnabled &&
          currentHour >= state.settings.goalCheckInReminderHour &&
          !goalCheckInPrompt &&
          sameDayGoalPromptDismissedDate !== todayKey &&
          (() => {
            const pendingToday = getUnloggedGoalsForDate(state.weeklyGoals, todayKey);
            if (pendingToday.length === 0) return null;
            return (
              <div className="mx-4 mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#0E4E7B]/25 bg-[#EBF3F9] px-4 py-2.5 text-xs text-[#12263A] sm:mx-6 lg:mx-7 dark:border-[#4BA3D9]/30 dark:bg-[#193A56]/60 dark:text-[#E6EDF5]">
                <div className="flex items-center gap-2 min-w-0">
                  <Target className="h-4 w-4 shrink-0 text-[#0E4E7B] dark:text-[#66B2E2]" aria-hidden="true" />
                  <span className="truncate font-medium">
                    End of day — log today’s progress for {pendingToday.length}{' '}
                    {pendingToday.length === 1 ? 'active goal' : 'active goals'}.
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      setGoalCheckInPrompt({
                        dateKey: todayKey,
                        triggerReason: 'end_of_day',
                        isMandatory: false,
                      })
                    }
                    className="rounded-full bg-[#0E4E7B] px-3 py-1 text-xs font-semibold text-white hover:bg-[#135D90]"
                  >
                    Log Now
                  </button>
                  <button
                    type="button"
                    onClick={() => setSameDayGoalPromptDismissedDate(todayKey)}
                    aria-label="Dismiss end of day goal reminder"
                    className="rounded-md p-1 text-[#4F647A] hover:bg-white/60 dark:text-[#A3B8CC]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })()}

        <div className="flex flex-1 flex-col lg:flex-row">
          <main className="min-w-0 flex-1 w-full px-4 py-5 sm:px-6 lg:px-7">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            >
              {activeTab === 'dashboard' && (
                <DashboardOverview
                  todayKey={todayKey}
                  selectedDateKey={dashboardDateKey}
                  tasks={dashboardTasks}
                  goals={state.weeklyGoals}
                  historyByDate={state.historyByDate}
                  selectedDayFocusSeconds={dashboardFocusSeconds}
                  weeklyFocusSeconds={weeklyFocusSeconds}
                  activeTimerTaskTitle={
                    activeTimerTask && activeTimerDateKey === dashboardDateKey
                      ? activeTimerTask.title
                      : undefined
                  }
                  privacyBlur={state.settings.privacyBlur}
                  onSelectDateKey={(nextDateKey) => setDashboardDateKey(nextDateKey)}
                  onOpenTasksTab={() => setActiveTab('tasks')}
                  onOpenTasksWithStatus={(nextStatus) => {
                    setStatusFilter(nextStatus);
                    setActiveTab('tasks');
                  }}
                  onOpenGoalsTab={() => setActiveTab('weekly')}
                />
              )}

              {activeTab === 'tasks' && renderChecklistWorkspace()}

              {activeTab === 'calendar' && (
                <CalendarView
                  todayKey={todayKey}
                  todayTasks={unifiedTasks}
                  todayFocusSeconds={todayFocusSeconds}
                  recurringTasks={state.recurringTasks}
                  oneOffTasks={state.oneOffTasks}
                  overridesByDate={state.recurringOverridesByDate}
                  fullDayOverridesByDate={state.fullDayOverridesByDate}
                  historyByDate={state.historyByDate}
                  goals={state.weeklyGoals}
                  notesByDate={state.notesByDate}
                  reflectionsByDate={state.dailyReflectionsByDate}
                  privacyBlur={state.settings.privacyBlur}
                  onAddScheduledTask={(payload) =>
                    handleAddTask({ ...payload, type: 'one-off' })
                  }
                  onOpenDateInTasks={(dateKey) => {
                    setDashboardDateKey(dateKey);
                    setActiveTab('tasks');
                  }}
                  onOpenNotesTab={() => setActiveTab('notes')}
                  onOpenGoalsTab={() => setActiveTab('weekly')}
                />
              )}

              {activeTab === 'weekly' && (
                <WeeklyGoalsView
                  currentWeekStart={currentWeekStart}
                  todayKey={todayKey}
                  goals={state.weeklyGoals}
                  privacyBlur={state.settings.privacyBlur}
                  minJustificationLength={state.settings.minJustificationLength}
                  onAddGoal={handleAddWeeklyGoal}
                  onUpdateProgress={handleUpdateWeeklyProgress}
                  onMarkAchieved={handleMarkWeeklyAchieved}
                  onMarkAlternative={handleMarkWeeklyAlternative}
                  onMarkMissedWithJustification={handleMarkWeeklyMissed}
                  onAddGoalComment={handleAddGoalComment}
                  onEditGoalComment={handleEditGoalComment}
                  onDeleteGoalComment={handleDeleteGoalComment}
                  onAddGoalDailyLog={handleAddGoalDailyLog}
                  onDeleteGoalDailyLog={handleDeleteGoalDailyLog}
                  onReopenGoal={handleReopenWeeklyGoal}
                  onEditGoal={handleEditWeeklyGoal}
                  onDeleteGoal={handleDeleteWeeklyGoal}
                  onCarryToCurrentWeek={handleCarryGoalToCurrentWeek}
                />
              )}

              {activeTab === 'schedule' && (
                <DayOverridesView
                  todayKey={todayKey}
                  initialDate={overrideInitialDate}
                  recurringTasks={state.recurringTasks}
                  oneOffTasks={state.oneOffTasks}
                  overridesByDate={state.recurringOverridesByDate}
                  fullDayOverridesByDate={state.fullDayOverridesByDate}
                  privacyBlur={state.settings.privacyBlur}
                  onSaveFullDayOverride={handleSaveFullDayOverride}
                  onClearFullDayOverride={handleClearFullDayOverride}
                  onOpenDateInTasks={(dateKey) => {
                    setDashboardDateKey(dateKey);
                    setActiveTab('tasks');
                  }}
                  onAddScheduledOneOff={(payload) =>
                    handleAddTask({ ...payload, type: 'one-off' })
                  }
                  onSetRecurringDayOverride={handleSetRecurringDayOverride}
                  onDeleteOneOff={(taskId) => {
                    updateStateWithSnapshot((prev) => ({
                      ...prev,
                      oneOffTasks: prev.oneOffTasks.filter((t) => t.id !== taskId),
                    }));
                    showToast('Scheduled task deleted.');
                  }}
                  onAddOneOffComment={(taskId, text) =>
                    handleAddTaskComment(taskId, 'one-off', text)
                  }
                  onEditOneOffComment={(taskId, commentId, text) =>
                    handleEditTaskComment(taskId, 'one-off', commentId, text)
                  }
                  onDeleteOneOffComment={(taskId, commentId) =>
                    handleDeleteTaskComment(taskId, 'one-off', commentId)
                  }
                  onDeleteDay={handleDeleteDay}
                />
              )}

              {activeTab === 'history' && (
                <HistoryAnalyticsView
                  todayKey={todayKey}
                  historyByDate={state.historyByDate}
                  notesByDate={state.notesByDate}
                  streak={streak}
                  privacyBlur={state.settings.privacyBlur}
                  onAddHistoryTaskComment={handleAddHistoryTaskComment}
                  onEditHistoryTaskComment={handleEditHistoryTaskComment}
                  onDeleteHistoryTaskComment={handleDeleteHistoryTaskComment}
                  onDeleteDay={handleDeleteDay}
                  onOpenDateInDashboard={(dateKey) => {
                    setDashboardDateKey(dateKey);
                    setActiveTab('tasks');
                  }}
                />
              )}

              {activeTab === 'notes' && (
                <div className="w-full space-y-6">
                  <DailyNotesPanel
                    todayKey={todayKey}
                    notesByDate={state.notesByDate}
                    stickyNotes={state.stickyNotes ?? []}
                    privacyBlur={state.settings.privacyBlur}
                    onUpdateNote={handleUpdateNote}
                    onClearNote={handleClearNote}
                    onAddStickyNote={handleAddStickyNote}
                    onUpdateStickyNote={handleUpdateStickyNote}
                    onDeleteStickyNote={handleDeleteStickyNote}
                  />

                  <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                    <div className="lg:col-span-8">
                      <DailyReflectionCard
                        dateKey={todayKey}
                        todayKey={todayKey}
                        reflection={state.dailyReflectionsByDate[todayKey]}
                        tasks={unifiedTasks}
                        goals={state.weeklyGoals}
                        privacyBlur={state.settings.privacyBlur}
                        onUpdateReflection={handleUpdateReflection}
                      />
                    </div>

                    <div className="lg:col-span-4">
                      <WaterTrackerCard
                        todayKey={todayKey}
                        waterEntry={state.waterByDate[todayKey]}
                        onUpdateWater={handleUpdateWater}
                      />
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'backup' && (
                <BackupSettingsView
                  state={state}
                  onToggleTheme={(theme) => toggleTheme(theme)}
                  onUpdateSettings={(updates) =>
                    setState((prev) => ({
                      ...prev,
                      settings: { ...prev.settings, ...updates },
                    }))
                  }
                  onResetTodayRecurring={handleResetTodayRecurring}
                  onArchiveCompletedOneOffs={handleArchiveCompletedOneOffs}
                  onImportState={(imported) => {
                    const { state: rolled } = applyDateRollover(imported);
                    setState(rolled);
                    setDashboardDateKey(rolled.lastActiveDate);
                    showToast('Backup data restored.');
                  }}
                  onResetAllData={() => {
                    setGeneralTimerRunning(false);
                    const empty = createEmptyState(state.settings.theme);
                    setState(empty);
                    setDashboardDateKey(empty.lastActiveDate);
                    showToast('All local data cleared.');
                  }}
                />
              )}
            </motion.div>
          </main>

          {showRightSummaryRail && (
            <DaySummaryRail
              todayKey={todayKey}
              selectedDateKey={dashboardDateKey}
              tasks={dashboardTasks}
              totalFocusSeconds={dashboardFocusSeconds}
              activeTimerTaskId={
                activeTimerTask && activeTimerDateKey === dashboardDateKey
                  ? activeTimerTask.id
                  : undefined
              }
              privacyBlur={state.settings.privacyBlur}
              onSetTaskPerformance={(t, rating) =>
                handleSetTaskPerformance(t, rating, dashboardDateKey)
              }
              onOpenTasksTab={() => setActiveTab('tasks')}
            />
          )}
        </div>
      </div>

      <TaskComposerModal
        open={isNewTaskModalOpen}
        defaultDate={targetChecklistDate}
        onClose={() => setIsNewTaskModalOpen(false)}
        onSubmit={handleAddTask}
      />

      <AnimatePresence>
        {goalCheckInPrompt &&
          !(goalCheckInPrompt.isMandatory && activeTab === 'backup') &&
          (() => {
            const promptGoals = getUnloggedGoalsForDate(
              state.weeklyGoals,
              goalCheckInPrompt.dateKey
            );
            if (promptGoals.length === 0) return null;
            return (
              <GoalCheckInModal
                dateKey={goalCheckInPrompt.dateKey}
                todayKey={todayKey}
                goals={promptGoals}
                isMandatory={goalCheckInPrompt.isMandatory}
                triggerReason={goalCheckInPrompt.triggerReason}
                privacyBlur={state.settings.privacyBlur}
                onSubmitLogs={handleSubmitGoalCheckInLogs}
                onOpenSettings={() => setActiveTab('backup')}
                onDismiss={
                  goalCheckInPrompt.isMandatory
                    ? undefined
                    : () => {
                        setSameDayGoalPromptDismissedDate(goalCheckInPrompt.dateKey);
                        setGoalCheckInPrompt(null);
                      }
                }
              />
            );
          })()}
      </AnimatePresence>

      {/* Non-intrusive Toast */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 14 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            role="status"
            aria-live="polite"
            className="fixed bottom-5 right-5 z-40 flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-xs font-medium text-slate-800 shadow-lg dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          >
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>{toastMessage}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
