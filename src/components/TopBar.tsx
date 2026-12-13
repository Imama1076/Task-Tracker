import {
  Clock,
  Download,
  Eye,
  EyeOff,
  Lock,
  Menu,
  Moon,
  Pause,
  Play,
  RotateCcw,
  Sun,
} from 'lucide-react';
import { WorkspaceTab } from '../types/tracker';
import { formatFullDate } from '../utils/date';
import { formatFocusDuration } from '../utils/storage';

interface TopBarProps {
  activeTab: WorkspaceTab;
  todayKey: string;
  theme: 'light' | 'dark';
  focusSeconds: number;
  timerRunning: boolean;
  activeTaskTitle?: string;
  privacyBlur: boolean;
  hasPasscode: boolean;
  onTogglePrivacyBlur: () => void;
  onLockWorkspace: () => void;
  onToggleTimer: () => void;
  onResetTimer: () => void;
  onToggleTheme: () => void;
  onExportJson: () => void;
  onResetRecurring: () => void;
  hasRecurring: boolean;
  onOpenMobileMenu: () => void;
}

const TAB_TITLES: Record<WorkspaceTab, string> = {
  dashboard: 'Dashboard',
  tasks: 'Daily Tasks',
  weekly: 'Weekly Goals',
  schedule: 'Day Overrides & Schedule',
  history: 'Reports & History',
  notes: 'Daily Notes',
  backup: 'Backup & Settings',
};

export function TopBar({
  activeTab,
  todayKey,
  theme,
  focusSeconds,
  timerRunning,
  activeTaskTitle,
  privacyBlur,
  hasPasscode,
  onTogglePrivacyBlur,
  onLockWorkspace,
  onToggleTimer,
  onResetTimer,
  onToggleTheme,
  onExportJson,
  onResetRecurring,
  hasRecurring,
  onOpenMobileMenu,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm dark:border-slate-800 dark:bg-slate-900/95">
      <div className="flex flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
        {/* Left Zone: Mobile Trigger + View Title + Local Date */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Open navigation menu"
            className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 lg:hidden dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <Menu className="h-4 w-4" />
          </button>

          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 min-w-0">
            <h1 className="font-display text-base font-bold text-slate-900 dark:text-slate-50 whitespace-nowrap">
              {TAB_TITLES[activeTab]}
            </h1>
            <span className="text-xs text-slate-500 dark:text-slate-400 truncate">
              {formatFullDate(todayKey)}
            </span>
          </div>
        </div>

        {/* Right Zone: Focus Timer + Privacy + Quick Actions */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800">
            <Clock
              className={`h-3.5 w-3.5 ${
                timerRunning ? 'text-[#0D8EFF]' : 'text-slate-400'
              }`}
              aria-hidden="true"
            />
            {activeTaskTitle && (
              <span
                className={`hidden sm:inline max-w-[120px] truncate text-xs font-medium text-[#0D8EFF] ${
                  privacyBlur ? 'blur-[4px] select-none' : ''
                }`}
              >
                {activeTaskTitle}
              </span>
            )}
            <span className="font-mono text-xs font-semibold tabular-nums text-slate-800 dark:text-slate-100">
              {formatFocusDuration(focusSeconds)}
            </span>
            <button
              type="button"
              onClick={onToggleTimer}
              aria-label={timerRunning ? 'Pause focus timer' : 'Start focus timer'}
              className="ml-1 rounded p-0.5 text-slate-600 hover:bg-slate-200 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white"
            >
              {timerRunning ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
            </button>
            {focusSeconds > 0 && (
              <button
                type="button"
                onClick={onResetTimer}
                aria-label="Reset today's focus timer"
                title="Reset timer"
                className="rounded p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-800 dark:hover:bg-slate-700 dark:hover:text-slate-100"
              >
                <RotateCcw className="h-3 w-3" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={onTogglePrivacyBlur}
            title={privacyBlur ? 'Show task titles & notes' : 'Blur sensitive tasks & notes'}
            aria-label={privacyBlur ? 'Disable screen privacy blur' : 'Enable screen privacy blur'}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              privacyBlur
                ? 'border-[#0D8EFF] bg-sky-50 text-sky-800 dark:bg-sky-950/50 dark:text-sky-300'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            {privacyBlur ? (
              <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span className="hidden md:inline">{privacyBlur ? 'Hidden' : 'Hide'}</span>
          </button>

          {hasPasscode && (
            <button
              type="button"
              onClick={onLockWorkspace}
              title="Lock workspace with passcode"
              aria-label="Lock workspace"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
            >
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden xl:inline">Lock</span>
            </button>
          )}

          <button
            type="button"
            onClick={onExportJson}
            className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Export</span>
          </button>

          {hasRecurring && (
            <button
              type="button"
              onClick={onResetRecurring}
              title="Reset today's recurring tasks"
              className="hidden md:inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Reset Daily</span>
            </button>
          )}

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
          >
            {theme === 'dark' ? (
              <>
                <Sun className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                <span className="hidden sm:inline">Light</span>
              </>
            ) : (
              <>
                <Moon className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
                <span className="hidden sm:inline">Dark</span>
              </>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
