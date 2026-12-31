import { Priority } from '../types/tracker';

export interface AccentSwatch {
  hex: string;
  softBg: string;
  labelClass: string;
  dotClass: string;
}

/**
 * Restrained, editorial color palette for individual goals.
 * Anchored around the primary site theme (#0E4E7B) so each goal is
 * visually distinct without feeling loud or artificial.
 */
export const GOAL_ACCENT_PALETTE: AccentSwatch[] = [
  {
    hex: '#0E4E7B',
    softBg: '#EBF3F9',
    labelClass: 'text-[#0E4E7B] dark:text-[#66B2E2]',
    dotClass: 'bg-[#0E4E7B] dark:bg-[#5BA8D8]',
  },
  {
    hex: '#2E7D60',
    softBg: '#EAF4F0',
    labelClass: 'text-[#256B51] dark:text-[#6CC4A2]',
    dotClass: 'bg-[#2E7D60] dark:bg-[#4FA886]',
  },
  {
    hex: '#B85C38',
    softBg: '#F8EFEA',
    labelClass: 'text-[#9F4B2B] dark:text-[#E29373]',
    dotClass: 'bg-[#B85C38] dark:bg-[#D67B56]',
  },
  {
    hex: '#B58428',
    softBg: '#F8F2E4',
    labelClass: 'text-[#946A1A] dark:text-[#DFB664]',
    dotClass: 'bg-[#B58428] dark:bg-[#D4A448]',
  },
  {
    hex: '#3A6E7A',
    softBg: '#EBF2F4',
    labelClass: 'text-[#2E5D68] dark:text-[#7EB9C6]',
    dotClass: 'bg-[#3A6E7A] dark:bg-[#5D9AA8]',
  },
  {
    hex: '#7D5368',
    softBg: '#F4EDF1',
    labelClass: 'text-[#6A4357] dark:text-[#C89AB1]',
    dotClass: 'bg-[#7D5368] dark:bg-[#A6748D]',
  },
];

export function getGoalAccent(indexOrId: number | string): AccentSwatch {
  if (typeof indexOrId === 'number') {
    const safe = Math.abs(Math.floor(indexOrId));
    return GOAL_ACCENT_PALETTE[safe % GOAL_ACCENT_PALETTE.length];
  }
  let hash = 0;
  for (let i = 0; i < indexOrId.length; i++) {
    hash = (hash * 31 + indexOrId.charCodeAt(i)) >>> 0;
  }
  return GOAL_ACCENT_PALETTE[hash % GOAL_ACCENT_PALETTE.length];
}

export const PRIORITY_COLORS: Record<
  Priority,
  { hex: string; labelClass: string; dotClass: string; label: string }
> = {
  high: {
    hex: '#C2543B',
    labelClass: 'text-[#A8432D] dark:text-[#E5927D]',
    dotClass: 'bg-[#C2543B] dark:bg-[#DC7860]',
    label: 'High',
  },
  medium: {
    hex: '#C4841D',
    labelClass: 'text-[#9D6812] dark:text-[#E6B862]',
    dotClass: 'bg-[#C4841D] dark:bg-[#DA9F3C]',
    label: 'Medium',
  },
  low: {
    hex: '#3B7A9E',
    labelClass: 'text-[#2B6485] dark:text-[#7DB8DA]',
    dotClass: 'bg-[#3B7A9E] dark:bg-[#5C9DC2]',
    label: 'Low',
  },
};

export const CHART_COLORS = {
  focus: '#0E4E7B', // Primary site theme
  completed: '#2E7D60', // Calm sage green
  pending: '#CF963A', // Warm muted amber
};
