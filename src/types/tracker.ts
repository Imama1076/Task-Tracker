export type Priority = 'high' | 'medium' | 'low';

export type TaskType = 'recurring' | 'one-off';

export type TaskCategory = 'general' | 'client';

/**
 * - active: pending for the day
 * - completed: finished as planned
 * - alternative: did an alternative activity instead (records `alternativeText`)
 * - skipped: did not do (records `justification`)
 * - client_deferred: excused/adjusted due to high-priority client work (records `justification` + `deferredByTaskId`)
 */
export type TaskOutcomeStatus =
  | 'active'
  | 'completed'
  | 'alternative'
  | 'skipped'
  | 'client_deferred';

export type TaskPerformanceRating = 'minimal' | 'basic' | 'good' | 'excellent';

export type WeeklyGoalStatus = 'active' | 'achieved' | 'alternative' | 'missed';

export type WorkspaceTab =
  | 'dashboard'
  | 'tasks'
  | 'calendar'
  | 'weekly'
  | 'schedule'
  | 'history'
  | 'notes'
  | 'backup';

export type StatusFilter =
  | 'all'
  | 'active'
  | 'completed'
  | 'alternative'
  | 'skipped'
  | 'client_deferred';

export type TypeFilter = 'all' | 'recurring' | 'one-off' | 'client';
export type PriorityFilter = 'all' | Priority;
export type SortOption = 'priority' | 'status' | 'created';

export interface TaskComment {
  id: string;
  text: string;
  createdAt: string;
  updatedAt?: string;
}

export interface RecurringTask {
  id: string;
  title: string;
  priority: Priority;
  category: TaskCategory;
  createdAt: string;
  // Current day's active status (resets on new local day)
  status: TaskOutcomeStatus;
  timeSpentSeconds: number;
  targetMinutes?: number;
  completedAt?: string;
  alternativeText?: string;
  justification?: string;
  performanceRating?: TaskPerformanceRating;
  comments?: TaskComment[];
  deferredByTaskId?: string;
  updatedAt?: string;
}

/**
 * Allows changing a recurring task for ONE specific date (e.g. today or an upcoming date)
 * without modifying the permanent recurring template for future days.
 */
export interface RecurringDayOverride {
  taskId: string;
  dateKey: string;
  title?: string;
  priority?: Priority;
  category?: TaskCategory;
  hiddenForDay?: boolean;
}

export interface FullDayOverride {
  dateKey: string;
  mode: 'task' | 'text';
  content: string;
  priority?: Priority;
  category?: TaskCategory;
  includeDailyTasks: boolean;
  taskId?: string;
  updatedAt: string;
}

export interface OneOffTask {
  id: string;
  title: string;
  priority: Priority;
  category: TaskCategory;
  scheduledDate: string; // YYYY-MM-DD (can be today, past, or future date!)
  createdDate: string;
  createdAt: string;
  status: TaskOutcomeStatus;
  timeSpentSeconds: number;
  targetMinutes?: number;
  completedAt?: string;
  alternativeText?: string;
  justification?: string;
  performanceRating?: TaskPerformanceRating;
  comments?: TaskComment[];
  deferredByTaskId?: string;
  archived?: boolean;
}

export interface GoalDailyLogEntry {
  id: string;
  dateKey: string; // YYYY-MM-DD
  workDone: string;
  minutesSpent?: number;
  progressDelta?: number;
  createdAt: string;
}

export interface DailyReflectionEntry {
  dateKey: string;
  learned: string;
  didToday: string;
  updatedAt: string;
}

export type QuoteCategory = 'focus' | 'consistency' | 'learning' | 'goals' | 'resilience';

export interface CustomQuote {
  id: string;
  text: string;
  author: string;
  category: QuoteCategory;
}

export interface WeeklyGoal {
  id: string;
  title: string;
  weekStart: string; // Monday YYYY-MM-DD (used for week grouping / legacy fallback)
  startDate?: string; // Custom goal start date YYYY-MM-DD
  endDate?: string; // Custom goal end date YYYY-MM-DD (inclusive)
  priority: Priority;
  category: TaskCategory;
  targetCount: number;
  currentCount: number;
  status: WeeklyGoalStatus;
  alternativeText?: string;
  justification?: string;
  comments?: TaskComment[];
  dailyLogs?: GoalDailyLogEntry[];
  createdAt: string;
  completedAt?: string;
}

export interface DailyNoteEntry {
  dateKey: string;
  content: string;
  updatedAt: string;
}

export type StickyNoteColor = 'default' | 'sage' | 'sky' | 'sand' | 'terracotta' | 'plum';

export interface StickyNote {
  id: string;
  title: string;
  content: string;
  color: StickyNoteColor;
  createdAt: string;
  updatedAt: string;
}

export interface DailyWaterEntry {
  dateKey: string;
  glasses: number;
  goal: number;
}

export interface ActiveTaskTimer {
  taskId: string;
  taskType: TaskType;
  dateKey?: string;
  startedAtMs: number;
  lastCheckpointMs: number;
}

export interface ActiveGeneralTimer {
  dateKey: string;
  startedAtMs: number;
  lastCheckpointMs: number;
}

export interface DailyHistoryTaskSnapshot {
  id: string;
  title: string;
  type: TaskType;
  category: TaskCategory;
  priority: Priority;
  status: TaskOutcomeStatus;
  timeSpentSeconds: number;
  targetMinutes?: number;
  completedAt?: string;
  alternativeText?: string;
  justification?: string;
  performanceRating?: TaskPerformanceRating;
  comments?: TaskComment[];
}

export interface DailyHistoryEntry {
  dateKey: string;
  totalCount: number;
  completedCount: number;
  alternativeCount: number;
  skippedCount: number;
  deferredCount: number;
  activeCount: number;
  completionRate: number; // Adjusted rate (completed + alternative out of non-client-deferred)
  tasks: DailyHistoryTaskSnapshot[];
  focusSeconds: number;
  recordedAt: string;
}

export interface AppSettings {
  theme: 'light' | 'dark';
  autoArchiveCompletedOneOffs: boolean;
  autoAdjustForClientPriority: boolean;
  assumeZeroForUntrackedTasks: boolean;
  minJustificationLength: number;
  privacyBlur: boolean;
  breakEnabled: boolean;
  breakAutoPause: boolean;
  workIntervalMinutes: number;
  breakDurationMinutes: number;
  autoResumeAfterBreak: boolean;
  goalCheckInEnabled: boolean;
  goalCheckInReminderHour: number;
  passcodeHash?: string;
  passcodeSalt?: string;
}

export interface AppState {
  version: 2;
  lastActiveDate: string;
  lastActiveWeek: string;
  recurringTasks: RecurringTask[];
  recurringOverridesByDate: Record<string, Record<string, RecurringDayOverride>>;
  fullDayOverridesByDate: Record<string, FullDayOverride>;
  oneOffTasks: OneOffTask[];
  weeklyGoals: WeeklyGoal[];
  notesByDate: Record<string, DailyNoteEntry>;
  stickyNotes?: StickyNote[];
  dailyReflectionsByDate: Record<string, DailyReflectionEntry>;
  waterByDate: Record<string, DailyWaterEntry>;
  historyByDate: Record<string, DailyHistoryEntry>;
  focusSecondsByDate: Record<string, number>;
  favoriteQuoteIds: string[];
  customQuotes: CustomQuote[];
  activeQuoteId?: string;
  activeTaskTimer: ActiveTaskTimer | null;
  activeGeneralTimer?: ActiveGeneralTimer | null;
  settings: AppSettings;
}

export interface UnifiedTaskView {
  id: string;
  title: string;
  type: TaskType;
  category: TaskCategory;
  priority: Priority;
  status: TaskOutcomeStatus;
  timeSpentSeconds: number;
  targetMinutes?: number;
  scheduledDate?: string;
  createdAt: string;
  completedAt?: string;
  alternativeText?: string;
  justification?: string;
  performanceRating?: TaskPerformanceRating;
  comments?: TaskComment[];
  deferredByTaskId?: string;
  hasTodayOverride?: boolean;
}
