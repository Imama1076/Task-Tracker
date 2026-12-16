import { FormEvent, useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  Clock,
  Eye,
  EyeOff,
  Lock,
  Menu,
  Moon,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Sun,
  X,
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
  activeTaskDateLabel?: string;
  privacyBlur: boolean;
  hasPasscode: boolean;
  onTogglePrivacyBlur: () => void;
  onLockWorkspace: () => void;
  onToggleTimer: () => void;
  onResetTimer: () => void;
  onAdjustFocusTime: (deltaSeconds: number) => void;
  onSetFocusTime: (totalSeconds: number) => void;
  onToggleTheme: () => void;
  onOpenMobileMenu: () => void;
}

const TAB_TITLES: Record<WorkspaceTab, string> = {
  dashboard: 'Dashboard',
  tasks: 'Daily Tasks',
  weekly: 'Weekly Goals',
  schedule: 'Day Overrides & Schedule',
  history: 'Work History & Reports',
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
  activeTaskDateLabel,
  privacyBlur,
  hasPasscode,
  onTogglePrivacyBlur,
  onLockWorkspace,
  onToggleTimer,
  onResetTimer,
  onAdjustFocusTime,
  onSetFocusTime,
  onToggleTheme,
  onOpenMobileMenu,
}: TopBarProps) {
  const [timerEditorOpen, setTimerEditorOpen] = useState(false);
  const [hoursInput, setHoursInput] = useState('');
  const [minutesInput, setMinutesInput] = useState('');
  const editorRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!timerEditorOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (editorRef.current && !editorRef.current.contains(e.target as Node)) {
        setTimerEditorOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setTimerEditorOpen(false);
    };
    window.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [timerEditorOpen]);

  const handleAddCustom = (e: FormEvent) => {
    e.preventDefault();
    const hrs = Math.max(0, Math.min(24, Number(hoursInput) || 0));
    const mins = Math.max(0, Math.min(1440, Number(minutesInput) || 0));
    const delta = Math.round(hrs * 3600 + mins * 60);
    if (delta <= 0) return;
    onAdjustFocusTime(delta);
    setHoursInput('');
    setMinutesInput('');
    setTimerEditorOpen(false);
  };

  const handleSetCustom = () => {
    if (hoursInput === '' && minutesInput === '') return;
    const hrs = Math.max(0, Math.min(24, Number(hoursInput) || 0));
    const mins = Math.max(0, Math.min(1440, Number(minutesInput) || 0));
    const total = Math.round(hrs * 3600 + mins * 60);
    onSetFocusTime(total);
    setHoursInput('');
    setMinutesInput('');
    setTimerEditorOpen(false);
  };

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/90 bg-white/95 backdrop-blur-sm dark:border-slate-800 dark:bg-slate-950/95">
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
            <h1 className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50 whitespace-nowrap">
              {TAB_TITLES[activeTab]}
            </h1>
            <span className="text-xs text-slate-500 dark:text-slate-400 truncate">
              {formatFullDate(todayKey)}
            </span>
          </div>
        </div>

        {/* Right Zone: Live Animated Timer + Privacy + Theme */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div ref={editorRef} className="relative">
            <div
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 transition-colors ${
                timerRunning
                  ? 'border-[#0E4E7B]/40 bg-sky-50/70 dark:border-sky-500/40 dark:bg-sky-950/40'
                  : 'border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-900'
              }`}
            >
              {timerRunning ? (
                <span className="inline-flex items-end gap-[2px] h-3.5 mr-0.5" aria-hidden="true">
                  {[0, 0.18, 0.36].map((delay, i) => (
                    <motion.span
                      key={i}
                      animate={{ scaleY: [0.35, 1, 0.45] }}
                      transition={{
                        duration: 0.9,
                        repeat: Infinity,
                        delay,
                        ease: 'easeInOut',
                      }}
                      className="w-[2.5px] h-full origin-bottom rounded-full bg-[#0E4E7B] dark:bg-sky-400"
                    />
                  ))}
                </span>
              ) : (
                <Clock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              )}

              {activeTaskTitle && (
                <span className="hidden sm:inline-flex items-center gap-1 text-xs font-medium text-[#0E4E7B] dark:text-sky-300">
                  {activeTaskDateLabel && (
                    <span className="text-slate-500 dark:text-slate-400">
                      {activeTaskDateLabel} ·
                    </span>
                  )}
                  <span
                    className={`max-w-[130px] truncate ${
                      privacyBlur ? 'blur-[4px] select-none' : ''
                    }`}
                  >
                    {activeTaskTitle}
                  </span>
                </span>
              )}

              <span className="font-mono text-xs font-semibold tabular-nums text-slate-800 dark:text-slate-100">
                {formatFocusDuration(focusSeconds)}
              </span>

              <button
                type="button"
                onClick={onToggleTimer}
                aria-label={timerRunning ? 'Pause focus timer' : 'Start focus timer'}
                className="ml-1 rounded-md p-1 text-slate-600 hover:bg-slate-200/80 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white"
              >
                {timerRunning ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
              </button>

              <button
                type="button"
                onClick={() => setTimerEditorOpen((v) => !v)}
                aria-label="Add or edit timer time"
                aria-expanded={timerEditorOpen}
                title="Add or set timing"
                className={`rounded-md p-1 transition-colors ${
                  timerEditorOpen
                    ? 'bg-[#0E4E7B] text-white'
                    : 'text-slate-500 hover:bg-slate-200/80 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-white'
                }`}
              >
                <Plus className="h-3 w-3" />
              </button>

              {focusSeconds > 0 && (
                <button
                  type="button"
                  onClick={onResetTimer}
                  aria-label="Reset today's focus timer"
                  title="Reset timer"
                  className="rounded-md p-1 text-slate-400 hover:bg-slate-200/80 hover:text-slate-800 dark:hover:bg-slate-700 dark:hover:text-slate-100"
                >
                  <RotateCcw className="h-3 w-3" />
                </button>
              )}
            </div>

            {timerEditorOpen && (
              <div className="absolute right-0 top-full z-40 mt-2 w-72 rounded-xl border border-slate-200 bg-white p-3.5 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {activeTaskTitle ? (
                      <>
                        Timer:{' '}
                        <span className={privacyBlur ? 'blur-[4px] select-none' : ''}>
                          {activeTaskTitle}
                        </span>
                      </>
                    ) : (
                      "Today's Focus Timer"
                    )}
                  </p>
                  <button
                    type="button"
                    onClick={() => setTimerEditorOpen(false)}
                    aria-label="Close timer editor"
                    className="rounded p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="mt-2.5 grid grid-cols-4 gap-1.5">
                  {[
                    { label: '+5m', sec: 300 },
                    { label: '+15m', sec: 900 },
                    { label: '+30m', sec: 1800 },
                    { label: '+1h', sec: 3600 },
                  ].map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        onAdjustFocusTime(preset.sec);
                        setTimerEditorOpen(false);
                      }}
                      className="rounded-md border border-slate-200 bg-slate-50 py-1 font-mono text-xs font-medium text-slate-700 hover:border-[#0E4E7B] hover:text-[#0E4E7B] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>

                <form
                  onSubmit={handleAddCustom}
                  className="mt-3 space-y-2.5 border-t border-slate-100 pt-2.5 dark:border-slate-800"
                >
                  <div className="flex items-center gap-2">
                    <div className="flex flex-1 items-center gap-1">
                      <input
                        type="number"
                        min={0}
                        max={23}
                        value={hoursInput}
                        onChange={(e) => setHoursInput(e.target.value)}
                        placeholder="0"
                        aria-label="Hours"
                        className="w-full rounded-md border border-slate-300 bg-slate-50 px-2 py-1 text-center font-mono text-xs tabular-nums text-slate-900 focus:border-[#0E4E7B] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                      <span className="text-xs text-slate-500">h</span>
                    </div>
                    <div className="flex flex-1 items-center gap-1">
                      <input
                        type="number"
                        min={0}
                        max={1440}
                        value={minutesInput}
                        onChange={(e) => setMinutesInput(e.target.value)}
                        placeholder="25"
                        aria-label="Minutes"
                        className="w-full rounded-md border border-slate-300 bg-slate-50 px-2 py-1 text-center font-mono text-xs tabular-nums text-slate-900 focus:border-[#0E4E7B] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                      <span className="text-xs text-slate-500">m</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="submit"
                      className="rounded-md bg-[#0E4E7B] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#135D90]"
                    >
                      + Add Time
                    </button>
                    <button
                      type="button"
                      onClick={handleSetCustom}
                      className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                      Set Total
                    </button>
                  </div>
                </form>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onTogglePrivacyBlur}
            title={privacyBlur ? 'Show task titles & notes' : 'Blur sensitive tasks & notes'}
            aria-label={privacyBlur ? 'Disable screen privacy blur' : 'Enable screen privacy blur'}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              privacyBlur
                ? 'border-[#0E4E7B] bg-sky-50 text-[#0E4E7B] dark:bg-sky-950/50 dark:text-sky-300'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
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
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden md:inline">Lock</span>
            </button>
          )}

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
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
