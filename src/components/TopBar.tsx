import { FormEvent, useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  Clock,
  Coffee,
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
  breakEnabled: boolean;
  breakAutoPause: boolean;
  workIntervalMinutes: number;
  breakDurationMinutes: number;
  autoResumeAfterBreak: boolean;
  cycleFocusSeconds: number;
  isBreakActive: boolean;
  onUpdateBreakSettings: (updates: {
    breakEnabled?: boolean;
    breakAutoPause?: boolean;
    workIntervalMinutes?: number;
    breakDurationMinutes?: number;
    autoResumeAfterBreak?: boolean;
  }) => void;
  onStartBreakNow: () => void;
  onTogglePrivacyBlur: () => void;
  onLockWorkspace: () => void;
  onToggleTimer: () => void;
  onResetTimer: () => void;
  onAdjustFocusTime: (deltaSeconds: number) => void;
  onSetFocusTime: (totalSeconds: number) => void;
  onToggleTheme: () => void;
  onOpenMobileMenu: () => void;
  onSelectTab?: (tab: WorkspaceTab) => void;
}

const TAB_TITLES: Record<WorkspaceTab, string> = {
  dashboard: 'Dashboard',
  tasks: 'Daily Tasks',
  calendar: 'Calendar',
  weekly: 'Goals',
  schedule: 'Day Overrides',
  history: 'Reports',
  notes: 'Notes',
  backup: 'Settings',
};

const HEADER_TABS: { id: WorkspaceTab; label: string }[] = [
  { id: 'dashboard', label: 'Summary' },
  { id: 'tasks', label: 'Daily Tasks' },
  { id: 'calendar', label: 'Calendar' },
  { id: 'weekly', label: 'Goals' },
  { id: 'schedule', label: 'Overrides' },
  { id: 'history', label: 'Reports' },
  { id: 'notes', label: 'Notes' },
];

function formatCountdownShort(totalSeconds: number): string {
  const clamped = Math.max(0, totalSeconds);
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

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
  breakEnabled,
  breakAutoPause,
  workIntervalMinutes,
  breakDurationMinutes,
  autoResumeAfterBreak,
  cycleFocusSeconds,
  isBreakActive,
  onUpdateBreakSettings,
  onStartBreakNow,
  onTogglePrivacyBlur,
  onLockWorkspace,
  onToggleTimer,
  onResetTimer,
  onAdjustFocusTime,
  onSetFocusTime,
  onToggleTheme,
  onOpenMobileMenu,
  onSelectTab,
}: TopBarProps) {
  const [popoverMode, setPopoverMode] = useState<'none' | 'time' | 'break'>('none');
  const [hoursInput, setHoursInput] = useState('');
  const [minutesInput, setMinutesInput] = useState('');
  const editorRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (popoverMode === 'none') return;
    const handleOutside = (e: MouseEvent) => {
      if (editorRef.current && !editorRef.current.contains(e.target as Node)) {
        setPopoverMode('none');
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPopoverMode('none');
    };
    window.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [popoverMode]);

  const handleAddCustom = (e: FormEvent) => {
    e.preventDefault();
    const hrs = Math.max(0, Math.min(24, Number(hoursInput) || 0));
    const mins = Math.max(0, Math.min(1440, Number(minutesInput) || 0));
    const delta = Math.round(hrs * 3600 + mins * 60);
    if (delta <= 0) return;
    onAdjustFocusTime(delta);
    setHoursInput('');
    setMinutesInput('');
    setPopoverMode('none');
  };

  const handleSetCustom = () => {
    if (hoursInput === '' && minutesInput === '') return;
    const hrs = Math.max(0, Math.min(24, Number(hoursInput) || 0));
    const mins = Math.max(0, Math.min(1440, Number(minutesInput) || 0));
    const total = Math.round(hrs * 3600 + mins * 60);
    onSetFocusTime(total);
    setHoursInput('');
    setMinutesInput('');
    setPopoverMode('none');
  };

  const workIntervalSeconds = Math.max(60, workIntervalMinutes * 60);
  const secondsUntilBreak = Math.max(0, workIntervalSeconds - cycleFocusSeconds);

  return (
    <header className="sticky top-0 z-30 border-b border-[#DFE1E6] bg-white/95 backdrop-blur-sm dark:border-[#2C333A] dark:bg-[#1D2125]/95">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 pt-3 pb-2 sm:px-6">
        {/* Left Zone: Mobile Trigger + Jira Breadcrumb & Title */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Open navigation menu"
            className="rounded-[4px] border border-[#DFE1E6] p-1.5 text-[#44546F] hover:bg-[#F1F2F4] lg:hidden dark:border-[#38414A] dark:text-[#9FADBC] dark:hover:bg-[#22272B]"
          >
            <Menu className="h-4 w-4" />
          </button>

          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[11px] text-[#626F86] dark:text-[#8C9BAB]">
              <span>Workspace</span>
              <span aria-hidden="true">/</span>
              <span className="truncate">{formatFullDate(todayKey)}</span>
            </div>
            <h1 className="font-display text-[18px] font-semibold leading-tight tracking-tight text-[#172B4D] dark:text-[#DEE4EA] whitespace-nowrap">
              {TAB_TITLES[activeTab]}
            </h1>
          </div>
        </div>

        {/* Right Zone: Live Animated Timer + Privacy + Theme */}
        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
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
                onClick={() => setPopoverMode((m) => (m === 'time' ? 'none' : 'time'))}
                aria-label="Add or edit timer time"
                aria-expanded={popoverMode === 'time'}
                title="Add or set timing"
                className={`rounded-md p-1 transition-colors ${
                  popoverMode === 'time'
                    ? 'bg-[#0E4E7B] text-white'
                    : 'text-slate-500 hover:bg-slate-200/80 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-white'
                }`}
              >
                <Plus className="h-3 w-3" />
              </button>

              <button
                type="button"
                onClick={() => setPopoverMode((m) => (m === 'break' ? 'none' : 'break'))}
                aria-label="Adjustable break schedule"
                aria-expanded={popoverMode === 'break'}
                title={
                  breakEnabled
                    ? `Break every ${workIntervalMinutes}m for ${breakDurationMinutes}m`
                    : 'Breaks off — click to enable adjustable breaks'
                }
                className={`inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                  popoverMode === 'break'
                    ? 'bg-[#0E4E7B] text-white'
                    : breakEnabled
                    ? 'text-amber-700 hover:bg-amber-100/70 dark:text-amber-300 dark:hover:bg-amber-950/50'
                    : 'text-slate-400 hover:bg-slate-200/80 hover:text-slate-700 dark:hover:bg-slate-700 dark:hover:text-slate-200'
                }`}
              >
                <Coffee className="h-3 w-3" aria-hidden="true" />
                {breakEnabled && !isBreakActive && (timerRunning || cycleFocusSeconds > 0) && (
                  <span className="font-mono tabular-nums">
                    {formatCountdownShort(secondsUntilBreak)}
                  </span>
                )}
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

            {popoverMode === 'time' && (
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
                    onClick={() => setPopoverMode('none')}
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
                        setPopoverMode('none');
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

            {popoverMode === 'break' && (
              <div className="absolute right-0 top-full z-40 mt-2 w-80 rounded-xl border border-slate-200 bg-white p-4 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Coffee className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                    <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                      Adjustable Break Schedule
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPopoverMode('none')}
                    aria-label="Close break settings"
                    className="rounded p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="mt-3 flex items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-slate-950/60">
                  <div>
                    <p className="text-xs font-medium text-slate-800 dark:text-slate-200">
                      Break timer reminder
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Gentle reminder after each focus block
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={breakEnabled}
                    onClick={() => onUpdateBreakSettings({ breakEnabled: !breakEnabled })}
                    className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                      breakEnabled ? 'bg-[#0E4E7B]' : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                        breakEnabled ? 'translate-x-4' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-slate-950/60">
                  <div>
                    <p className="text-xs font-medium text-slate-800 dark:text-slate-200">
                      Auto-pause running timer
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {breakAutoPause ? 'Forces pause at break time' : 'Off — breaks are optional'}
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={breakAutoPause}
                    onClick={() => onUpdateBreakSettings({ breakAutoPause: !breakAutoPause })}
                    className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                      breakAutoPause ? 'bg-[#0E4E7B]' : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                        breakAutoPause ? 'translate-x-4' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                <div className="mt-3 space-y-3">
                  {/* Work Interval */}
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="topbar-work-interval"
                        className="text-xs font-medium text-slate-700 dark:text-slate-300"
                      >
                        Work before break (min)
                      </label>
                      <input
                        id="topbar-work-interval"
                        type="number"
                        min={1}
                        max={240}
                        value={workIntervalMinutes}
                        onChange={(e) => {
                          const val = Math.max(1, Math.min(240, Math.round(Number(e.target.value) || 1)));
                          onUpdateBreakSettings({ workIntervalMinutes: val });
                        }}
                        className="w-16 rounded-md border border-slate-300 bg-slate-50 px-2 py-1 text-center font-mono text-xs tabular-nums text-slate-900 focus:border-[#0E4E7B] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                    </div>
                    <div className="mt-1.5 grid grid-cols-4 gap-1.5">
                      {[15, 25, 45, 60].map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => onUpdateBreakSettings({ workIntervalMinutes: m })}
                          className={`rounded-md border py-1 font-mono text-[11px] font-medium transition-colors ${
                            workIntervalMinutes === m
                              ? 'border-[#0E4E7B] bg-[#0E4E7B] text-white'
                              : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-[#0E4E7B] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                          }`}
                        >
                          {m}m
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Break Duration */}
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="topbar-break-duration"
                        className="text-xs font-medium text-slate-700 dark:text-slate-300"
                      >
                        Break length (min)
                      </label>
                      <input
                        id="topbar-break-duration"
                        type="number"
                        min={1}
                        max={120}
                        value={breakDurationMinutes}
                        onChange={(e) => {
                          const val = Math.max(1, Math.min(120, Math.round(Number(e.target.value) || 1)));
                          onUpdateBreakSettings({ breakDurationMinutes: val });
                        }}
                        className="w-16 rounded-md border border-slate-300 bg-slate-50 px-2 py-1 text-center font-mono text-xs tabular-nums text-slate-900 focus:border-[#0E4E7B] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                    </div>
                    <div className="mt-1.5 grid grid-cols-4 gap-1.5">
                      {[5, 10, 15, 20].map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => onUpdateBreakSettings({ breakDurationMinutes: m })}
                          className={`rounded-md border py-1 font-mono text-[11px] font-medium transition-colors ${
                            breakDurationMinutes === m
                              ? 'border-[#0E4E7B] bg-[#0E4E7B] text-white'
                              : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-[#0E4E7B] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                          }`}
                        >
                          {m}m
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Auto-resume switch */}
                  <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5 dark:border-slate-800">
                    <span className="text-xs text-slate-600 dark:text-slate-300">
                      Auto-resume timer after break
                    </span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={autoResumeAfterBreak}
                      onClick={() =>
                        onUpdateBreakSettings({ autoResumeAfterBreak: !autoResumeAfterBreak })
                      }
                      className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                        autoResumeAfterBreak ? 'bg-[#0E4E7B]' : 'bg-slate-300 dark:bg-slate-700'
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                          autoResumeAfterBreak ? 'translate-x-4' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      onStartBreakNow();
                      setPopoverMode('none');
                    }}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-amber-500 px-3 py-2 text-xs font-bold text-[#06080D] transition-colors hover:bg-amber-400"
                  >
                    <Coffee className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Take {breakDurationMinutes}m Break Now</span>
                  </button>
                </div>
              </div>
            )}
          </div>

            <button
            type="button"
            onClick={onTogglePrivacyBlur}
            title={privacyBlur ? 'Show task titles & notes' : 'Blur sensitive tasks & notes'}
            aria-label={privacyBlur ? 'Disable screen privacy blur' : 'Enable screen privacy blur'}
            className={`inline-flex items-center gap-1.5 rounded-[4px] border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              privacyBlur
                ? 'border-[#0C66E4] bg-[#E9F2FF] text-[#0C66E4] dark:border-[#579DFF] dark:bg-[#1C2B41] dark:text-[#579DFF]'
                : 'border-[#DFE1E6] bg-white text-[#44546F] hover:bg-[#F1F2F4] hover:text-[#172B4D] dark:border-[#38414A] dark:bg-[#22272B] dark:text-[#9FADBC] dark:hover:bg-[#2C333A] dark:hover:text-[#DEE4EA]'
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
              className="inline-flex items-center gap-1 rounded-[4px] border border-[#DFE1E6] bg-white px-2.5 py-1.5 text-xs font-medium text-[#44546F] transition-colors hover:bg-[#F1F2F4] hover:text-[#172B4D] dark:border-[#38414A] dark:bg-[#22272B] dark:text-[#9FADBC] dark:hover:bg-[#2C333A] dark:hover:text-[#DEE4EA] whitespace-nowrap shrink-0"
            >
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden md:inline">Lock</span>
            </button>
          )}

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="inline-flex items-center gap-1.5 rounded-[4px] border border-[#DFE1E6] bg-white px-2.5 py-1.5 text-xs font-medium text-[#44546F] transition-colors hover:bg-[#F1F2F4] hover:text-[#172B4D] dark:border-[#38414A] dark:bg-[#22272B] dark:text-[#9FADBC] dark:hover:bg-[#2C333A] dark:hover:text-[#DEE4EA] whitespace-nowrap shrink-0"
          >
            {theme === 'dark' ? (
              <>
                <Sun className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                <span className="hidden sm:inline">Light</span>
              </>
            ) : (
              <>
                <Moon className="h-3.5 w-3.5 text-[#44546F]" aria-hidden="true" />
                <span className="hidden sm:inline">Dark</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Jira-style Horizontal Underlined View Tabs */}
      {onSelectTab && (
        <nav
          aria-label="Workspace tabs"
          className="flex items-center gap-1 overflow-x-auto px-4 sm:px-6"
        >
          {HEADER_TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectTab(tab.id)}
                className={`relative whitespace-nowrap shrink-0 px-2.5 py-2 text-[13px] transition-colors ${
                  isActive
                    ? 'font-semibold text-[#0C66E4] dark:text-[#579DFF]'
                    : 'font-medium text-[#44546F] hover:text-[#172B4D] dark:text-[#9FADBC] dark:hover:text-[#DEE4EA]'
                }`}
              >
                {tab.label}
                {isActive && (
                  <motion.span
                    layoutId="topbar-tab-underline"
                    transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                    className="absolute inset-x-1 bottom-0 h-[2px] rounded-t-full bg-[#0C66E4] dark:bg-[#579DFF]"
                  />
                )}
              </button>
            );
          })}
        </nav>
      )}
    </header>
  );
}
