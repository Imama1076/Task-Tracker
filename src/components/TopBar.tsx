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

export interface WeeklyDayTimeEntry {
  dateKey: string;
  label: string;
  seconds: number;
  isToday: boolean;
}

interface TopBarProps {
  activeTab: WorkspaceTab;
  todayKey: string;
  theme: 'light' | 'dark';
  focusSeconds: number;
  weeklyFocusSeconds: number;
  weekRangeLabel: string;
  weeklyDayBreakdown: WeeklyDayTimeEntry[];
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
}

const TAB_TITLES: Record<WorkspaceTab, string> = {
  dashboard: 'Dashboard',
  tasks: 'Daily Tasks',
  calendar: 'Calendar',
  weekly: 'Goals',
  schedule: 'Day Overrides',
  history: 'Work History',
  notes: 'Daily Notes',
  backup: 'Backup & Settings',
};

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
  weeklyFocusSeconds,
  weekRangeLabel,
  weeklyDayBreakdown,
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
}: TopBarProps) {
  const [popoverMode, setPopoverMode] = useState<'none' | 'time' | 'break' | 'week'>('none');
  const [hoursInput, setHoursInput] = useState('');
  const [minutesInput, setMinutesInput] = useState('');
  const editorRef = useRef<HTMLDivElement | null>(null);
  const weekPopoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (popoverMode === 'none') return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      const inEditor = editorRef.current?.contains(target);
      const inWeek = weekPopoverRef.current?.contains(target);
      if (!inEditor && !inWeek) {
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
    <header className="sticky top-0 z-30 border-b border-[#DCE5EE] bg-white/95 backdrop-blur-sm dark:border-[#1E2E3F] dark:bg-[#17212B]/95">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Open navigation menu"
            className="rounded-lg border border-[#DCE5EE] p-1.5 text-[#3B526B] hover:bg-[#EBF3F9] lg:hidden dark:border-[#2A3B4E] dark:text-[#A3B8CC] dark:hover:bg-[#1F2E3D]"
          >
            <Menu className="h-4 w-4" />
          </button>

          <div className="min-w-0">
            <h1 className="text-[18px] font-bold leading-tight tracking-tight text-[#12263A] dark:text-[#E6EDF5] whitespace-nowrap">
              {TAB_TITLES[activeTab]}
            </h1>
            <p className="truncate text-[11px] text-[#60758B] dark:text-[#8CA3B8]">
              {formatFullDate(todayKey)}
            </p>
          </div>
        </div>

        {/* Right Zone: Weekly Timer + Live Daily Timer + Privacy + Theme */}
        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {/* Weekly cumulative timer pill */}
          <div ref={weekPopoverRef} className="relative">
            <button
              type="button"
              onClick={() => setPopoverMode((m) => (m === 'week' ? 'none' : 'week'))}
              aria-expanded={popoverMode === 'week'}
              title={`Total tracked this week (${weekRangeLabel})`}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs transition-colors whitespace-nowrap ${
                popoverMode === 'week'
                  ? 'border-[#0E4E7B] bg-[#0E4E7B] text-white'
                  : 'border-[#DCE5EE] bg-[#F5F8FB] text-[#12263A] hover:border-[#0E4E7B]/40 hover:bg-[#EBF3F9] dark:border-[#2A3B4E] dark:bg-[#141E28] dark:text-[#E6EDF5] dark:hover:border-[#4BA3D9]/50'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                  timerRunning
                    ? popoverMode === 'week'
                      ? 'bg-emerald-300 animate-pulse'
                      : 'bg-[#2E7D60] animate-pulse'
                    : popoverMode === 'week'
                    ? 'bg-white/70'
                    : 'bg-[#0E4E7B]/70 dark:bg-[#66B2E2]'
                }`}
                aria-hidden="true"
              />
              <span
                className={`hidden text-[11px] font-medium sm:inline ${
                  popoverMode === 'week'
                    ? 'text-sky-100'
                    : 'text-[#60758B] dark:text-[#8CA3B8]'
                }`}
              >
                Week
              </span>
              <span className="font-semibold tabular-nums">
                {formatFocusDuration(weeklyFocusSeconds)}
              </span>
            </button>

            {popoverMode === 'week' && (
              <div className="absolute right-0 top-full z-40 mt-2 w-72 rounded-xl border border-[#DCE5EE] bg-white p-4 shadow-xl dark:border-[#2A3B4E] dark:bg-[#1B2632]">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-[#0E4E7B] dark:text-[#66B2E2]">
                      This Week Timer
                    </p>
                    <p className="text-[11px] text-[#60758B] dark:text-[#8CA3B8]">
                      {weekRangeLabel}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPopoverMode('none')}
                    aria-label="Close weekly timer breakdown"
                    className="rounded p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="mt-3 rounded-lg bg-[#F5F8FB] px-3 py-2.5 text-center dark:bg-[#141E28]">
                  <p className="text-2xl font-bold tabular-nums text-[#12263A] dark:text-white">
                    {formatFocusDuration(weeklyFocusSeconds)}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#60758B] dark:text-[#8CA3B8]">
                    Total focus time spent this week
                  </p>
                </div>

                <ul className="mt-3 space-y-2">
                  {(() => {
                    const maxSec = Math.max(
                      1800,
                      ...weeklyDayBreakdown.map((d) => d.seconds)
                    );
                    return weeklyDayBreakdown.map((d) => {
                      const pct =
                        d.seconds > 0
                          ? Math.max(6, Math.round((d.seconds / maxSec) * 100))
                          : 0;
                      return (
                        <li
                          key={d.dateKey}
                          className="flex items-center gap-2 text-xs"
                        >
                          <span
                            className={`w-8 shrink-0 font-semibold ${
                              d.isToday
                                ? 'text-[#0E4E7B] dark:text-[#66B2E2]'
                                : 'text-[#60758B] dark:text-[#98AFC4]'
                            }`}
                          >
                            {d.label}
                          </span>
                          <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#EDF2F7] dark:bg-[#243445]">
                            <div
                              style={{ width: `${pct}%` }}
                              className={`h-full rounded-full ${
                                d.isToday
                                  ? 'bg-[#0E4E7B] dark:bg-[#5BA8D8]'
                                  : 'bg-[#2E7D60] dark:bg-[#4FA886]'
                              }`}
                            />
                          </div>
                          <span className="w-16 shrink-0 text-right text-[11px] font-medium tabular-nums text-[#12263A] dark:text-[#E6EDF5]">
                            {d.seconds > 0 ? formatFocusDuration(d.seconds) : '—'}
                          </span>
                        </li>
                      );
                    });
                  })()}
                </ul>
              </div>
            )}
          </div>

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
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#0E4E7B] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#135D90]"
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
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              privacyBlur
                ? 'border-[#0E4E7B] bg-[#EBF3F9] text-[#0E4E7B] dark:border-[#4BA3D9] dark:bg-[#193A56] dark:text-[#7EC4EE]'
                : 'border-[#DCE5EE] bg-white text-[#3B526B] hover:bg-[#EBF3F9]/70 hover:text-[#12263A] dark:border-[#2A3B4E] dark:bg-[#1E2B38] dark:text-[#A3B8CC] dark:hover:bg-[#243445] dark:hover:text-[#E6EDF5]'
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
              className="inline-flex items-center gap-1 rounded-lg border border-[#DCE5EE] bg-white px-2.5 py-1.5 text-xs font-medium text-[#3B526B] transition-colors hover:bg-[#EBF3F9]/70 hover:text-[#12263A] dark:border-[#2A3B4E] dark:bg-[#1E2B38] dark:text-[#A3B8CC] dark:hover:bg-[#243445] dark:hover:text-[#E6EDF5] whitespace-nowrap shrink-0"
            >
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden md:inline">Lock</span>
            </button>
          )}

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCE5EE] bg-white px-2.5 py-1.5 text-xs font-medium text-[#3B526B] transition-colors hover:bg-[#EBF3F9]/70 hover:text-[#12263A] dark:border-[#2A3B4E] dark:bg-[#1E2B38] dark:text-[#A3B8CC] dark:hover:bg-[#243445] dark:hover:text-[#E6EDF5] whitespace-nowrap shrink-0"
          >
            {theme === 'dark' ? (
              <>
                <Sun className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                <span className="hidden sm:inline">Light</span>
              </>
            ) : (
              <>
                <Moon className="h-3.5 w-3.5 text-[#3B526B]" aria-hidden="true" />
                <span className="hidden sm:inline">Dark</span>
              </>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
