import {
  AppState,
  CustomQuote,
  DailyHistoryEntry,
  DailyHistoryTaskSnapshot,
  DailyNoteEntry,
  DailyReflectionEntry,
  DailyWaterEntry,
  FullDayOverride,
  GoalDailyLogEntry,
  OneOffTask,
  QuoteCategory,
  RecurringDayOverride,
  RecurringTask,
  StickyNote,
  StickyNoteColor,
  TaskComment,
  TaskPerformanceRating,
} from '../types/tracker';
import { getLocalDateKey, getWeekStartKey, shiftDateKey } from './date';

export const STORAGE_KEY = 'tasksession_state_v1';
export const MAX_IMPORT_BYTES = 5 * 1024 * 1024; // 5 MB

const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function isSafeDateKey(key: string): boolean {
  return DATE_KEY_RE.test(key) && !FORBIDDEN_KEYS.has(key);
}

function clampText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function sanitizeComments(raw: unknown): TaskComment[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const cleaned: TaskComment[] = raw
    .slice(0, 50)
    .filter((c) => c && typeof c === 'object' && typeof c.text === 'string' && c.text.trim())
    .map((c) => ({
      id:
        typeof c.id === 'string' && !FORBIDDEN_KEYS.has(c.id)
          ? c.id.slice(0, 64)
          : createId('cmt'),
      text: clampText(c.text, 2000),
      createdAt:
        typeof c.createdAt === 'string' ? c.createdAt.slice(0, 40) : new Date().toISOString(),
      updatedAt: typeof c.updatedAt === 'string' ? c.updatedAt.slice(0, 40) : undefined,
    }));
  return cleaned.length > 0 ? cleaned : undefined;
}

export async function hashPasscode(passcode: string, saltHex: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(`${saltHex}:${passcode}`);
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    const bytes = Array.from(new Uint8Array(hashBuffer));
    return bytes.map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  throw new Error('Secure Web Crypto API is unavailable in this browser.');
}

export function generateSaltHex(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function createId(prefix = 'item'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function getEffectiveRecurringTask(
  task: RecurringTask,
  dateKey: string,
  overridesByDate: Record<string, Record<string, RecurringDayOverride>>
): RecurringTask & { hasTodayOverride: boolean; hiddenForDay: boolean } {
  const override = overridesByDate[dateKey]?.[task.id];
  if (!override) {
    return { ...task, hasTodayOverride: false, hiddenForDay: false };
  }
  return {
    ...task,
    title: override.title ?? task.title,
    priority: override.priority ?? task.priority,
    category: override.category ?? task.category,
    hasTodayOverride: true,
    hiddenForDay: Boolean(override.hiddenForDay),
  };
}

export function recomputeDailyHistoryEntry(
  dateKey: string,
  snapshots: DailyHistoryTaskSnapshot[],
  extraFocusSeconds: number = 0
): DailyHistoryEntry {
  const totalCount = snapshots.length;
  const completedCount = snapshots.filter((s) => s.status === 'completed').length;
  const alternativeCount = snapshots.filter((s) => s.status === 'alternative').length;
  const skippedCount = snapshots.filter((s) => s.status === 'skipped').length;
  const deferredCount = snapshots.filter((s) => s.status === 'client_deferred').length;
  const activeCount = snapshots.filter((s) => s.status === 'active').length;

  const taskSecondsSum = snapshots.reduce((sum, s) => sum + (s.timeSpentSeconds || 0), 0);
  const focusSeconds = Math.max(taskSecondsSum, extraFocusSeconds);

  const effectiveDenominator = Math.max(0, totalCount - deferredCount);
  const positiveScore = completedCount + alternativeCount;
  const completionRate =
    effectiveDenominator > 0
      ? Math.round((positiveScore / effectiveDenominator) * 100)
      : totalCount > 0 && deferredCount === totalCount
      ? 100
      : 0;

  return {
    dateKey,
    totalCount,
    completedCount,
    alternativeCount,
    skippedCount,
    deferredCount,
    activeCount,
    completionRate,
    tasks: snapshots,
    focusSeconds,
    recordedAt: new Date().toISOString(),
  };
}

export function buildDailySnapshot(
  dateKey: string,
  recurringTasks: RecurringTask[],
  oneOffTasks: OneOffTask[],
  overridesByDate: Record<string, Record<string, RecurringDayOverride>>,
  extraFocusSeconds: number = 0,
  fullDayOverridesByDate?: Record<string, FullDayOverride>
): DailyHistoryEntry {
  const fullOverride = fullDayOverridesByDate?.[dateKey];

  if (fullOverride && !fullOverride.includeDailyTasks) {
    if (fullOverride.mode === 'text') {
      return recomputeDailyHistoryEntry(dateKey, [], extraFocusSeconds);
    }
    const overrideOneOff = oneOffTasks.find(
      (t) => !t.archived && (fullOverride.taskId ? t.id === fullOverride.taskId : t.scheduledDate === dateKey && t.title === fullOverride.content)
    );
    const soloSnapshot: DailyHistoryTaskSnapshot[] = overrideOneOff
      ? [
          {
            id: overrideOneOff.id,
            title: overrideOneOff.title,
            type: 'one-off' as const,
            category: overrideOneOff.category,
            priority: overrideOneOff.priority,
            status: overrideOneOff.status,
            timeSpentSeconds: overrideOneOff.timeSpentSeconds ?? 0,
            targetMinutes: overrideOneOff.targetMinutes,
            completedAt: overrideOneOff.completedAt,
            alternativeText: overrideOneOff.alternativeText,
            justification: overrideOneOff.justification,
            performanceRating: overrideOneOff.performanceRating,
            comments: overrideOneOff.comments,
          },
        ]
      : [];
    return recomputeDailyHistoryEntry(dateKey, soloSnapshot, extraFocusSeconds);
  }

  const effectiveRecurring = recurringTasks
    .map((t) => getEffectiveRecurringTask(t, dateKey, overridesByDate))
    .filter((t) => !t.hiddenForDay);

  const dueOneOffs = oneOffTasks.filter(
    (t) => !t.archived && t.scheduledDate <= dateKey
  );

  const snapshots: DailyHistoryTaskSnapshot[] = [
    ...effectiveRecurring.map((t) => ({
      id: t.id,
      title: t.title,
      type: 'recurring' as const,
      category: t.category,
      priority: t.priority,
      status: t.status,
      timeSpentSeconds: t.timeSpentSeconds ?? 0,
      targetMinutes: t.targetMinutes,
      completedAt: t.completedAt,
      alternativeText: t.alternativeText,
      justification: t.justification,
      performanceRating: t.performanceRating,
      comments: t.comments,
    })),
    ...dueOneOffs.map((t) => ({
      id: t.id,
      title: t.title,
      type: 'one-off' as const,
      category: t.category,
      priority: t.priority,
      status: t.status,
      timeSpentSeconds: t.timeSpentSeconds ?? 0,
      targetMinutes: t.targetMinutes,
      completedAt: t.completedAt,
      alternativeText: t.alternativeText,
      justification: t.justification,
      performanceRating: t.performanceRating,
      comments: t.comments,
    })),
  ];

  return recomputeDailyHistoryEntry(dateKey, snapshots, extraFocusSeconds);
}

export function getPastDayBaseTasks(
  state: AppState,
  dateKey: string
): DailyHistoryTaskSnapshot[] {
  const fullOverride = state.fullDayOverridesByDate?.[dateKey];
  if (fullOverride && !fullOverride.includeDailyTasks) {
    if (fullOverride.mode === 'text') return [];
    const entryTasks = state.historyByDate[dateKey]?.tasks;
    if (entryTasks) {
      return fullOverride.taskId
        ? entryTasks.filter((t) => t.id === fullOverride.taskId)
        : entryTasks.filter((t) => t.title === fullOverride.content);
    }
    const found = state.oneOffTasks.find(
      (t) => fullOverride.taskId ? t.id === fullOverride.taskId : t.scheduledDate === dateKey && t.title === fullOverride.content
    );
    return found
      ? [
          {
            id: found.id,
            title: found.title,
            type: 'one-off' as const,
            category: found.category,
            priority: found.priority,
            status: found.status,
            timeSpentSeconds: found.timeSpentSeconds ?? 0,
            targetMinutes: found.targetMinutes,
            completedAt: found.completedAt,
            alternativeText: found.alternativeText,
            justification: found.justification,
            performanceRating: found.performanceRating,
            comments: found.comments,
          },
        ]
      : [];
  }

  const existingEntry = state.historyByDate[dateKey];
  if (existingEntry) {
    const dayOverrides = state.recurringOverridesByDate[dateKey];
    if (!dayOverrides) {
      return existingEntry.tasks;
    }
    return existingEntry.tasks
      .filter((t) => !(t.type === 'recurring' && dayOverrides[t.id]?.hiddenForDay))
      .map((t) => {
        if (t.type !== 'recurring') return t;
        const ov = dayOverrides[t.id];
        if (!ov) return t;
        return {
          ...t,
          title: ov.title ?? t.title,
          priority: ov.priority ?? t.priority,
          category: ov.category ?? t.category,
        };
      });
  }

  const recurringForDate: DailyHistoryTaskSnapshot[] = state.recurringTasks
    .filter((t) => {
      const parsed = new Date(t.createdAt);
      if (Number.isNaN(parsed.getTime())) return true;
      return getLocalDateKey(parsed) <= dateKey;
    })
    .map((t) => getEffectiveRecurringTask(t, dateKey, state.recurringOverridesByDate))
    .filter((t) => !t.hiddenForDay)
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

  const oneOffsForDate: DailyHistoryTaskSnapshot[] = state.oneOffTasks
    .filter((t) => t.scheduledDate === dateKey)
    .map((t) => ({
      id: t.id,
      title: t.title,
      type: 'one-off' as const,
      category: t.category,
      priority: t.priority,
      status: t.status,
      timeSpentSeconds: t.timeSpentSeconds ?? 0,
      targetMinutes: t.targetMinutes,
      completedAt: t.completedAt,
      alternativeText: t.alternativeText,
      justification: t.justification,
      performanceRating: t.performanceRating,
      comments: t.comments,
    }));

  return [...recurringForDate, ...oneOffsForDate];
}

export function getPreferredTheme(): 'light' | 'dark' {
  if (typeof window !== 'undefined' && window.matchMedia) {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return 'light';
}

export function createEmptyState(theme: 'light' | 'dark' = getPreferredTheme()): AppState {
  const todayKey = getLocalDateKey();
  const weekKey = getWeekStartKey();
  return {
    version: 2,
    lastActiveDate: todayKey,
    lastActiveWeek: weekKey,
    recurringTasks: [],
    recurringOverridesByDate: {},
    fullDayOverridesByDate: {},
    oneOffTasks: [],
    weeklyGoals: [],
    notesByDate: {},
    stickyNotes: [],
    dailyReflectionsByDate: {},
    waterByDate: {},
    historyByDate: {},
    focusSecondsByDate: {},
    favoriteQuoteIds: [],
    customQuotes: [],
    activeQuoteId: undefined,
    activeTaskTimer: null,
    activeGeneralTimer: null,
    settings: {
      theme,
      autoArchiveCompletedOneOffs: true,
      autoAdjustForClientPriority: false,
      assumeZeroForUntrackedTasks: true,
      minJustificationLength: 8,
      privacyBlur: false,
      breakEnabled: true,
      breakAutoPause: false,
      workIntervalMinutes: 25,
      breakDurationMinutes: 5,
      autoResumeAfterBreak: false,
      goalCheckInEnabled: true,
      goalCheckInReminderHour: 18,
    },
  };
}

export function applyDateRollover(
  state: AppState,
  targetDateKey: string = getLocalDateKey(),
  targetWeekKey: string = getWeekStartKey(),
  options?: { preserveActiveTimer?: boolean }
): { state: AppState; rolledOverDay: boolean; rolledOverWeek: boolean } {
  let nextState = state;
  let rolledOverDay = false;
  let rolledOverWeek = false;

  if (state.lastActiveDate !== targetDateKey) {
    rolledOverDay = true;
    const prevDate = state.lastActiveDate;
    const prevSnapshot = buildDailySnapshot(
      prevDate,
      state.recurringTasks,
      state.oneOffTasks,
      state.recurringOverridesByDate,
      state.focusSecondsByDate[prevDate] ?? 0,
      state.fullDayOverridesByDate
    );

    const resetRecurring: RecurringTask[] = state.recurringTasks.map((task) => ({
      ...task,
      status: 'active',
      timeSpentSeconds: 0,
      completedAt: undefined,
      alternativeText: undefined,
      justification: undefined,
      performanceRating: undefined,
      comments: undefined,
      deferredByTaskId: undefined,
      updatedAt: undefined,
    }));

    const updatedOneOffs: OneOffTask[] = state.oneOffTasks.map((task) => {
      if (
        state.settings.autoArchiveCompletedOneOffs &&
        task.scheduledDate < targetDateKey &&
        task.status !== 'active'
      ) {
        return { ...task, archived: true };
      }
      return task;
    });

    const newTodaySnapshot = buildDailySnapshot(
      targetDateKey,
      resetRecurring,
      updatedOneOffs,
      state.recurringOverridesByDate,
      state.focusSecondsByDate[targetDateKey] ?? 0,
      state.fullDayOverridesByDate
    );

    const preservedTimer =
      options?.preserveActiveTimer && state.activeTaskTimer
        ? {
            ...state.activeTaskTimer,
            dateKey: state.activeTaskTimer.dateKey ?? prevDate,
          }
        : null;

    const preservedGeneralTimer =
      options?.preserveActiveTimer && state.activeGeneralTimer
        ? {
            ...state.activeGeneralTimer,
          }
        : null;

    nextState = {
      ...nextState,
      lastActiveDate: targetDateKey,
      recurringTasks: resetRecurring,
      oneOffTasks: updatedOneOffs,
      activeTaskTimer: preservedTimer,
      activeGeneralTimer: preservedGeneralTimer,
      historyByDate: {
        ...nextState.historyByDate,
        [prevDate]: prevSnapshot,
        [targetDateKey]: newTodaySnapshot,
      },
    };
  }

  if (nextState.lastActiveWeek !== targetWeekKey) {
    rolledOverWeek = true;
    nextState = {
      ...nextState,
      lastActiveWeek: targetWeekKey,
    };
  }

  return { state: nextState, rolledOverDay, rolledOverWeek };
}

export function loadAppState(): {
  state: AppState;
  rolledOverDay: boolean;
  recoveredTimerSeconds: number;
} {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const legacy = localStorage.getItem('daymark_state_v2');
      if (legacy) raw = legacy;
    }
    if (!raw) {
      const empty = createEmptyState();
      saveAppState(empty);
      return { state: empty, rolledOverDay: false, recoveredTimerSeconds: 0 };
    }
    const parsed = JSON.parse(raw) as unknown;
    let validated = normalizeImportedState(parsed);
    let recoveredTimerSeconds = 0;
    const nowMs = Date.now();
    const realTodayKey = getLocalDateKey();

    if (validated.activeTaskTimer) {
      const taskTimer = validated.activeTaskTimer;
      const elapsedSinceCheckpoint = Math.max(
        0,
        Math.floor((nowMs - taskTimer.lastCheckpointMs) / 1000)
      );
      const boundedRecovery = Math.min(elapsedSinceCheckpoint, 86400);
      const { taskId, taskType, dateKey } = taskTimer;
      const targetDate = dateKey && dateKey < validated.lastActiveDate ? dateKey : null;

      if (boundedRecovery >= 1) {
        recoveredTimerSeconds = Math.max(recoveredTimerSeconds, boundedRecovery);
        if (targetDate) {
          const baseTasks = getPastDayBaseTasks(validated, targetDate);
          const nextTasks = baseTasks.map((t) =>
            t.id === taskId
              ? {
                  ...t,
                  timeSpentSeconds: Math.min(86400, (t.timeSpentSeconds ?? 0) + boundedRecovery),
                }
              : t
          );
          const prevFocus =
            validated.historyByDate[targetDate]?.focusSeconds ??
            validated.focusSecondsByDate[targetDate] ??
            0;
          const taskSum = nextTasks.reduce((s, t) => s + (t.timeSpentSeconds ?? 0), 0);
          const updatedEntry = recomputeDailyHistoryEntry(
            targetDate,
            nextTasks,
            Math.min(86400, Math.max(taskSum, prevFocus + boundedRecovery))
          );
          validated = {
            ...validated,
            focusSecondsByDate: {
              ...validated.focusSecondsByDate,
              [targetDate]: updatedEntry.focusSeconds,
            },
            historyByDate: {
              ...validated.historyByDate,
              [targetDate]: updatedEntry,
            },
          };
        } else {
          if (taskType === 'recurring') {
            validated = {
              ...validated,
              recurringTasks: validated.recurringTasks.map((t) =>
                t.id === taskId
                  ? {
                      ...t,
                      timeSpentSeconds: Math.min(86400, (t.timeSpentSeconds ?? 0) + boundedRecovery),
                    }
                  : t
              ),
            };
          } else {
            validated = {
              ...validated,
              oneOffTasks: validated.oneOffTasks.map((t) =>
                t.id === taskId
                  ? {
                      ...t,
                      timeSpentSeconds: Math.min(86400, (t.timeSpentSeconds ?? 0) + boundedRecovery),
                    }
                  : t
              ),
            };
          }
          const todayKey = validated.lastActiveDate;
          const taskSum =
            validated.recurringTasks.reduce((s, t) => s + (t.timeSpentSeconds ?? 0), 0) +
            validated.oneOffTasks
              .filter((t) => !t.archived && t.scheduledDate <= todayKey)
              .reduce((s, t) => s + (t.timeSpentSeconds ?? 0), 0);
          const prevFocus = validated.focusSecondsByDate[todayKey] ?? 0;
          const nextFocus = Math.min(86400, Math.max(taskSum, prevFocus + boundedRecovery));
          const updatedSnapshot = buildDailySnapshot(
            todayKey,
            validated.recurringTasks,
            validated.oneOffTasks,
            validated.recurringOverridesByDate,
            nextFocus,
            validated.fullDayOverridesByDate
          );
          validated = {
            ...validated,
            focusSecondsByDate: {
              ...validated.focusSecondsByDate,
              [todayKey]: nextFocus,
            },
            historyByDate: {
              ...validated.historyByDate,
              [todayKey]: updatedSnapshot,
            },
          };
        }
      }

      // Keep running on same day so timer survives refreshes/restarts seamlessly
      const isSameActiveDay = validated.lastActiveDate === realTodayKey;
      validated = {
        ...validated,
        activeTaskTimer: isSameActiveDay
          ? { ...taskTimer, lastCheckpointMs: nowMs }
          : null,
      };
    }

    if (validated.activeGeneralTimer) {
      const generalTimer = validated.activeGeneralTimer;
      const elapsedSinceCheckpoint = Math.max(
        0,
        Math.floor((nowMs - generalTimer.lastCheckpointMs) / 1000)
      );
      const boundedRecovery = Math.min(elapsedSinceCheckpoint, 86400);
      const timerDate = generalTimer.dateKey || validated.lastActiveDate;

      if (boundedRecovery >= 1) {
        recoveredTimerSeconds = Math.max(recoveredTimerSeconds, boundedRecovery);
        if (timerDate < validated.lastActiveDate) {
          const prevFocus =
            validated.historyByDate[timerDate]?.focusSeconds ??
            validated.focusSecondsByDate[timerDate] ??
            0;
          const baseTasks = getPastDayBaseTasks(validated, timerDate);
          const nextFocus = Math.min(86400, prevFocus + boundedRecovery);
          const updatedEntry = recomputeDailyHistoryEntry(timerDate, baseTasks, nextFocus);
          validated = {
            ...validated,
            focusSecondsByDate: {
              ...validated.focusSecondsByDate,
              [timerDate]: updatedEntry.focusSeconds,
            },
            historyByDate: {
              ...validated.historyByDate,
              [timerDate]: updatedEntry,
            },
          };
        } else {
          const todayKey = validated.lastActiveDate;
          const taskSum =
            validated.recurringTasks.reduce((s, t) => s + (t.timeSpentSeconds ?? 0), 0) +
            validated.oneOffTasks
              .filter((t) => !t.archived && t.scheduledDate <= todayKey)
              .reduce((s, t) => s + (t.timeSpentSeconds ?? 0), 0);
          const prevFocus = validated.focusSecondsByDate[todayKey] ?? 0;
          const nextFocus = Math.min(86400, Math.max(taskSum, prevFocus + boundedRecovery));
          const updatedSnapshot = buildDailySnapshot(
            todayKey,
            validated.recurringTasks,
            validated.oneOffTasks,
            validated.recurringOverridesByDate,
            nextFocus,
            validated.fullDayOverridesByDate
          );
          validated = {
            ...validated,
            focusSecondsByDate: {
              ...validated.focusSecondsByDate,
              [todayKey]: nextFocus,
            },
            historyByDate: {
              ...validated.historyByDate,
              [todayKey]: updatedSnapshot,
            },
          };
        }
      }

      const isSameActiveDay = validated.lastActiveDate === realTodayKey;
      validated = {
        ...validated,
        activeGeneralTimer: isSameActiveDay
          ? { ...generalTimer, lastCheckpointMs: nowMs }
          : null,
      };
    }

    const { state: rolled, rolledOverDay } = applyDateRollover(validated);
    saveAppState(rolled);
    return { state: rolled, rolledOverDay, recoveredTimerSeconds };
  } catch (err) {
    console.error('Failed to load state from localStorage:', err);
    // Preserve raw unreadable snapshot instead of silently wiping user data
    if (raw) {
      try {
        localStorage.setItem(`${STORAGE_KEY}_backup_corrupt`, raw);
      } catch {
        // Ignore backup quota failures
      }
    }
    const fallback = createEmptyState();
    return { state: fallback, rolledOverDay: false, recoveredTimerSeconds: 0 };
  }
}

export function saveAppState(state: AppState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    console.error('Failed to persist state to localStorage:', err);
  }
}

export function normalizeImportedState(raw: unknown): AppState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Invalid JSON structure: expected an object.');
  }
  const obj = raw as Partial<AppState>;
  const base = createEmptyState(
    obj.settings?.theme === 'dark' || obj.settings?.theme === 'light'
      ? obj.settings.theme
      : getPreferredTheme()
  );

  if (
    !Array.isArray(obj.recurringTasks) &&
    !Array.isArray(obj.oneOffTasks) &&
    !Array.isArray(obj.weeklyGoals)
  ) {
    throw new Error('Backup file is missing task or goal arrays.');
  }

  const validStatus = (s: unknown): RecurringTask['status'] =>
    s === 'completed' ||
    s === 'alternative' ||
    s === 'skipped' ||
    s === 'client_deferred'
      ? s
      : 'active';

  const validPriority = (p: unknown): RecurringTask['priority'] =>
    p === 'high' || p === 'medium' || p === 'low' ? p : 'medium';

  const validCategory = (c: unknown): RecurringTask['category'] =>
    c === 'client' ? 'client' : 'general';

  const validPerformance = (r: unknown): TaskPerformanceRating | undefined =>
    r === 'minimal' || r === 'basic' || r === 'good' || r === 'excellent' ? r : undefined;

  const recurringTasks: RecurringTask[] = Array.isArray(obj.recurringTasks)
    ? obj.recurringTasks
        .slice(0, 500)
        .filter((t) => t && typeof t === 'object' && typeof t.title === 'string' && t.title.trim())
        .map((t) => ({
          id: typeof t.id === 'string' && !FORBIDDEN_KEYS.has(t.id) ? t.id.slice(0, 64) : createId('rec'),
          title: clampText(t.title, 400),
          priority: validPriority(t.priority),
          category: validCategory(t.category),
          createdAt: typeof t.createdAt === 'string' ? t.createdAt.slice(0, 40) : new Date().toISOString(),
          status: validStatus(t.status),
          timeSpentSeconds:
            typeof t.timeSpentSeconds === 'number' && Number.isFinite(t.timeSpentSeconds) && t.timeSpentSeconds >= 0
              ? Math.round(t.timeSpentSeconds)
              : 0,
          targetMinutes:
            typeof t.targetMinutes === 'number' && Number.isFinite(t.targetMinutes) && t.targetMinutes > 0
              ? Math.min(1440, Math.round(t.targetMinutes))
              : undefined,
          completedAt: typeof t.completedAt === 'string' ? t.completedAt.slice(0, 40) : undefined,
          alternativeText: t.alternativeText ? clampText(t.alternativeText, 2000) : undefined,
          justification: t.justification ? clampText(t.justification, 2000) : undefined,
          performanceRating: validPerformance(t.performanceRating),
          comments: sanitizeComments(t.comments),
          deferredByTaskId: typeof t.deferredByTaskId === 'string' ? t.deferredByTaskId.slice(0, 64) : undefined,
          updatedAt: typeof t.updatedAt === 'string' ? t.updatedAt.slice(0, 40) : undefined,
        }))
    : [];

  const oneOffTasks: OneOffTask[] = Array.isArray(obj.oneOffTasks)
    ? obj.oneOffTasks
        .slice(0, 1000)
        .filter((t) => t && typeof t === 'object' && typeof t.title === 'string' && t.title.trim())
        .map((t) => ({
          id: typeof t.id === 'string' && !FORBIDDEN_KEYS.has(t.id) ? t.id.slice(0, 64) : createId('todo'),
          title: clampText(t.title, 400),
          priority: validPriority(t.priority),
          category: validCategory(t.category),
          scheduledDate:
            typeof t.scheduledDate === 'string' && isSafeDateKey(t.scheduledDate)
              ? t.scheduledDate
              : typeof t.createdDate === 'string' && isSafeDateKey(t.createdDate)
              ? t.createdDate
              : getLocalDateKey(),
          createdDate:
            typeof t.createdDate === 'string' && isSafeDateKey(t.createdDate)
              ? t.createdDate
              : getLocalDateKey(),
          createdAt: typeof t.createdAt === 'string' ? t.createdAt.slice(0, 40) : new Date().toISOString(),
          status: validStatus(t.status),
          timeSpentSeconds:
            typeof t.timeSpentSeconds === 'number' && Number.isFinite(t.timeSpentSeconds) && t.timeSpentSeconds >= 0
              ? Math.round(t.timeSpentSeconds)
              : 0,
          targetMinutes:
            typeof t.targetMinutes === 'number' && Number.isFinite(t.targetMinutes) && t.targetMinutes > 0
              ? Math.min(1440, Math.round(t.targetMinutes))
              : undefined,
          completedAt: typeof t.completedAt === 'string' ? t.completedAt.slice(0, 40) : undefined,
          alternativeText: t.alternativeText ? clampText(t.alternativeText, 2000) : undefined,
          justification: t.justification ? clampText(t.justification, 2000) : undefined,
          performanceRating: validPerformance(t.performanceRating),
          comments: sanitizeComments(t.comments),
          deferredByTaskId: typeof t.deferredByTaskId === 'string' ? t.deferredByTaskId.slice(0, 64) : undefined,
          archived: Boolean(t.archived),
        }))
    : [];

  const weeklyGoals = Array.isArray(obj.weeklyGoals)
    ? obj.weeklyGoals
        .slice(0, 500)
        .filter((g) => g && typeof g === 'object' && typeof g.title === 'string' && g.title.trim())
        .map((g) => {
          const safeWeekStart =
            typeof g.weekStart === 'string' && isSafeDateKey(g.weekStart)
              ? g.weekStart
              : getWeekStartKey();
          const safeStartDate =
            typeof g.startDate === 'string' && isSafeDateKey(g.startDate)
              ? g.startDate
              : undefined;
          const rawEndDate =
            typeof g.endDate === 'string' && isSafeDateKey(g.endDate)
              ? g.endDate
              : undefined;
          const safeEndDate =
            rawEndDate && safeStartDate && rawEndDate < safeStartDate
              ? safeStartDate
              : rawEndDate;
          return {
            id: typeof g.id === 'string' && !FORBIDDEN_KEYS.has(g.id) ? g.id.slice(0, 64) : createId('wg'),
            title: clampText(g.title, 400),
            weekStart: safeWeekStart,
            startDate: safeStartDate,
            endDate: safeEndDate,
            priority: validPriority(g.priority),
            category: validCategory(g.category),
            targetCount:
              typeof g.targetCount === 'number' && Number.isFinite(g.targetCount) && g.targetCount >= 1
                ? Math.min(999, Math.round(g.targetCount))
                : 1,
          currentCount:
            typeof g.currentCount === 'number' && Number.isFinite(g.currentCount) && g.currentCount >= 0
              ? Math.min(9999, Math.round(g.currentCount))
              : 0,
          status:
            g.status === 'achieved' || g.status === 'alternative' || g.status === 'missed'
              ? g.status
              : ('active' as const),
          alternativeText: g.alternativeText ? clampText(g.alternativeText, 2000) : undefined,
          justification: g.justification ? clampText(g.justification, 2000) : undefined,
          comments: sanitizeComments(g.comments),
          dailyLogs: Array.isArray(g.dailyLogs)
            ? g.dailyLogs
                .slice(0, 200)
                .filter(
                  (l) =>
                    l &&
                    typeof l === 'object' &&
                    typeof l.dateKey === 'string' &&
                    isSafeDateKey(l.dateKey) &&
                    typeof l.workDone === 'string' &&
                    l.workDone.trim()
                )
                .map(
                  (l): GoalDailyLogEntry => ({
                    id:
                      typeof l.id === 'string' && !FORBIDDEN_KEYS.has(l.id)
                        ? l.id.slice(0, 64)
                        : createId('glog'),
                    dateKey: l.dateKey,
                    workDone: clampText(l.workDone, 1000),
                    minutesSpent:
                      typeof l.minutesSpent === 'number' &&
                      Number.isFinite(l.minutesSpent) &&
                      l.minutesSpent > 0
                        ? Math.min(1440, Math.round(l.minutesSpent))
                        : undefined,
                    progressDelta:
                      typeof l.progressDelta === 'number' &&
                      Number.isFinite(l.progressDelta) &&
                      l.progressDelta >= 0
                        ? Math.min(100, Math.round(l.progressDelta))
                        : undefined,
                    createdAt:
                      typeof l.createdAt === 'string'
                        ? l.createdAt.slice(0, 40)
                        : new Date().toISOString(),
                  })
                )
            : undefined,
          createdAt: typeof g.createdAt === 'string' ? g.createdAt.slice(0, 40) : new Date().toISOString(),
          completedAt: typeof g.completedAt === 'string' ? g.completedAt.slice(0, 40) : undefined,
        };
        })
    : [];

  // Sanitize dictionary maps against prototype pollution & invalid keys
  const notesByDate: Record<string, DailyNoteEntry> = {};
  if (obj.notesByDate && typeof obj.notesByDate === 'object' && !Array.isArray(obj.notesByDate)) {
    for (const dateKey of Object.keys(obj.notesByDate)) {
      if (!isSafeDateKey(dateKey)) continue;
      const entry = obj.notesByDate[dateKey];
      if (entry && typeof entry === 'object' && typeof entry.content === 'string') {
        notesByDate[dateKey] = {
          dateKey,
          content: entry.content.slice(0, 20000),
          updatedAt: typeof entry.updatedAt === 'string' ? entry.updatedAt.slice(0, 40) : new Date().toISOString(),
        };
      }
    }
  }

  const VALID_STICKY_COLORS = new Set<StickyNoteColor>([
    'default',
    'sage',
    'sky',
    'sand',
    'terracotta',
    'plum',
  ]);
  const stickyNotes: StickyNote[] = Array.isArray(obj.stickyNotes)
    ? obj.stickyNotes
        .filter((n: unknown): n is Record<string, unknown> => Boolean(n && typeof n === 'object'))
        .slice(0, 500)
        .map((n) => {
          const color =
            typeof n.color === 'string' && VALID_STICKY_COLORS.has(n.color as StickyNoteColor)
              ? (n.color as StickyNoteColor)
              : 'default';
          const nowIso = new Date().toISOString();
          return {
            id: typeof n.id === 'string' && n.id.trim() ? n.id.trim().slice(0, 64) : createId('note'),
            title: typeof n.title === 'string' ? n.title.slice(0, 200) : '',
            content: typeof n.content === 'string' ? n.content.slice(0, 20000) : '',
            color,
            createdAt: typeof n.createdAt === 'string' ? n.createdAt.slice(0, 40) : nowIso,
            updatedAt: typeof n.updatedAt === 'string' ? n.updatedAt.slice(0, 40) : nowIso,
          };
        })
    : [];

  const dailyReflectionsByDate: Record<string, DailyReflectionEntry> = {};
  if (
    obj.dailyReflectionsByDate &&
    typeof obj.dailyReflectionsByDate === 'object' &&
    !Array.isArray(obj.dailyReflectionsByDate)
  ) {
    for (const dateKey of Object.keys(obj.dailyReflectionsByDate)) {
      if (!isSafeDateKey(dateKey)) continue;
      const entry = obj.dailyReflectionsByDate[dateKey];
      if (entry && typeof entry === 'object') {
        dailyReflectionsByDate[dateKey] = {
          dateKey,
          learned: typeof entry.learned === 'string' ? entry.learned.slice(0, 10000) : '',
          didToday: typeof entry.didToday === 'string' ? entry.didToday.slice(0, 10000) : '',
          updatedAt:
            typeof entry.updatedAt === 'string'
              ? entry.updatedAt.slice(0, 40)
              : new Date().toISOString(),
        };
      }
    }
  }

  const validQuoteCategory = (c: unknown): QuoteCategory =>
    c === 'focus' || c === 'consistency' || c === 'learning' || c === 'goals' || c === 'resilience'
      ? c
      : 'focus';

  const favoriteQuoteIds: string[] = Array.isArray(obj.favoriteQuoteIds)
    ? obj.favoriteQuoteIds
        .slice(0, 200)
        .filter((id): id is string => typeof id === 'string' && !FORBIDDEN_KEYS.has(id))
        .map((id) => id.slice(0, 64))
    : [];

  const customQuotes: CustomQuote[] = Array.isArray(obj.customQuotes)
    ? obj.customQuotes
        .slice(0, 100)
        .filter((q) => q && typeof q === 'object' && typeof q.text === 'string' && q.text.trim())
        .map((q) => ({
          id:
            typeof q.id === 'string' && !FORBIDDEN_KEYS.has(q.id)
              ? q.id.slice(0, 64)
              : createId('qt'),
          text: clampText(q.text, 500),
          author: clampText(q.author, 100) || 'Personal Note',
          category: validQuoteCategory(q.category),
        }))
    : [];

  const waterByDate: Record<string, DailyWaterEntry> = {};
  if (obj.waterByDate && typeof obj.waterByDate === 'object' && !Array.isArray(obj.waterByDate)) {
    for (const dateKey of Object.keys(obj.waterByDate)) {
      if (!isSafeDateKey(dateKey)) continue;
      const entry = obj.waterByDate[dateKey];
      if (entry && typeof entry === 'object' && typeof entry.glasses === 'number') {
        waterByDate[dateKey] = {
          dateKey,
          glasses: Math.max(0, Math.min(50, Math.round(entry.glasses))),
          goal:
            typeof entry.goal === 'number' && entry.goal >= 1
              ? Math.min(30, Math.round(entry.goal))
              : 8,
        };
      }
    }
  }

  const focusSecondsByDate: Record<string, number> = {};
  if (
    obj.focusSecondsByDate &&
    typeof obj.focusSecondsByDate === 'object' &&
    !Array.isArray(obj.focusSecondsByDate)
  ) {
    for (const dateKey of Object.keys(obj.focusSecondsByDate)) {
      if (!isSafeDateKey(dateKey)) continue;
      const val = obj.focusSecondsByDate[dateKey];
      if (typeof val === 'number' && Number.isFinite(val) && val >= 0) {
        focusSecondsByDate[dateKey] = Math.min(86400, Math.round(val));
      }
    }
  }

  const recurringOverridesByDate: Record<string, Record<string, RecurringDayOverride>> = {};
  if (
    obj.recurringOverridesByDate &&
    typeof obj.recurringOverridesByDate === 'object' &&
    !Array.isArray(obj.recurringOverridesByDate)
  ) {
    for (const dateKey of Object.keys(obj.recurringOverridesByDate)) {
      if (!isSafeDateKey(dateKey)) continue;
      const dayMap = obj.recurringOverridesByDate[dateKey];
      if (!dayMap || typeof dayMap !== 'object' || Array.isArray(dayMap)) continue;
      const cleanDay: Record<string, RecurringDayOverride> = {};
      for (const taskId of Object.keys(dayMap)) {
        if (FORBIDDEN_KEYS.has(taskId)) continue;
        const ov = dayMap[taskId];
        if (!ov || typeof ov !== 'object') continue;
        cleanDay[taskId] = {
          taskId: taskId.slice(0, 64),
          dateKey,
          title: typeof ov.title === 'string' ? clampText(ov.title, 400) : undefined,
          priority: ov.priority ? validPriority(ov.priority) : undefined,
          category: ov.category ? validCategory(ov.category) : undefined,
          hiddenForDay: Boolean(ov.hiddenForDay),
        };
      }
      recurringOverridesByDate[dateKey] = cleanDay;
    }
  }

  const fullDayOverridesByDate: Record<string, FullDayOverride> = {};
  if (
    obj.fullDayOverridesByDate &&
    typeof obj.fullDayOverridesByDate === 'object' &&
    !Array.isArray(obj.fullDayOverridesByDate)
  ) {
    for (const dateKey of Object.keys(obj.fullDayOverridesByDate)) {
      if (!isSafeDateKey(dateKey)) continue;
      const ov = obj.fullDayOverridesByDate[dateKey];
      if (!ov || typeof ov !== 'object') continue;
      const content = clampText(ov.content, 1000).trim();
      if (!content) continue;
      fullDayOverridesByDate[dateKey] = {
        dateKey,
        mode: ov.mode === 'text' ? 'text' : 'task',
        content,
        priority: ov.priority ? validPriority(ov.priority) : undefined,
        category: ov.category ? validCategory(ov.category) : undefined,
        includeDailyTasks: Boolean(ov.includeDailyTasks),
        taskId: typeof ov.taskId === 'string' && !FORBIDDEN_KEYS.has(ov.taskId) ? ov.taskId.slice(0, 64) : undefined,
        updatedAt: typeof ov.updatedAt === 'string' ? ov.updatedAt.slice(0, 40) : new Date().toISOString(),
      };
    }
  }

  const historyByDate: Record<string, DailyHistoryEntry> = {};
  if (obj.historyByDate && typeof obj.historyByDate === 'object' && !Array.isArray(obj.historyByDate)) {
    for (const dateKey of Object.keys(obj.historyByDate)) {
      if (!isSafeDateKey(dateKey)) continue;
      const entry = obj.historyByDate[dateKey];
      if (!entry || typeof entry !== 'object' || !Array.isArray(entry.tasks)) continue;
      historyByDate[dateKey] = {
        dateKey,
        totalCount: Math.max(0, Math.round(Number(entry.totalCount) || 0)),
        completedCount: Math.max(0, Math.round(Number(entry.completedCount) || 0)),
        alternativeCount: Math.max(0, Math.round(Number(entry.alternativeCount) || 0)),
        skippedCount: Math.max(0, Math.round(Number(entry.skippedCount) || 0)),
        deferredCount: Math.max(0, Math.round(Number(entry.deferredCount) || 0)),
        activeCount: Math.max(0, Math.round(Number(entry.activeCount) || 0)),
        completionRate: Math.max(0, Math.min(100, Math.round(Number(entry.completionRate) || 0))),
        focusSeconds: Math.max(0, Math.min(86400, Math.round(Number(entry.focusSeconds) || 0))),
        recordedAt: typeof entry.recordedAt === 'string' ? entry.recordedAt.slice(0, 40) : new Date().toISOString(),
        tasks: entry.tasks
          .slice(0, 500)
          .filter((t) => t && typeof t === 'object' && typeof t.title === 'string')
          .map((t) => ({
            id: typeof t.id === 'string' ? t.id.slice(0, 64) : createId('hist'),
            title: clampText(t.title, 400),
            type: t.type === 'recurring' ? 'recurring' : 'one-off',
            category: validCategory(t.category),
            priority: validPriority(t.priority),
            status: validStatus(t.status),
            timeSpentSeconds:
              typeof t.timeSpentSeconds === 'number' && t.timeSpentSeconds >= 0
                ? Math.round(t.timeSpentSeconds)
                : 0,
            targetMinutes:
              typeof t.targetMinutes === 'number' && Number.isFinite(t.targetMinutes) && t.targetMinutes > 0
                ? Math.min(1440, Math.round(t.targetMinutes))
                : undefined,
            completedAt: typeof t.completedAt === 'string' ? t.completedAt.slice(0, 40) : undefined,
            alternativeText: t.alternativeText ? clampText(t.alternativeText, 2000) : undefined,
            justification: t.justification ? clampText(t.justification, 2000) : undefined,
            performanceRating: validPerformance(t.performanceRating),
            comments: sanitizeComments(t.comments),
          })),
      };
    }
  }

  return {
    version: 2,
    lastActiveDate:
      typeof obj.lastActiveDate === 'string' && isSafeDateKey(obj.lastActiveDate)
        ? obj.lastActiveDate
        : base.lastActiveDate,
    lastActiveWeek:
      typeof obj.lastActiveWeek === 'string' && isSafeDateKey(obj.lastActiveWeek)
        ? obj.lastActiveWeek
        : base.lastActiveWeek,
    recurringTasks,
    recurringOverridesByDate,
    fullDayOverridesByDate,
    oneOffTasks,
    weeklyGoals,
    notesByDate,
    stickyNotes,
    dailyReflectionsByDate,
    waterByDate,
    historyByDate,
    focusSecondsByDate,
    favoriteQuoteIds,
    customQuotes,
    activeQuoteId:
      typeof obj.activeQuoteId === 'string' && !FORBIDDEN_KEYS.has(obj.activeQuoteId)
        ? obj.activeQuoteId.slice(0, 64)
        : undefined,
    activeTaskTimer:
      obj.activeTaskTimer &&
      typeof obj.activeTaskTimer.taskId === 'string' &&
      !FORBIDDEN_KEYS.has(obj.activeTaskTimer.taskId) &&
      typeof obj.activeTaskTimer.lastCheckpointMs === 'number'
        ? {
            taskId: obj.activeTaskTimer.taskId.slice(0, 64),
            taskType: obj.activeTaskTimer.taskType === 'recurring' ? 'recurring' : 'one-off',
            dateKey:
              typeof obj.activeTaskTimer.dateKey === 'string' &&
              isSafeDateKey(obj.activeTaskTimer.dateKey)
                ? obj.activeTaskTimer.dateKey
                : undefined,
            startedAtMs: Number(obj.activeTaskTimer.startedAtMs) || Date.now(),
            lastCheckpointMs: Number(obj.activeTaskTimer.lastCheckpointMs) || Date.now(),
          }
        : null,
    activeGeneralTimer:
      obj.activeGeneralTimer &&
      typeof obj.activeGeneralTimer.lastCheckpointMs === 'number'
        ? {
            dateKey:
              typeof obj.activeGeneralTimer.dateKey === 'string' &&
              isSafeDateKey(obj.activeGeneralTimer.dateKey)
                ? obj.activeGeneralTimer.dateKey
                : base.lastActiveDate,
            startedAtMs: Number(obj.activeGeneralTimer.startedAtMs) || Date.now(),
            lastCheckpointMs: Number(obj.activeGeneralTimer.lastCheckpointMs) || Date.now(),
          }
        : null,
    settings: {
      theme:
        obj.settings?.theme === 'dark'
          ? 'dark'
          : obj.settings?.theme === 'light'
          ? 'light'
          : base.settings.theme,
      autoArchiveCompletedOneOffs:
        typeof obj.settings?.autoArchiveCompletedOneOffs === 'boolean'
          ? obj.settings.autoArchiveCompletedOneOffs
          : true,
      autoAdjustForClientPriority:
        typeof obj.settings?.autoAdjustForClientPriority === 'boolean'
          ? obj.settings.autoAdjustForClientPriority
          : false,
      assumeZeroForUntrackedTasks:
        typeof obj.settings?.assumeZeroForUntrackedTasks === 'boolean'
          ? obj.settings.assumeZeroForUntrackedTasks
          : true,
      minJustificationLength:
        typeof obj.settings?.minJustificationLength === 'number' &&
        obj.settings.minJustificationLength >= 3 &&
        obj.settings.minJustificationLength <= 200
          ? Math.round(obj.settings.minJustificationLength)
          : 8,
      privacyBlur: Boolean(obj.settings?.privacyBlur),
      breakEnabled:
        typeof obj.settings?.breakEnabled === 'boolean' ? obj.settings.breakEnabled : true,
      breakAutoPause:
        typeof obj.settings?.breakAutoPause === 'boolean' ? obj.settings.breakAutoPause : false,
      workIntervalMinutes:
        typeof obj.settings?.workIntervalMinutes === 'number' &&
        Number.isFinite(obj.settings.workIntervalMinutes) &&
        obj.settings.workIntervalMinutes >= 1
          ? Math.min(240, Math.round(obj.settings.workIntervalMinutes))
          : 25,
      breakDurationMinutes:
        typeof obj.settings?.breakDurationMinutes === 'number' &&
        Number.isFinite(obj.settings.breakDurationMinutes) &&
        obj.settings.breakDurationMinutes >= 1
          ? Math.min(120, Math.round(obj.settings.breakDurationMinutes))
          : 5,
      autoResumeAfterBreak: Boolean(obj.settings?.autoResumeAfterBreak),
      goalCheckInEnabled:
        typeof obj.settings?.goalCheckInEnabled === 'boolean'
          ? obj.settings.goalCheckInEnabled
          : true,
      goalCheckInReminderHour:
        typeof obj.settings?.goalCheckInReminderHour === 'number' &&
        Number.isFinite(obj.settings.goalCheckInReminderHour) &&
        obj.settings.goalCheckInReminderHour >= 0 &&
        obj.settings.goalCheckInReminderHour <= 23
          ? Math.round(obj.settings.goalCheckInReminderHour)
          : 18,
      passcodeHash:
        typeof obj.settings?.passcodeHash === 'string' && /^[a-f0-9]{64}$/.test(obj.settings.passcodeHash)
          ? obj.settings.passcodeHash
          : undefined,
      passcodeSalt:
        typeof obj.settings?.passcodeSalt === 'string' && /^[a-f0-9]{32}$/.test(obj.settings.passcodeSalt)
          ? obj.settings.passcodeSalt
          : undefined,
    },
  };
}

export function calculateStreak(
  historyByDate: Record<string, DailyHistoryEntry>,
  todayKey: string
): { current: number; best: number } {
  const isQualified = (entry?: DailyHistoryEntry) =>
    Boolean(
      entry &&
        entry.totalCount > 0 &&
        entry.completedCount + entry.alternativeCount > 0 &&
        entry.completionRate >= 50
    );

  let current = 0;
  let cursor = todayKey;

  if (!isQualified(historyByDate[cursor])) {
    cursor = shiftDateKey(todayKey, -1);
  }

  while (isQualified(historyByDate[cursor])) {
    current++;
    cursor = shiftDateKey(cursor, -1);
  }

  const sortedDates = Object.keys(historyByDate).sort();
  let best = 0;
  let running = 0;
  let prevDate: string | null = null;

  for (const dateKey of sortedDates) {
    if (isQualified(historyByDate[dateKey])) {
      if (prevDate && shiftDateKey(prevDate, 1) === dateKey) {
        running++;
      } else {
        running = 1;
      }
      if (running > best) best = running;
      prevDate = dateKey;
    } else {
      running = 0;
      prevDate = null;
    }
  }

  best = Math.max(best, current);
  return { current, best };
}

export function formatFocusDuration(totalSeconds: number): string {
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatShortHoursMinutes(totalSeconds: number): string {
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  if (hrs === 0) return `${mins}m`;
  return `${hrs}h ${mins}m`;
}

export const PERFORMANCE_OPTIONS: {
  value: TaskPerformanceRating;
  label: string;
  shortLabel: string;
  hint: string;
  score: number;
  barColor: string;
  textClass: string;
  activeClass: string;
}[] = [
  {
    value: 'minimal',
    label: 'Very Little',
    shortLabel: 'Little',
    hint: 'Barely touched / low takeaway',
    score: 25,
    barColor: '#D97706',
    textClass: 'text-amber-700 dark:text-amber-400',
    activeClass: 'bg-amber-600 text-white border-amber-600',
  },
  {
    value: 'basic',
    label: 'Basic',
    shortLabel: 'Basic',
    hint: 'Got through it lightly',
    score: 50,
    barColor: '#64748B',
    textClass: 'text-slate-700 dark:text-slate-300',
    activeClass: 'bg-slate-700 text-white border-slate-700 dark:bg-slate-600 dark:border-slate-600',
  },
  {
    value: 'good',
    label: 'Well Done',
    shortLabel: 'Well',
    hint: 'Solid focus & real progress',
    score: 75,
    barColor: '#135D90',
    textClass: 'text-[#0E4E7B] dark:text-sky-300',
    activeClass: 'bg-[#135D90] text-white border-[#135D90]',
  },
  {
    value: 'excellent',
    label: 'Deeply Learned',
    shortLabel: 'Deeply',
    hint: 'High effort & mastered concepts',
    score: 100,
    barColor: '#0E4E7B',
    textClass: 'text-emerald-700 dark:text-emerald-400',
    activeClass: 'bg-[#0E4E7B] text-white border-[#0E4E7B]',
  },
];

export function getPerformanceMeta(rating?: TaskPerformanceRating) {
  return PERFORMANCE_OPTIONS.find((opt) => opt.value === rating);
}

export function computePerformanceSummary(
  tasks: { performanceRating?: TaskPerformanceRating }[]
): {
  ratedCount: number;
  averageScore: number;
  counts: Record<TaskPerformanceRating, number>;
  insightLabel: string;
} {
  const counts: Record<TaskPerformanceRating, number> = {
    minimal: 0,
    basic: 0,
    good: 0,
    excellent: 0,
  };
  let scoreSum = 0;
  let ratedCount = 0;
  for (const t of tasks) {
    if (!t.performanceRating) continue;
    const meta = getPerformanceMeta(t.performanceRating);
    if (!meta) continue;
    counts[t.performanceRating] += 1;
    scoreSum += meta.score;
    ratedCount += 1;
  }
  const averageScore = ratedCount > 0 ? Math.round(scoreSum / ratedCount) : 0;
  const insightLabel =
    ratedCount === 0
      ? 'Rate tasks to track learning depth'
      : averageScore >= 85
      ? 'Deep mastery & strong learning today'
      : averageScore >= 65
      ? 'Consistent progress & solid learning'
      : averageScore >= 45
      ? 'Moderate effort — room to go deeper'
      : 'Light touch — consider deeper focus';

  return { ratedCount, averageScore, counts, insightLabel };
}

