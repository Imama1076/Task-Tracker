import { ChangeEvent, FormEvent, useRef, useState } from 'react';
import {
  CheckCircle2,
  Coffee,
  Download,
  Lock,
  Moon,
  RotateCcw,
  ShieldCheck,
  Sun,
  Trash2,
  Unlock,
  Upload,
} from 'lucide-react';
import { AppState } from '../types/tracker';
import { getLocalDateKey } from '../utils/date';
import {
  generateSaltHex,
  hashPasscode,
  MAX_IMPORT_BYTES,
  normalizeImportedState,
} from '../utils/storage';
import { ConfirmDialog } from './ConfirmDialog';

interface BackupSettingsViewProps {
  state: AppState;
  onToggleTheme: (theme: 'light' | 'dark') => void;
  onUpdateSettings: (updates: Partial<AppState['settings']>) => void;
  onResetTodayRecurring: () => void;
  onArchiveCompletedOneOffs: () => void;
  onImportState: (nextState: AppState) => void;
  onResetAllData: () => void;
}

export function BackupSettingsView({
  state,
  onToggleTheme,
  onUpdateSettings,
  onResetTodayRecurring,
  onArchiveCompletedOneOffs,
  onImportState,
  onResetAllData,
}: BackupSettingsViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [pasteJson, setPasteJson] = useState('');
  const [importStatus, setImportStatus] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const [newPasscode, setNewPasscode] = useState('');
  const [passcodeMessage, setPasscodeMessage] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const [confirmAction, setConfirmAction] = useState<
    null | 'reset-recurring' | 'clear-oneoffs' | 'reset-all'
  >(null);

  const hasPasscode = Boolean(state.settings.passcodeHash && state.settings.passcodeSalt);

  const handleDownloadBackup = () => {
    // Strip local device passcode hash/salt from portable JSON export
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
    link.download = `tasksession-backup-${getLocalDateKey()}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const processImportedJson = (rawText: string) => {
    if (new Blob([rawText]).size > MAX_IMPORT_BYTES) {
      setImportStatus({
        type: 'error',
        message: 'Backup exceeds the 5 MB safety limit.',
      });
      return;
    }
    try {
      const parsed = JSON.parse(rawText);
      const normalized = normalizeImportedState(parsed);
      // Preserve current device passcode settings
      onImportState({
        ...normalized,
        settings: {
          ...normalized.settings,
          passcodeHash: state.settings.passcodeHash,
          passcodeSalt: state.settings.passcodeSalt,
        },
      });
      setImportStatus({
        type: 'success',
        message: 'Backup restored successfully. All tasks, goals, notes, and history are updated.',
      });
      setPasteJson('');
    } catch (err) {
      setImportStatus({
        type: 'error',
        message:
          err instanceof Error ? err.message : 'Could not parse JSON backup. Please verify the file.',
      });
    }
  };

  const handleFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_IMPORT_BYTES) {
      setImportStatus({
        type: 'error',
        message: 'Backup file exceeds the 5 MB safety limit.',
      });
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        processImportedJson(reader.result);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handlePasteImport = (e: FormEvent) => {
    e.preventDefault();
    if (!pasteJson.trim()) {
      setImportStatus({ type: 'error', message: 'Paste JSON backup data first.' });
      return;
    }
    processImportedJson(pasteJson);
  };

  const handleSetPasscode = async (e: FormEvent) => {
    e.preventDefault();
    if (newPasscode.trim().length < 4) {
      setPasscodeMessage({
        type: 'error',
        message: 'Passcode must be at least 4 characters long.',
      });
      return;
    }
    try {
      const salt = generateSaltHex();
      const hash = await hashPasscode(newPasscode.trim(), salt);
      onUpdateSettings({ passcodeHash: hash, passcodeSalt: salt });
      setNewPasscode('');
      setPasscodeMessage({
        type: 'success',
        message: 'Device passcode lock enabled (stored as a salted SHA-256 hash locally).',
      });
    } catch {
      setPasscodeMessage({
        type: 'error',
        message: 'Browser crypto unavailable over this connection.',
      });
    }
  };

  const handleRemovePasscode = () => {
    onUpdateSettings({ passcodeHash: undefined, passcodeSalt: undefined });
    setPasscodeMessage({
      type: 'success',
      message: 'Device passcode lock removed.',
    });
  };

  const completedOneOffCount = state.oneOffTasks.filter(
    (t) => !t.archived && t.status !== 'active'
  ).length;

  return (
    <div className="space-y-7">
      <section className="rounded-2xl border border-[#0E4E7B]/25 bg-gradient-to-r from-[#0A3A5C] via-[#0E4E7B] to-[#1C6CA1] px-6 py-5 text-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-bold tracking-tight text-white">
              Backup, Privacy &amp; Settings
            </h2>
            <p className="mt-0.5 text-xs text-sky-100/85">
              Manage appearance, break intervals, device lock, and backups.
            </p>
          </div>
          <button
            type="button"
            onClick={handleDownloadBackup}
            className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-xs font-semibold text-[#0E4E7B] transition-colors hover:bg-[#EBF3F9] whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Export JSON Backup</span>
          </button>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
        <section className="space-y-5">
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            Appearance &amp; Workflow Rules
          </h3>

          <div className="flex items-center justify-between gap-4 border-t border-slate-100 pt-4 dark:border-slate-800">
            <div>
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">Color theme</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Switch workspace canvas between daylight and dark mode.
              </p>
            </div>
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-1 dark:border-slate-700 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => onToggleTheme('light')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  state.settings.theme === 'light'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
                }`}
              >
                <Sun className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Light</span>
              </button>
              <button
                type="button"
                onClick={() => onToggleTheme('dark')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  state.settings.theme === 'dark'
                    ? 'bg-slate-900 text-slate-100 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
                }`}
              >
                <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Dark</span>
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between gap-4 border-t border-slate-100 pt-4 dark:border-slate-800">
            <div>
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                Auto-archive finished one-off tasks on new day
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Completed, alternative, and justified one-offs from earlier days move cleanly to History.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={state.settings.autoArchiveCompletedOneOffs}
              onClick={() =>
                onUpdateSettings({
                  autoArchiveCompletedOneOffs: !state.settings.autoArchiveCompletedOneOffs,
                })
              }
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                state.settings.autoArchiveCompletedOneOffs
                  ? 'bg-[#0E4E7B]'
                  : 'bg-slate-300 dark:bg-slate-700'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                  state.settings.autoArchiveCompletedOneOffs ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <div className="flex items-center justify-between gap-4 border-t border-slate-100 pt-4 dark:border-slate-800">
            <div>
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                Auto-adjust lower tasks when High-Priority Client Work is added
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Automatically marks active Low/Medium tasks as client-deferred when urgent client work starts.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={state.settings.autoAdjustForClientPriority}
              onClick={() =>
                onUpdateSettings({
                  autoAdjustForClientPriority: !state.settings.autoAdjustForClientPriority,
                })
              }
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                state.settings.autoAdjustForClientPriority
                  ? 'bg-[#0E4E7B]'
                  : 'bg-slate-300 dark:bg-slate-700'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                  state.settings.autoAdjustForClientPriority ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <div className="space-y-3 border-t border-slate-100 pt-4 dark:border-slate-800">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  Mandatory daily goal check-in
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Prompts you when tasks finish, at end of day, and on the next day if active goals were not logged.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={state.settings.goalCheckInEnabled}
                onClick={() =>
                  onUpdateSettings({
                    goalCheckInEnabled: !state.settings.goalCheckInEnabled,
                  })
                }
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                  state.settings.goalCheckInEnabled
                    ? 'bg-[#0E4E7B]'
                    : 'bg-slate-300 dark:bg-slate-700'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                    state.settings.goalCheckInEnabled ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {state.settings.goalCheckInEnabled && (
              <div className="flex items-center justify-between gap-4 pl-1">
                <label
                  htmlFor="goal-checkin-hour"
                  className="text-xs font-medium text-slate-600 dark:text-slate-300"
                >
                  End-of-day reminder time
                </label>
                <select
                  id="goal-checkin-hour"
                  value={state.settings.goalCheckInReminderHour}
                  onChange={(e) =>
                    onUpdateSettings({ goalCheckInReminderHour: Number(e.target.value) })
                  }
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  <option value={16}>4:00 PM</option>
                  <option value={17}>5:00 PM</option>
                  <option value={18}>6:00 PM</option>
                  <option value={19}>7:00 PM</option>
                  <option value={20}>8:00 PM</option>
                  <option value={21}>9:00 PM</option>
                  <option value={22}>10:00 PM</option>
                </select>
              </div>
            )}
          </div>

          <div className="flex items-center justify-between gap-4 border-t border-slate-100 pt-4 dark:border-slate-800">
            <div>
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                Minimum reflection length
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Applies to alternative activity descriptions and justifications.
              </p>
            </div>
            <select
              aria-label="Minimum justification character length"
              value={state.settings.minJustificationLength}
              onChange={(e) =>
                onUpdateSettings({ minJustificationLength: Number(e.target.value) })
              }
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            >
              <option value={5}>5 chars</option>
              <option value={8}>8 chars</option>
              <option value={15}>15 chars</option>
              <option value={25}>25 chars</option>
            </select>
          </div>

          {/* Adjustable Focus & Break Timer */}
          <div className="space-y-3 border-t border-slate-100 pt-4 dark:border-slate-800">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <Coffee className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                <div>
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    Adjustable Break Reminders
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Show a gentle break countdown reminder after each focus block (never forces a pause unless enabled below).
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={state.settings.breakEnabled}
                onClick={() =>
                  onUpdateSettings({ breakEnabled: !state.settings.breakEnabled })
                }
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                  state.settings.breakEnabled
                    ? 'bg-[#0E4E7B]'
                    : 'bg-slate-300 dark:bg-slate-700'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                    state.settings.breakEnabled ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {state.settings.breakEnabled && (
              <div className="grid grid-cols-1 gap-3 rounded-lg border border-slate-100 bg-slate-50/80 p-3 sm:grid-cols-4 dark:border-slate-800 dark:bg-slate-950/50">
                <div>
                  <label
                    htmlFor="settings-work-interval"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Remind every (min)
                  </label>
                  <input
                    id="settings-work-interval"
                    type="number"
                    min={1}
                    max={240}
                    value={state.settings.workIntervalMinutes}
                    onChange={(e) =>
                      onUpdateSettings({
                        workIntervalMinutes: Math.max(
                          1,
                          Math.min(240, Math.round(Number(e.target.value) || 1))
                        ),
                      })
                    }
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs tabular-nums text-slate-900 focus:border-[#0E4E7B] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label
                    htmlFor="settings-break-duration"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Break length (min)
                  </label>
                  <input
                    id="settings-break-duration"
                    type="number"
                    min={1}
                    max={120}
                    value={state.settings.breakDurationMinutes}
                    onChange={(e) =>
                      onUpdateSettings({
                        breakDurationMinutes: Math.max(
                          1,
                          Math.min(120, Math.round(Number(e.target.value) || 1))
                        ),
                      })
                    }
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs tabular-nums text-slate-900 focus:border-[#0E4E7B] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>

                <div className="flex flex-col justify-between">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Break mode
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={state.settings.breakAutoPause}
                    onClick={() =>
                      onUpdateSettings({
                        breakAutoPause: !state.settings.breakAutoPause,
                      })
                    }
                    className={`mt-1 inline-flex items-center justify-between rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                      state.settings.breakAutoPause
                        ? 'border-[#0E4E7B] bg-[#0E4E7B] text-white'
                        : 'border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                    }`}
                  >
                    <span>{state.settings.breakAutoPause ? 'Auto-pause' : 'Optional'}</span>
                  </button>
                </div>

                <div className="flex flex-col justify-between">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Auto-resume work
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={state.settings.autoResumeAfterBreak}
                    onClick={() =>
                      onUpdateSettings({
                        autoResumeAfterBreak: !state.settings.autoResumeAfterBreak,
                      })
                    }
                    className={`mt-1 inline-flex items-center justify-between rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                      state.settings.autoResumeAfterBreak
                        ? 'border-[#0E4E7B] bg-[#0E4E7B] text-white'
                        : 'border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                    }`}
                  >
                    <span>{state.settings.autoResumeAfterBreak ? 'Enabled' : 'Manual'}</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Device Passcode Lock */}
          <div className="space-y-3 border-t border-slate-100 pt-4 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#0E4E7B]" aria-hidden="true" />
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                Device Passcode Lock (Optional)
              </p>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Protect tasks on shared computers. Stored locally as a salted SHA-256 hash; never uploaded anywhere.
            </p>

            {hasPasscode ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <Lock className="h-3.5 w-3.5" />
                  Passcode lock active on this device
                </span>
                <button
                  type="button"
                  onClick={handleRemovePasscode}
                  className="inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <Unlock className="h-3 w-3" />
                  Remove Lock
                </button>
              </div>
            ) : (
              <form onSubmit={handleSetPasscode} className="flex items-center gap-2">
                <input
                  type="password"
                  value={newPasscode}
                  onChange={(e) => {
                    setNewPasscode(e.target.value);
                    if (passcodeMessage) setPasscodeMessage(null);
                  }}
                  placeholder="Set 4+ char device passcode"
                  className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-slate-700"
                >
                  Enable Lock
                </button>
              </form>
            )}
            {passcodeMessage && (
              <p
                className={`text-xs ${
                  passcodeMessage.type === 'success'
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-red-600 dark:text-red-400'
                }`}
              >
                {passcodeMessage.message}
              </p>
            )}
          </div>

          <div className="space-y-3 border-t border-slate-100 pt-4 dark:border-slate-800">
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Manual Checklist Controls
            </p>
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmAction('reset-recurring')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Reset Today&apos;s Recurring Tasks</span>
              </button>

              {completedOneOffCount > 0 && (
                <button
                  type="button"
                  onClick={() => setConfirmAction('clear-oneoffs')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <span>Archive Finished One-Offs ({completedOneOffCount})</span>
                </button>
              )}
            </div>
          </div>
        </section>

        {/* JSON Restore */}
        <section className="space-y-5 border-t border-slate-200/80 pt-6 lg:border-t-0 lg:border-l lg:pl-8 lg:pt-0 dark:border-slate-800">
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            Restore from JSON Backup
          </h3>

          <div className="flex flex-wrap items-center gap-3 border-t border-slate-200/70 pt-4 dark:border-slate-800">
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleFileUpload}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-lg bg-[#0E4E7B] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#135D90]"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Import JSON File</span>
            </button>
          </div>

          <form onSubmit={handlePasteImport} className="space-y-2.5">
            <label
              htmlFor="paste-json-backup"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Or paste exported JSON directly (max 5 MB)
            </label>
            <textarea
              id="paste-json-backup"
              rows={4}
              value={pasteJson}
              onChange={(e) => {
                setPasteJson(e.target.value);
                if (importStatus) setImportStatus(null);
              }}
              placeholder='{"version": 2, "recurringTasks": [...], ...}'
              className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-800 focus:border-[#0E4E7B] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
            />
            <button
              type="submit"
              className="rounded-lg border border-slate-200 bg-slate-100 px-3.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              Restore from Pasted JSON
            </button>
          </form>

          {importStatus && (
            <div
              className={`flex items-start gap-2 rounded-lg border px-3 py-2.5 text-xs ${
                importStatus.type === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300'
                  : 'border-red-200 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300'
              }`}
            >
              {importStatus.type === 'success' && (
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              )}
              <span>{importStatus.message}</span>
            </div>
          )}

          <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-red-700 dark:text-red-400">
                  Reset all local data
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Clears all tasks, weekly goals, overrides, notes, and history from this browser.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setConfirmAction('reset-all')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-700"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Reset All Data</span>
              </button>
            </div>
          </div>
        </section>
      </div>

      <ConfirmDialog
        open={confirmAction === 'reset-recurring'}
        title="Reset today's recurring tasks?"
        description="All recurring daily checklist items will be marked active again for today."
        confirmLabel="Reset Recurring Tasks"
        variant="primary"
        onConfirm={() => {
          onResetTodayRecurring();
          setConfirmAction(null);
        }}
        onCancel={() => setConfirmAction(null)}
      />

      <ConfirmDialog
        open={confirmAction === 'clear-oneoffs'}
        title="Archive finished one-off tasks?"
        description="Finished one-off tasks will be moved out of your active list while remaining in your history logs."
        confirmLabel="Archive Finished"
        variant="primary"
        onConfirm={() => {
          onArchiveCompletedOneOffs();
          setConfirmAction(null);
        }}
        onCancel={() => setConfirmAction(null)}
      />

      <ConfirmDialog
        open={confirmAction === 'reset-all'}
        title="Erase all TaskSession data?"
        description="This permanently clears all tasks, weekly goals, overrides, notes, and history from localStorage."
        confirmLabel="Erase Everything"
        variant="danger"
        onConfirm={() => {
          onResetAllData();
          setConfirmAction(null);
        }}
        onCancel={() => setConfirmAction(null)}
      />
    </div>
  );
}
