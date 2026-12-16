import { Droplets, Minus, Plus } from 'lucide-react';
import { DailyWaterEntry } from '../types/tracker';

interface WaterTrackerCardProps {
  todayKey: string;
  waterEntry?: DailyWaterEntry;
  onUpdateWater: (dateKey: string, glasses: number, goal: number) => void;
}

export function WaterTrackerCard({
  todayKey,
  waterEntry,
  onUpdateWater,
}: WaterTrackerCardProps) {
  const glasses = waterEntry?.glasses ?? 0;
  const goal = waterEntry?.goal ?? 8;
  const pct = Math.min(100, Math.round((glasses / Math.max(1, goal)) * 100));

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Droplets className="h-4 w-4 text-[#0E4E7B]" aria-hidden="true" />
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
            Daily Hydration
          </h2>
        </div>

        <select
          aria-label="Daily water goal in glasses"
          value={goal}
          onChange={(e) => onUpdateWater(todayKey, glasses, Number(e.target.value))}
          className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-xs tabular-nums text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
        >
          <option value={6}>Goal: 6</option>
          <option value={8}>Goal: 8</option>
          <option value={10}>Goal: 10</option>
          <option value={12}>Goal: 12</option>
        </select>
      </div>

      <div className="mt-3.5 flex items-center justify-between gap-3">
        <div>
          <span className="font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-slate-50">
            {glasses}
          </span>
          <span className="ml-1 font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
            / {goal} glasses
          </span>
        </div>

        <div className="inline-flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onUpdateWater(todayKey, Math.max(0, glasses - 1), goal)}
            disabled={glasses <= 0}
            aria-label="Remove one glass of water"
            className="rounded-lg border border-slate-200 bg-slate-50 p-1.5 text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onUpdateWater(todayKey, glasses + 1, goal)}
            aria-label="Add one glass of water"
            className="inline-flex items-center gap-1 rounded-lg bg-[#0E4E7B] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#135D90] active:scale-[0.98]"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>1 Glass</span>
          </button>
        </div>
      </div>

      <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
        <div
          style={{ width: `${pct}%` }}
          className="h-full bg-[#0E4E7B] transition-all duration-300"
        />
      </div>
    </section>
  );
}
