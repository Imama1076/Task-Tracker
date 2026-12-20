import { CustomQuote, QuoteCategory } from '../types/tracker';

export const QUOTE_CATEGORIES: { id: 'all' | QuoteCategory | 'favorites'; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'focus', label: 'Focus' },
  { id: 'consistency', label: 'Consistency' },
  { id: 'learning', label: 'Learning' },
  { id: 'goals', label: 'Goals' },
  { id: 'resilience', label: 'Resilience' },
  { id: 'favorites', label: 'Saved' },
];

export const CURATED_QUOTES: CustomQuote[] = [
  {
    id: 'qt_focus_1',
    text: 'The successful warrior is the average person, with laser-like focus.',
    author: 'Bruce Lee',
    category: 'focus',
  },
  {
    id: 'qt_focus_2',
    text: 'Concentrate all your thoughts upon the work in hand. The sun’s rays do not burn until brought to a focus.',
    author: 'Alexander Graham Bell',
    category: 'focus',
  },
  {
    id: 'qt_focus_3',
    text: 'You do not rise to the level of your goals. You fall to the level of your systems.',
    author: 'James Clear',
    category: 'focus',
  },
  {
    id: 'qt_focus_4',
    text: 'Deep work is the superpower of the twenty-first century.',
    author: 'Cal Newport',
    category: 'focus',
  },
  {
    id: 'qt_focus_5',
    text: 'It is not enough to be busy; so are the ants. The question is: what are we busy about?',
    author: 'Henry David Thoreau',
    category: 'focus',
  },
  {
    id: 'qt_cons_1',
    text: 'Small daily improvements over time lead to stunning results.',
    author: 'Robin Sharma',
    category: 'consistency',
  },
  {
    id: 'qt_cons_2',
    text: 'Success is the sum of small efforts, repeated day in and day out.',
    author: 'Robert Collier',
    category: 'consistency',
  },
  {
    id: 'qt_cons_3',
    text: 'We are what we repeatedly do. Excellence, then, is not an act, but a habit.',
    author: 'Will Durant',
    category: 'consistency',
  },
  {
    id: 'qt_cons_4',
    text: 'Consistency beats intensity when intensity fades after three days.',
    author: 'Daily Practice',
    category: 'consistency',
  },
  {
    id: 'qt_cons_5',
    text: 'Show up even on the ordinary days. That is where momentum quietly compounds.',
    author: 'Daily Practice',
    category: 'consistency',
  },
  {
    id: 'qt_learn_1',
    text: 'Live as if you were to die tomorrow. Learn as if you were to live forever.',
    author: 'Mahatma Gandhi',
    category: 'learning',
  },
  {
    id: 'qt_learn_2',
    text: 'I am always doing that which I cannot do, in order that I may learn how to do it.',
    author: 'Pablo Picasso',
    category: 'learning',
  },
  {
    id: 'qt_learn_3',
    text: 'An investment in knowledge pays the best interest.',
    author: 'Benjamin Franklin',
    category: 'learning',
  },
  {
    id: 'qt_learn_4',
    text: 'The expert in anything was once a beginner who refused to skip practice.',
    author: 'Helen Hayes',
    category: 'learning',
  },
  {
    id: 'qt_learn_5',
    text: 'Reflection turns daily experience into lasting insight.',
    author: 'John Dewey',
    category: 'learning',
  },
  {
    id: 'qt_goals_1',
    text: 'A goal without a daily action plan is just a wish.',
    author: 'Antoine de Saint-Exupéry',
    category: 'goals',
  },
  {
    id: 'qt_goals_2',
    text: 'The secret of getting ahead is getting started. The secret of getting started is breaking complex tasks into small manageable ones.',
    author: 'Mark Twain',
    category: 'goals',
  },
  {
    id: 'qt_goals_3',
    text: 'One hour of deliberate progress toward your main goal outweighs ten hours of drifting.',
    author: 'Daily Practice',
    category: 'goals',
  },
  {
    id: 'qt_goals_4',
    text: 'Setting goals is the first step in turning the invisible into the visible.',
    author: 'Tony Robbins',
    category: 'goals',
  },
  {
    id: 'qt_goals_5',
    text: 'Direction matters more than speed. Check that today’s effort serves this week’s goal.',
    author: 'Daily Practice',
    category: 'goals',
  },
  {
    id: 'qt_res_1',
    text: 'It does not matter how slowly you go as long as you do not stop.',
    author: 'Confucius',
    category: 'resilience',
  },
  {
    id: 'qt_res_2',
    text: 'Fall seven times and stand up eight.',
    author: 'Japanese Proverb',
    category: 'resilience',
  },
  {
    id: 'qt_res_3',
    text: 'Action cures fear. Start with five focused minutes and let momentum take over.',
    author: 'Daily Practice',
    category: 'resilience',
  },
  {
    id: 'qt_res_4',
    text: 'Progress is rarely a straight line. Keep building through the flat days.',
    author: 'Daily Practice',
    category: 'resilience',
  },
  {
    id: 'qt_res_5',
    text: 'You do not have to see the whole staircase, just take the first step.',
    author: 'Martin Luther King Jr.',
    category: 'resilience',
  },
];

export function getDailyDefaultQuote(dateKey: string, allQuotes: CustomQuote[]): CustomQuote {
  if (allQuotes.length === 0) return CURATED_QUOTES[0];
  let hash = 0;
  for (let i = 0; i < dateKey.length; i++) {
    hash = (hash * 31 + dateKey.charCodeAt(i)) | 0;
  }
  const idx = Math.abs(hash) % allQuotes.length;
  return allQuotes[idx];
}

export function pickNextRandomQuote(
  pool: CustomQuote[],
  currentId?: string
): CustomQuote | undefined {
  if (pool.length === 0) return undefined;
  if (pool.length === 1) return pool[0];
  const candidates = pool.filter((q) => q.id !== currentId);
  const idx = Math.floor(Math.random() * candidates.length);
  return candidates[idx];
}
