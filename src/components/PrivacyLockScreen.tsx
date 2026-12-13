import { FormEvent, useState } from 'react';
import { Lock, ShieldCheck } from 'lucide-react';
import { hashPasscode } from '../utils/storage';

interface PrivacyLockScreenProps {
  passcodeHash: string;
  passcodeSalt: string;
  onUnlock: () => void;
  onForgotResetAll: () => void;
}

export function PrivacyLockScreen({
  passcodeHash,
  passcodeSalt,
  onUnlock,
  onForgotResetAll,
}: PrivacyLockScreenProps) {
  const [passcode, setPasscode] = useState('');
  const [error, setError] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!passcode.trim()) {
      setError('Enter your device passcode.');
      return;
    }
    try {
      const candidateHash = await hashPasscode(passcode, passcodeSalt);
      if (candidateHash === passcodeHash) {
        setError('');
        setPasscode('');
        onUnlock();
      } else {
        setError('Incorrect passcode. Please try again.');
      }
    } catch {
      setError('Unable to verify passcode in this browser context.');
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#06183A] px-4 py-12 text-slate-100">
      <div className="w-full max-w-sm rounded-2xl border border-slate-800 bg-slate-900 p-7 shadow-2xl">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0D8EFF] text-white">
            <Lock className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h1 className="font-display text-lg font-bold text-white">TaskSession Locked</h1>
            <p className="text-xs text-slate-400">Local browser privacy lock enabled</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label
              htmlFor="unlock-passcode"
              className="block text-xs font-medium text-slate-300"
            >
              Passcode
            </label>
            <input
              id="unlock-passcode"
              type="password"
              autoFocus
              value={passcode}
              onChange={(e) => {
                setPasscode(e.target.value);
                if (error) setError('');
              }}
              placeholder="Enter passcode"
              className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-[#0D8EFF] focus:outline-none focus:ring-2 focus:ring-sky-500/20"
            />
            {error && <p className="mt-1.5 text-xs text-red-400">{error}</p>}
          </div>

          <button
            type="submit"
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#0D8EFF] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0A7AE0]"
          >
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            <span>Unlock Workspace</span>
          </button>
        </form>

        <div className="mt-6 border-t border-slate-800 pt-4 text-center">
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="text-xs text-slate-400 hover:text-slate-200 underline underline-offset-4"
            >
              Forgot passcode? Reset local data
            </button>
          ) : (
            <div className="space-y-2">
              <p className="text-xs text-red-300">
                Resetting clears all tasks, notes, and history stored in this browser.
              </p>
              <div className="flex items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="rounded-md border border-slate-700 px-3 py-1 text-xs text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={onForgotResetAll}
                  className="rounded-md bg-red-600 px-3 py-1 text-xs font-semibold text-white hover:bg-red-700"
                >
                  Confirm Reset
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
