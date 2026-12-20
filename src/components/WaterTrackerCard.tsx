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
    <section aria-label="Daily Hydration" className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Droplets className="h-4 w-4 text-[#0E4E7B] dark:text-sky-400" aria-hidden="true" />
          <h2 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
            Daily Hydration
          </h2>
        </div>

        <select
          aria-label="Daily water goal in glasses"
          value={goal}
          onChange={(e) => onUpdateWater(todayKey, glasses, Number(e.target.value))}
          className="rounded-md border border-slate-200 bg-white px-2 py-0.5 font-mono text-xs tabular-nums text-slate-700 focus:border-[#0E4E7B] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
        >
          <option value={6}>Goal: 6</option>
          <option value={8}>Goal: 8</option>
          <option value={10}>Goal: 10</option>
          <option value={12}>Goal: 12</option>
        </select>
      </div>

      <div className="flex items-end justify-between gap-3">
        <div>
          <span className="font-mono text-3xl font-bold tabular-nums text-slate-900 dark:text-slate-50">
            {glasses}
          </span>
          <span className="ml-1.5 font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
            / {goal} glasses
          </span>
        </div>
        <span className="font-mono text-xs font-semibold tabular-nums text-[#0E4E7B] dark:text-sky-400">
          {pct}%
        </span>
      </div>

      {/* Interactive Glass Step Segments */}
      <div className="flex items-center gap-1.5" role="group" aria-label="Glasses consumed">
        {Array.from({ length: goal }, (_, i) => {
          const filled = i < glasses;
          return (
            <button
              key={i}
              type="button"
              onClick={() => onUpdateWater(todayKey, filled && i === glasses - 1 ? i : i + 1, goal)}
              aria-label={`Set water count to ${i + 1} ${i === 0 ? 'glass' : 'glasses'}`}
              className={`h-2.5 flex-1 rounded-full transition-colors ${
                filled
                  ? 'bg-[#0E4E7B] hover:bg-[#135D90] dark:bg-sky-400 dark:hover:bg-sky-300'
                  : 'bg-slate-200/80 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700'
              }`}
            />
          );
        })}
      </div>

      <div className="flex items-center gap-2 pt-1">
        <button
          type="button"
          onClick={() => onUpdateWater(todayKey, glasses + 1, goal)}
          aria-label="Add one glass of water"
          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#0E4E7B] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#135D90] active:scale-[0.98]"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Log 1 Glass</span>
        </button>
        <button
          type="button"
          onClick={() => onUpdateWater(todayKey, Math.max(0, glasses - 1), goal)}
          disabled={glasses <= 0}
          aria-label="Remove one glass of water"
          className="rounded-lg border border-slate-200 bg-white p-2 text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>
      </div>
    </section>
  );
}
