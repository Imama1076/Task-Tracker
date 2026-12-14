import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Briefcase,
  CheckCircle2,
  Plus,
  Repeat,
  Search,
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
import { getLocalDateKey, getWeekStartKey } from './utils/date';
import {
  applyDateRollover,
  buildDailySnapshot,
  calculateStreak,
  createEmptyState,
  createId,
  formatShortHoursMinutes,
  getEffectiveRecurringTask,
  loadAppState,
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
        deferredByTaskId: t.deferredByTaskId,
      }));

    return [...recurring, ...oneOffs];
  }, [state.recurringTasks, state.oneOffTasks, state.recurringOverridesByDate, todayKey]);

  const activeTimerTask = useMemo(
    () =>
      state.activeTaskTimer
        ? unifiedTasks.find((t) => t.id === state.activeTaskTimer?.taskId)
        : undefined,
    [state.activeTaskTimer, unifiedTasks]
  );

  const activeHighClientTasks = useMemo(
    () =>
      unifiedTasks.filter(
        (t) => t.priority === 'high' && t.category === 'client' && t.status === 'active'
      ),
    [unifiedTasks]
  );

  const adjustableLowerTasks = useMemo(
    () =>
      unifiedTasks.filter(
        (t) =>
          t.status === 'active' &&
          !(t.priority === 'high' && t.category === 'client') &&
          (t.priority === 'low' || t.priority === 'medium')
      ),
    [unifiedTasks]
  );

  const filteredTasks = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return unifiedTasks
      .filter((t) => {
        if (statusFilter !== 'all' && t.status !== statusFilter) return false;
        if (typeFilter === 'client' && t.category !== 'client') return false;
        if (
          (typeFilter === 'recurring' || typeFilter === 'one-off') &&
          t.type !== typeFilter
        )
          return false;
        if (priorityFilter !== 'all' && t.priority !== priorityFilter) return false;
        if (query && !t.title.toLowerCase().includes(query)) return false;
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
  }, [unifiedTasks, statusFilter, typeFilter, priorityFilter, searchQuery, sortBy]);

  const streak = useMemo(
    () => calculateStreak(state.historyByDate, todayKey),
    [state.historyByDate, todayKey]
  );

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
    [updateStateWithSnapshot, showToast]
  );

  // Task CRUD handlers
  const handleAddTask = (payload: {
    title: string;
    type: TaskType;
    priority: Priority;
    category: TaskCategory;
    scheduledDate: string;
    targetMinutes?: number;
    autoAdjustLowerTasks?: boolean;
  }) => {
    const nowIso = new Date().toISOString();
    const newId = createId(payload.type === 'recurring' ? 'rec' : 'todo');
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
    updateStateWithSnapshot((prev) => {
      const nextStatus = task.status === 'completed' ? 'active' : 'completed';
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
          },
        ],
      };
    });
    showToast('Task updated.');
  };

  const handleHideRecurringForToday = (task: UnifiedTaskView) => {
    handleSetRecurringDayOverride(todayKey, task.id, { hiddenForDay: true });
    showToast('Routine paused for today only.');
  };

  const handleDeleteTask = (task: UnifiedTaskView) => {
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

  const renderChecklistWorkspace = () => (
    <div className="space-y-4">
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
            {unifiedTasks.length === 0
              ? 'No tasks added yet'
              : 'No tasks match your active filters'}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {unifiedTasks.length === 0
              ? 'Add your own recurring routines, one-time tasks, or client work above.'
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
                isTimerRunning={state.activeTaskTimer?.taskId === task.id}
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
            <div className="space-y-6">
              <DashboardOverview
                todayKey={todayKey}
                tasks={unifiedTasks}
                historyByDate={state.historyByDate}
                streak={streak}
                todayFocusSeconds={todayFocusSeconds}
                activeTimerTaskTitle={activeTimerTask?.title}
                privacyBlur={state.settings.privacyBlur}
              />

              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
                <div className="lg:col-span-8">{renderChecklistWorkspace()}</div>
                <div className="space-y-5 lg:col-span-4">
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
              </div>
            </div>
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
            />
          )}

          {activeTab === 'history' && (
            <HistoryAnalyticsView
              todayKey={todayKey}
              historyByDate={state.historyByDate}
              notesByDate={state.notesByDate}
              streak={streak}
              privacyBlur={state.settings.privacyBlur}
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
                showToast('Backup data restored.');
              }}
              onResetAllData={() => {
                setGeneralTimerRunning(false);
                const empty = createEmptyState(state.settings.theme);
                setState(empty);
                showToast('All local data cleared.');
              }}
            />
          )}
        </main>
      </div>

      <TaskComposerModal
        open={isNewTaskModalOpen}
        defaultDate={todayKey}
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
