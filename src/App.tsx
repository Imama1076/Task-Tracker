import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Briefcase,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Plus,
  Repeat,
  Search,
  Trash2,
} from 'lucide-react';
import { BackupSettingsView } from './components/BackupSettingsView';
import { ConfirmDialog } from './components/ConfirmDialog';
import { DailyNotesPanel } from './components/DailyNotesPanel';
import { DashboardOverview } from './components/DashboardOverview';
import { DayOverridesView } from './components/DayOverridesView';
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
  Priority,
  PriorityFilter,
  RecurringDayOverride,
  SortOption,
  StatusFilter,
  TaskCategory,
  TaskType,
  TypeFilter,
  UnifiedTaskView,
  WeeklyGoal,
  WorkspaceTab,
} from './types/tracker';
import {
  formatFullDate,
  formatReadableDate,
  getLocalDateKey,
  getWeekStartKey,
  shiftDateKey,
} from './utils/date';
import {
  applyDateRollover,
  buildDailySnapshot,
  calculateStreak,
  createEmptyState,
  createId,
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
  const [isNewTaskModalOpen, setIsNewTaskModalOpen] = useState(false);
  const [confirmResetRecurringOpen, setConfirmResetRecurringOpen] = useState(false);

  // General TopBar timer if no specific task timer is selected
  const [generalTimerRunning, setGeneralTimerRunning] = useState(false);

  // Quick-add inline bar state
  const [quickTitle, setQuickTitle] = useState('');
  const [quickType, setQuickType] = useState<TaskType>('one-off');
  const [quickCategory, setQuickCategory] = useState<TaskCategory>('general');
  const [quickPriority, setQuickPriority] = useState<Priority>('medium');

  // Filters & sorting
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [priorityFilter, setPriorityFilter] = useState<PriorityFilter>('all');
  const [sortBy, setSortBy] = useState<SortOption>('priority');

  const [toastMessage, setToastMessage] = useState<string | null>(() => {
    if (initialLoad.rolledOverDay) {
      return 'New day started — recurring checklist refreshed.';
    }
    if (initialLoad.recoveredTimerSeconds > 0) {
      return `Recovered ${formatShortHoursMinutes(
        initialLoad.recoveredTimerSeconds
      )} from your active task timer before shutdown.`;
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
          next.focusSecondsByDate[todayKey] ?? 0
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

  // Per-task & general focus timer tick (updates every 1s in state, checkpoints every 15s + on 15m milestone + beforeunload)
  useEffect(() => {
    const isTaskRunning = Boolean(state.activeTaskTimer);
    if (!isTaskRunning && !generalTimerRunning) return;

    const id = window.setInterval(() => {
      setState((prev) => {
        const todayKey = prev.lastActiveDate;
        const nowMs = Date.now();
        let nextRecurring = prev.recurringTasks;
        let nextOneOffs = prev.oneOffTasks;
        let nextActiveTimer = prev.activeTaskTimer;

        if (prev.activeTaskTimer) {
          const { taskId, taskType, lastCheckpointMs } = prev.activeTaskTimer;
          if (taskType === 'recurring') {
            nextRecurring = prev.recurringTasks.map((t) =>
              t.id === taskId ? { ...t, timeSpentSeconds: (t.timeSpentSeconds ?? 0) + 1 } : t
            );
          } else {
            nextOneOffs = prev.oneOffTasks.map((t) =>
              t.id === taskId ? { ...t, timeSpentSeconds: (t.timeSpentSeconds ?? 0) + 1 } : t
            );
          }

          // Update checkpoint timestamp every 15 seconds for shutdown-safe persistence
          if (nowMs - lastCheckpointMs >= 15000) {
            nextActiveTimer = { ...prev.activeTaskTimer, lastCheckpointMs: nowMs };
          }
        }

        const taskSecsSum =
          nextRecurring.reduce((s, t) => s + (t.timeSpentSeconds ?? 0), 0) +
          nextOneOffs
            .filter((t) => !t.archived && t.scheduledDate <= todayKey)
            .reduce((s, t) => s + (t.timeSpentSeconds ?? 0), 0);

        const prevExtra = prev.focusSecondsByDate[todayKey] ?? 0;
        const nextFocusSeconds = prev.activeTaskTimer
          ? Math.max(taskSecsSum, prevExtra)
          : prevExtra + 1;

        const nextSnapshot = buildDailySnapshot(
          todayKey,
          nextRecurring,
          nextOneOffs,
          prev.recurringOverridesByDate,
          nextFocusSeconds
        );

        return {
          ...prev,
          recurringTasks: nextRecurring,
          oneOffTasks: nextOneOffs,
          activeTaskTimer: nextActiveTimer,
          focusSecondsByDate: {
            ...prev.focusSecondsByDate,
            [todayKey]: nextFocusSeconds,
          },
          historyByDate: {
            ...prev.historyByDate,
            [todayKey]: nextSnapshot,
          },
        };
      });
    }, 1000);

    return () => window.clearInterval(id);
  }, [state.activeTaskTimer, generalTimerRunning]);

  // Flush exact checkpoint timestamp to localStorage on tab close / pagehide / shutdown
  useEffect(() => {
    const flushCheckpoint = () => {
      setState((prev) => {
        if (!prev.activeTaskTimer) return prev;
        const updated = {
          ...prev,
          activeTaskTimer: {
            ...prev.activeTaskTimer,
            lastCheckpointMs: Date.now(),
          },
        };
        saveAppState(updated);
        return updated;
      });
    };
    window.addEventListener('beforeunload', flushCheckpoint);
    window.addEventListener('pagehide', flushCheckpoint);
    return () => {
      window.removeEventListener('beforeunload', flushCheckpoint);
      window.removeEventListener('pagehide', flushCheckpoint);
    };
  }, []);

  // Check every 30s for midnight local date rollover while open
  useEffect(() => {
    const checkRollover = () => {
      const todayKey = getLocalDateKey();
      const weekKey = getWeekStartKey();
      setState((prev) => {
        if (prev.lastActiveDate === todayKey && prev.lastActiveWeek === weekKey) {
          return prev;
        }
        const { state: rolled, rolledOverDay } = applyDateRollover(prev, todayKey, weekKey);
        if (rolledOverDay) {
          showToast('New day started — recurring tasks reset automatically.');
        }
        return rolled;
      });
    };
    const id = window.setInterval(checkRollover, 30000);
    return () => window.clearInterval(id);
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
        deferredByTaskId: t.deferredByTaskId,
      }));

    return [...recurring, ...oneOffs];
  }, [state.recurringTasks, state.oneOffTasks, state.recurringOverridesByDate, todayKey]);

  const isEditingPastDashboard = dashboardDateKey < todayKey;
  const targetChecklistDate = dashboardDateKey;
  const isChecklistPastDay = targetChecklistDate < todayKey;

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
    }));
  }, [dashboardDateKey, todayKey, state]);

  const dashboardTasks =
    dashboardDateKey < todayKey ? dashboardPastTasks : unifiedTasks;
  const dashboardFocusSeconds =
    dashboardDateKey < todayKey
      ? Math.max(
          dashboardPastTasks.reduce((s, t) => s + (t.timeSpentSeconds ?? 0), 0),
          state.historyByDate[dashboardDateKey]?.focusSeconds ??
            state.focusSecondsByDate[dashboardDateKey] ??
            0
        )
      : todayFocusSeconds;

  const checklistSourceTasks = isChecklistPastDay ? dashboardPastTasks : unifiedTasks;

  const activeTimerTask = useMemo(
    () =>
      state.activeTaskTimer
        ? unifiedTasks.find((t) => t.id === state.activeTaskTimer?.taskId)
        : undefined,
    [state.activeTaskTimer, unifiedTasks]
  );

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

  // Per-Task Timer Controls
  const handleToggleTaskTimer = (task: UnifiedTaskView) => {
    setGeneralTimerRunning(false);
    setState((prev) => {
      if (prev.activeTaskTimer?.taskId === task.id) {
        return { ...prev, activeTaskTimer: null };
      }
      const nowMs = Date.now();
      return {
        ...prev,
        activeTaskTimer: {
          taskId: task.id,
          taskType: task.type,
          startedAtMs: nowMs,
          lastCheckpointMs: nowMs,
        },
      };
    });
  };

  const handleResetTaskTimer = (task: UnifiedTaskView) => {
    if (isChecklistPastDay) {
      mutatePastDayTasks(targetChecklistDate, (tasks, prevFocus) => {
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
      showToast('Task timer reset.');
      return;
    }

    updateStateWithSnapshot((prev) => {
      const stopIfActive =
        prev.activeTaskTimer?.taskId === task.id ? null : prev.activeTaskTimer;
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

  const handleAdjustTaskTimer = (task: UnifiedTaskView, deltaSeconds: number) => {
    if (isChecklistPastDay) {
      mutatePastDayTasks(targetChecklistDate, (tasks, prevFocus) => {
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

  const handleSetTaskTimerSeconds = (task: UnifiedTaskView, totalSeconds: number) => {
    const clampedSeconds = Math.max(0, Math.min(86400, Math.round(totalSeconds)));
    if (isChecklistPastDay) {
      mutatePastDayTasks(targetChecklistDate, (tasks, prevFocus) => {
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
      handleAdjustTaskTimer(activeTimerTask, deltaSeconds);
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
      handleSetTaskTimerSeconds(activeTimerTask, clamped);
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
      scheduledDate: todayKey,
    });
    setQuickTitle('');
  };

  const handleToggleComplete = (task: UnifiedTaskView) => {
    const nowIso = new Date().toISOString();
    const nextStatus = task.status === 'completed' ? 'active' : 'completed';

    if (isChecklistPastDay) {
      mutatePastDayTasks(targetChecklistDate, (tasks) => ({
        tasks: tasks.map((t) =>
          t.id === task.id
            ? {
                ...t,
                status: nextStatus,
                completedAt: nextStatus === 'completed' ? nowIso : undefined,
                alternativeText: undefined,
                justification: undefined,
              }
            : t
        ),
      }));
      return;
    }

    updateStateWithSnapshot((prev) => {
      const stopActiveTimer =
        nextStatus === 'completed' && prev.activeTaskTimer?.taskId === task.id
          ? null
          : prev.activeTaskTimer;

      if (task.type === 'recurring') {
        return {
          ...prev,
          activeTaskTimer: stopActiveTimer,
          recurringTasks: prev.recurringTasks.map((t) =>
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
        ...prev,
        activeTaskTimer: stopActiveTimer,
        oneOffTasks: prev.oneOffTasks.map((t) =>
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
  };

  const handleSaveAlternative = (task: UnifiedTaskView, alternativeText: string) => {
    if (isChecklistPastDay) {
      mutatePastDayTasks(targetChecklistDate, (tasks) => ({
        tasks: tasks.map((t) =>
          t.id === task.id
            ? {
                ...t,
                status: 'alternative' as const,
                completedAt: undefined,
                alternativeText,
                justification: undefined,
              }
            : t
        ),
      }));
      showToast('Alternative activity logged.');
      return;
    }

    updateStateWithSnapshot((prev) => {
      const stopActiveTimer =
        prev.activeTaskTimer?.taskId === task.id ? null : prev.activeTaskTimer;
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
        ? { ...prev, activeTaskTimer: stopActiveTimer, recurringTasks: prev.recurringTasks.map(updater) }
        : { ...prev, activeTaskTimer: stopActiveTimer, oneOffTasks: prev.oneOffTasks.map(updater) };
    });
    showToast('Alternative activity logged.');
  };

  const handleSaveJustification = (task: UnifiedTaskView, justification: string) => {
    if (isChecklistPastDay) {
      mutatePastDayTasks(targetChecklistDate, (tasks) => ({
        tasks: tasks.map((t) =>
          t.id === task.id
            ? {
                ...t,
                status: 'skipped' as const,
                completedAt: undefined,
                alternativeText: undefined,
                justification,
              }
            : t
        ),
      }));
      showToast('Justification recorded.');
      return;
    }

    updateStateWithSnapshot((prev) => {
      const stopActiveTimer =
        prev.activeTaskTimer?.taskId === task.id ? null : prev.activeTaskTimer;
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
        ? { ...prev, activeTaskTimer: stopActiveTimer, recurringTasks: prev.recurringTasks.map(updater) }
        : { ...prev, activeTaskTimer: stopActiveTimer, oneOffTasks: prev.oneOffTasks.map(updater) };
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
        return {
          ...prev,
          recurringOverridesByDate: {
            ...prev.recurringOverridesByDate,
            [dateKey]: dayMap,
          },
        };
      });
    },
    [updateStateWithSnapshot]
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
    if (isChecklistPastDay) {
      mutatePastDayTasks(targetChecklistDate, (tasks, prevFocus) => {
        const target = tasks.find((t) => t.id === task.id);
        const removedSec = target?.timeSpentSeconds ?? 0;
        return {
          tasks: tasks.filter((t) => t.id !== task.id),
          nextFocusSeconds: Math.max(0, prevFocus - removedSec),
        };
      });
      setState((prev) => ({
        ...prev,
        oneOffTasks: prev.oneOffTasks.filter(
          (t) => !(t.id === task.id && t.scheduledDate === targetChecklistDate)
        ),
      }));
      showToast('Activity removed from past day.');
      return;
    }

    updateStateWithSnapshot((prev) => {
      const stopActiveTimer =
        prev.activeTaskTimer?.taskId === task.id ? null : prev.activeTaskTimer;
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
            deferredByTaskId: undefined,
          }))
        : prev.recurringTasks;

      const stopTimer =
        isRemovingToday ||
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
          nextFocus[prev.lastActiveDate] ?? 0
        );
      }

      return {
        ...prev,
        activeTaskTimer: stopTimer,
        recurringTasks: nextRecurring,
        oneOffTasks: nextOneOffs,
        recurringOverridesByDate: nextOverrides,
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

  const handleUpdateWater = (dateKey: string, glasses: number, goal: number) => {
    setState((prev) => ({
      ...prev,
      waterByDate: {
        ...prev.waterByDate,
        [dateKey]: { dateKey, glasses, goal },
      },
    }));
  };

  // Weekly goals handlers
  const handleAddWeeklyGoal = (payload: {
    title: string;
    weekStart: string;
    priority: Priority;
    category: TaskCategory;
    targetCount: number;
  }) => {
    const nowIso = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      weeklyGoals: [
        ...prev.weeklyGoals,
        {
          id: createId('wg'),
          title: payload.title,
          weekStart: payload.weekStart,
          priority: payload.priority,
          category: payload.category,
          targetCount: payload.targetCount,
          currentCount: 0,
          status: 'active',
          createdAt: nowIso,
        },
      ],
    }));
    showToast('Weekly goal added.');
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
    updates: { title: string; priority: Priority; targetCount: number }
  ) => {
    setState((prev) => ({
      ...prev,
      weeklyGoals: prev.weeklyGoals.map((g) =>
        g.id === goalId
          ? {
              ...g,
              title: updates.title,
              priority: updates.priority,
              targetCount: updates.targetCount,
              status: g.currentCount >= updates.targetCount ? 'achieved' : g.status,
            }
          : g
      ),
    }));
    showToast('Weekly goal updated.');
  };

  const handleDeleteWeeklyGoal = (goalId: string) => {
    setState((prev) => ({
      ...prev,
      weeklyGoals: prev.weeklyGoals.filter((g) => g.id !== goalId),
    }));
    showToast('Weekly goal removed.');
  };

  const handleCarryGoalToCurrentWeek = (goal: WeeklyGoal) => {
    setState((prev) => ({
      ...prev,
      weeklyGoals: prev.weeklyGoals.map((g) =>
        g.id === goal.id
          ? {
              ...g,
              weekStart: currentWeekStart,
              status: 'active',
              alternativeText: undefined,
              justification: undefined,
            }
          : g
      ),
    }));
    showToast('Goal moved to current week.');
  };

  const handleQuickExport = () => {
    const exportPayload: AppState = {
      ...state,
      settings: {
        ...state.settings,
        passcodeHash: undefined,
        passcodeSalt: undefined,
      },
    };
    const payload = JSON.stringify(exportPayload, null, 2);
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `tasksession-backup-${todayKey}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast('JSON backup exported.');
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
    const pastDoneCount = checklistSourceTasks.filter(
      (t) => t.status === 'completed' || t.status === 'alternative'
    ).length;
    const pastDeferredCount = checklistSourceTasks.filter(
      (t) => t.status === 'client_deferred'
    ).length;
    const pastDenom = Math.max(0, checklistSourceTasks.length - pastDeferredCount);
    const pastRate =
      pastDenom > 0
        ? Math.round((pastDoneCount / pastDenom) * 100)
        : checklistSourceTasks.length > 0 && pastDeferredCount === checklistSourceTasks.length
        ? 100
        : 0;
    const pastTotalTimeSeconds = isChecklistPastDay
      ? dashboardFocusSeconds
      : todayFocusSeconds;
    const pastDayNote = state.notesByDate[targetChecklistDate]?.content?.trim();

    return (
      <div className="space-y-4">
        {/* Daily Tasks Day Switcher (Previous / Yesterday / Last Active / Today / Date Picker) */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1 dark:border-slate-700 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setDashboardDateKey(shiftDateKey(targetChecklistDate, -1))}
                title="Switch to previous day to add, remove, or edit tasks"
                className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-white hover:text-slate-900 dark:text-slate-200 dark:hover:bg-slate-900 dark:hover:text-white"
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Previous</span>
              </button>

              <button
                type="button"
                onClick={() => setDashboardDateKey(yesterdayKey)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  targetChecklistDate === yesterdayKey
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                Yesterday
              </button>

              {lastRecordedPastDate && lastRecordedPastDate !== yesterdayKey && (
                <button
                  type="button"
                  onClick={() => setDashboardDateKey(lastRecordedPastDate)}
                  title={`Jump to your last recorded day (${lastRecordedPastDate})`}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    targetChecklistDate === lastRecordedPastDate
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                      : 'text-sky-700 hover:bg-white hover:text-sky-900 dark:text-sky-300 dark:hover:bg-slate-900'
                  }`}
                >
                  Last Active ({formatReadableDate(lastRecordedPastDate, todayKey)})
                </button>
              )}

              <button
                type="button"
                onClick={() => setDashboardDateKey(todayKey)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  !isChecklistPastDay
                    ? 'bg-[#0D8EFF] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                Today
              </button>

              <button
                type="button"
                onClick={() => {
                  const next = shiftDateKey(targetChecklistDate, 1);
                  if (next <= todayKey) setDashboardDateKey(next);
                }}
                disabled={!isChecklistPastDay}
                title="Go to next day"
                aria-label="Next day"
                className="rounded-md p-1.5 text-slate-600 transition-colors hover:bg-white hover:text-slate-900 disabled:opacity-35 disabled:hover:bg-transparent dark:text-slate-300 dark:hover:bg-slate-900 dark:hover:text-white"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
              <Calendar className="h-3.5 w-3.5 text-[#0D8EFF]" aria-hidden="true" />
              <input
                type="date"
                max={todayKey}
                value={targetChecklistDate}
                onChange={(e) => {
                  if (e.target.value && e.target.value <= todayKey) {
                    setDashboardDateKey(e.target.value);
                  }
                }}
                aria-label="Select task date"
                className="bg-transparent font-mono text-xs text-slate-800 focus:outline-none dark:text-slate-100"
              />
            </label>
          </div>

          <span className="text-xs text-slate-500 dark:text-slate-400">
            {isChecklistPastDay ? (
              <span className="font-medium text-sky-700 dark:text-sky-400">
                Editing {formatFullDate(targetChecklistDate)}
              </span>
            ) : (
              <span>Live Today · {formatFullDate(todayKey)}</span>
            )}
          </span>
        </div>

        {/* Previous Day Editing Banner & Saved Totals */}
      <AnimatePresence>
        {isChecklistPastDay && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sky-200 bg-sky-50/90 px-4 py-3 text-xs text-sky-950 dark:border-sky-900/60 dark:bg-sky-950/35 dark:text-sky-100"
          >
            <div className="flex items-start gap-2.5">
              <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-[#0D8EFF]" aria-hidden="true" />
              <div>
                <p className="font-semibold">
                  Previous day: {formatFullDate(targetChecklistDate)}
                </p>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sky-800 dark:text-sky-300">
                  <span>
                    Saved totals:{' '}
                    <strong className="font-mono tabular-nums">
                      {pastDoneCount}/{checklistSourceTasks.length}
                    </strong>{' '}
                    done ({pastRate}%)
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    Time:{' '}
                    <strong className="font-mono tabular-nums">
                      {formatShortHoursMinutes(pastTotalTimeSeconds)}
                    </strong>
                  </span>
                  {pastDayNote && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>Note saved</span>
                    </>
                  )}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {state.recurringTasks.length > 0 && (
                <button
                  type="button"
                  onClick={() => handleLoadRoutinesIntoPastDay(targetChecklistDate)}
                  className="inline-flex items-center gap-1 rounded-lg border border-sky-300 bg-white px-3 py-1.5 text-xs font-medium text-sky-900 transition-colors hover:bg-sky-100 dark:border-sky-800 dark:bg-slate-900 dark:text-sky-200"
                >
                  <Repeat className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Load Daily Routines</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setDashboardDateKey(todayKey)}
                className="rounded-lg bg-[#0D8EFF] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#0A7AE0]"
              >
                Back to Today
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
              <Briefcase className="mt-0.5 h-4 w-4 shrink-0 text-[#0D8EFF]" aria-hidden="true" />
              <div>
                <p className="font-semibold">
                  High-priority client work active:{' '}
                  <span className={state.settings.privacyBlur ? 'blur-[5px] select-none' : ''}>
                    &ldquo;{primaryClientTask.title}&rdquo;
                  </span>
                </p>
                <p className="mt-0.5 text-sky-800 dark:text-sky-300">
                  {adjustableLowerTasks.length} lower/medium priority{' '}
                  {adjustableLowerTasks.length === 1 ? 'task' : 'tasks'} can be adjusted today without affecting your completion rate.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() =>
                excuseLowerTasksForClientWork(primaryClientTask.id, primaryClientTask.title)
              }
              className="rounded-lg bg-[#0D8EFF] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#0A7AE0] whitespace-nowrap shrink-0"
            >
              Adjust Lower Tasks Today
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Inline Quick Add Bar */}
      <form
        onSubmit={handleQuickAddSubmit}
        className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center">
          <input
            type="text"
            value={quickTitle}
            onChange={(e) => setQuickTitle(e.target.value)}
            placeholder="Add a task, daily routine, or client work item..."
            aria-label="Quick add task title"
            className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0D8EFF] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setQuickType('one-off')}
                className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  quickType === 'one-off'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
                }`}
              >
                One-Time
              </button>
              <button
                type="button"
                onClick={() => setQuickType('recurring')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  quickType === 'recurring'
                    ? 'bg-white text-[#0D8EFF] shadow-xs dark:bg-slate-900 dark:text-sky-400'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
                }`}
              >
                <Repeat className="h-3 w-3" aria-hidden="true" />
                <span>Daily</span>
              </button>
            </div>

            <select
              aria-label="Category"
              value={quickCategory}
              onChange={(e) => setQuickCategory(e.target.value as TaskCategory)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
            >
              <option value="general">General</option>
              <option value="client">Client Work</option>
            </select>

            <select
              aria-label="Priority"
              value={quickPriority}
              onChange={(e) => setQuickPriority(e.target.value as Priority)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
            >
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>

            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-lg bg-[#0D8EFF] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0A7AE0] active:scale-[0.98] whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Add Task</span>
            </button>
          </div>
        </div>
      </form>

      {/* Filters & Sort Toolbar */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div
            role="group"
            aria-label="Filter by status"
            className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800"
          >
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'active', label: 'Active' },
                { id: 'completed', label: 'Done' },
                { id: 'alternative', label: 'Alternative' },
                { id: 'skipped', label: 'Justified' },
                { id: 'client_deferred', label: 'Client-Adjusted' },
              ] as { id: StatusFilter; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  statusFilter === tab.id
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div
            role="group"
            aria-label="Filter by type"
            className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800"
          >
            {(
              [
                { id: 'all', label: 'All Types' },
                { id: 'recurring', label: 'Daily Routine' },
                { id: 'one-off', label: 'One-Time' },
                { id: 'client', label: 'Client Work' },
              ] as { id: TypeFilter; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setTypeFilter(tab.id)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  typeFilter === tab.id
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-100 pt-2.5 dark:border-slate-800">
          <div className="relative min-w-[180px] flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search tasks..."
              aria-label="Search tasks"
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0D8EFF] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div className="flex items-center gap-2">
            <select
              aria-label="Filter by priority"
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value as PriorityFilter)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
            >
              <option value="all">All Priorities</option>
              <option value="high">High Priority</option>
              <option value="medium">Medium Priority</option>
              <option value="low">Low Priority</option>
            </select>

            <select
              aria-label="Sort tasks"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
            >
              <option value="priority">Sort: Priority</option>
              <option value="status">Sort: Status</option>
              <option value="created">Sort: Newest</option>
            </select>
          </div>
        </div>
      </div>

      {/* Checklist Rows */}
      {filteredTasks.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white/70 px-6 py-12 text-center dark:border-slate-800 dark:bg-slate-900/50">
          <p className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
            {checklistSourceTasks.length === 0
              ? isChecklistPastDay
                ? `No activities recorded for ${targetChecklistDate}`
                : 'No tasks added yet'
              : 'No tasks match your active filters'}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {checklistSourceTasks.length === 0
              ? isChecklistPastDay
                ? 'Add an activity above or load your daily routine templates to backfill this day.'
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
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0D8EFF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0A7AE0]"
                >
                  <Repeat className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Load Daily Routines for This Day</span>
                </button>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setIsNewTaskModalOpen(true)}
              className="mt-4 rounded-lg bg-[#0D8EFF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0A7AE0]"
            >
              Create First Task
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-2.5">
          <AnimatePresence initial={false}>
            {filteredTasks.map((task) => (
              <TaskItem
                key={task.id}
                task={task}
                privacyBlur={state.settings.privacyBlur}
                isPastDay={isChecklistPastDay}
                isTimerRunning={!isChecklistPastDay && state.activeTaskTimer?.taskId === task.id}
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
                onUpdateTask={handleUpdateTask}
                onHideRecurringForToday={handleHideRecurringForToday}
                onDeleteTask={handleDeleteTask}
              />
            ))}
          </AnimatePresence>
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

  return (
    <div className="flex min-h-screen bg-[#F4F7FB] text-slate-900 transition-colors dark:bg-slate-950 dark:text-slate-100">
      <Sidebar
        activeTab={activeTab}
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
          focusSeconds={todayFocusSeconds}
          timerRunning={anyTimerRunning}
          activeTaskTitle={activeTimerTask?.title}
          privacyBlur={state.settings.privacyBlur}
          hasPasscode={hasPasscode}
          onTogglePrivacyBlur={() =>
            setState((prev) => ({
              ...prev,
              settings: { ...prev.settings, privacyBlur: !prev.settings.privacyBlur },
            }))
          }
          onLockWorkspace={() => {
            setGeneralTimerRunning(false);
            setState((prev) => ({ ...prev, activeTaskTimer: null }));
            setIsLocked(true);
          }}
          onToggleTimer={() => {
            if (state.activeTaskTimer) {
              setState((prev) => ({ ...prev, activeTaskTimer: null }));
            } else {
              setGeneralTimerRunning((r) => !r);
            }
          }}
          onResetTimer={() => {
            setGeneralTimerRunning(false);
            setState((prev) => ({
              ...prev,
              activeTaskTimer: null,
              focusSecondsByDate: { ...prev.focusSecondsByDate, [todayKey]: 0 },
            }));
          }}
          onAdjustFocusTime={handleAdjustFocusTime}
          onSetFocusTime={handleSetFocusTime}
          onToggleTheme={() => toggleTheme()}
          onExportJson={handleQuickExport}
          onResetRecurring={() => setConfirmResetRecurringOpen(true)}
          hasRecurring={state.recurringTasks.length > 0}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
        />

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {activeTab === 'dashboard' && (
            <DashboardOverview
              todayKey={todayKey}
              selectedDateKey={dashboardDateKey}
              tasks={dashboardTasks}
              historyByDate={state.historyByDate}
              streak={streak}
              selectedDayFocusSeconds={dashboardFocusSeconds}
              activeTimerTaskTitle={
                isEditingPastDashboard ? undefined : activeTimerTask?.title
              }
              privacyBlur={state.settings.privacyBlur}
              assumeZeroForUntrackedTasks={state.settings.assumeZeroForUntrackedTasks}
              onToggleAssumeZero={(next) =>
                setState((prev) => ({
                  ...prev,
                  settings: {
                    ...prev.settings,
                    assumeZeroForUntrackedTasks: next,
                  },
                }))
              }
              onSelectDateKey={(nextDateKey) => setDashboardDateKey(nextDateKey)}
              onOpenTasksTab={() => setActiveTab('tasks')}
            />
          )}

          {activeTab === 'tasks' && renderChecklistWorkspace()}

          {activeTab === 'weekly' && (
            <WeeklyGoalsView
              currentWeekStart={currentWeekStart}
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
              onReopenGoal={handleReopenWeeklyGoal}
              onEditGoal={handleEditWeeklyGoal}
              onDeleteGoal={handleDeleteWeeklyGoal}
              onCarryToCurrentWeek={handleCarryGoalToCurrentWeek}
            />
          )}

          {activeTab === 'schedule' && (
            <DayOverridesView
              todayKey={todayKey}
              recurringTasks={state.recurringTasks}
              oneOffTasks={state.oneOffTasks}
              overridesByDate={state.recurringOverridesByDate}
              privacyBlur={state.settings.privacyBlur}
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
            <div className="mx-auto max-w-3xl space-y-5">
              <WaterTrackerCard
                todayKey={todayKey}
                waterEntry={state.waterByDate[todayKey]}
                onUpdateWater={handleUpdateWater}
              />
              <DailyNotesPanel
                todayKey={todayKey}
                notesByDate={state.notesByDate}
                privacyBlur={state.settings.privacyBlur}
                onUpdateNote={handleUpdateNote}
                onClearNote={handleClearNote}
              />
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
        </main>
      </div>

      <TaskComposerModal
        open={isNewTaskModalOpen}
        defaultDate={targetChecklistDate}
        onClose={() => setIsNewTaskModalOpen(false)}
        onSubmit={handleAddTask}
      />

      <ConfirmDialog
        open={confirmResetRecurringOpen}
        title="Reset today's recurring checklist?"
        description="All recurring daily habits will be returned to active status for today."
        confirmLabel="Reset Recurring Tasks"
        variant="primary"
        onConfirm={() => {
          handleResetTodayRecurring();
          setConfirmResetRecurringOpen(false);
        }}
        onCancel={() => setConfirmResetRecurringOpen(false)}
      />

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
