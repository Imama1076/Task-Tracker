import { motion } from 'motion/react';
import {
  BarChart3,
  CalendarDays,
  CheckSquare,
  LayoutDashboard,
  NotebookPen,
  Plus,
  Settings,
  SlidersHorizontal,
  Target,
  X,
} from 'lucide-react';
import { WorkspaceTab } from '../types/tracker';

interface SidebarProps {
  activeTab: WorkspaceTab;
  activeTaskCount?: number;
  activeGoalCount?: number;
  onSelectTab: (tab: WorkspaceTab) => void;
  onOpenNewTask: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const MAIN_NAV_ITEMS: { id: WorkspaceTab; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'tasks', label: 'Daily Tasks', icon: CheckSquare },
  { id: 'calendar', label: 'Calendar', icon: CalendarDays },
  { id: 'weekly', label: 'Goals', icon: Target },
  { id: 'schedule', label: 'Day Overrides', icon: SlidersHorizontal },
];

const TOOL_NAV_ITEMS: { id: WorkspaceTab; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'history', label: 'Work History', icon: BarChart3 },
  { id: 'notes', label: 'Daily Notes', icon: NotebookPen },
  { id: 'backup', label: 'Backup & Settings', icon: Settings },
];

export function Sidebar({
  activeTab,
  activeTaskCount = 0,
  activeGoalCount = 0,
  onSelectTab,
  onOpenNewTask,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const handleNav = (id: WorkspaceTab) => {
    onSelectTab(id);
    onCloseMobile();
  };

  const getCountForTab = (id: WorkspaceTab): number => {
    if (id === 'tasks') return activeTaskCount;
    if (id === 'weekly') return activeGoalCount;
    return 0;
  };

  const renderNavGroup = (
    items: { id: WorkspaceTab; label: string; icon: typeof LayoutDashboard }[]
  ) =>
    items.map((item) => {
      const Icon = item.icon;
      const isActive = activeTab === item.id;
      const count = getCountForTab(item.id);
      return (
        <button
          key={item.id}
          type="button"
          onClick={() => handleNav(item.id)}
          aria-current={isActive ? 'page' : undefined}
          className={`relative group flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-[13.5px] font-medium transition-colors whitespace-nowrap ${
            isActive
              ? 'text-white'
              : 'text-slate-400 hover:bg-white/[0.06] hover:text-slate-100'
          }`}
        >
          {isActive && (
            <motion.span
              layoutId="sidebar-active-bg"
              transition={{ type: 'spring', stiffness: 420, damping: 34 }}
              className="absolute inset-0 rounded-xl bg-[#0E4E7B] shadow-[0_6px_18px_-4px_rgba(14,78,123,0.55)]"
            />
          )}
          <Icon
            className={`relative z-10 h-4 w-4 shrink-0 transition-colors ${
              isActive ? 'text-sky-200' : 'text-slate-500 group-hover:text-slate-200'
            }`}
            aria-hidden="true"
          />
          <span className="relative z-10 flex-1 text-left truncate">{item.label}</span>
          {count > 0 && (
            <span
              className={`relative z-10 font-mono text-[11px] font-medium tabular-nums ${
                isActive ? 'text-sky-100' : 'text-slate-500 group-hover:text-slate-300'
              }`}
            >
              {count}
            </span>
          )}
        </button>
      );
    });

  const sidebarContent = (
    <div className="flex h-full w-60 flex-col bg-[#06080D] text-slate-200 border-r border-slate-900">
      {/* Brand Header */}
      <div className="flex items-center justify-between px-5 pt-6 pb-5">
        <button
          type="button"
          onClick={() => handleNav('dashboard')}
          className="flex items-center gap-2.5 text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky-400"
        >
          <svg
            width="30"
            height="30"
            viewBox="0 0 28 28"
            fill="none"
            aria-hidden="true"
            className="shrink-0"
          >
            <rect width="28" height="28" rx="8" fill="#0E4E7B" />
            <circle cx="14" cy="14" r="9.5" stroke="#5CB3F0" strokeOpacity="0.35" strokeWidth="1.2" />
            <path
              d="M9 14.5L12.3 17.8L19.2 10.5"
              stroke="white"
              strokeWidth="2.3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap">
            TaskSession
          </span>
        </button>

        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="rounded-md p-1.5 text-slate-400 hover:bg-white/10 hover:text-white lg:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Navigation Links */}
      <nav aria-label="Workspace sidebar" className="flex-1 space-y-5 overflow-y-auto px-3 py-1">
        <div className="space-y-1">{renderNavGroup(MAIN_NAV_ITEMS)}</div>

        <div className="space-y-1">
          <p className="px-3.5 pb-1 text-[11px] font-semibold text-slate-500">
            Tools
          </p>
          {renderNavGroup(TOOL_NAV_ITEMS)}
        </div>
      </nav>

      {/* Bottom Featured Ocean-Blue Add New Task Card */}
      <div className="p-4 pt-3">
        <motion.button
          type="button"
          whileHover={{ y: -2 }}
          whileTap={{ scale: 0.97 }}
          onClick={() => {
            onOpenNewTask();
            onCloseMobile();
          }}
          className="relative overflow-hidden flex w-full flex-col items-center justify-center gap-2 rounded-2xl bg-[#0E4E7B] px-4 py-4 text-white shadow-[0_12px_28px_-6px_rgba(14,78,123,0.75)] transition-colors hover:bg-[#135D90] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
        >
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/15 to-transparent animate-ambient-sheen"
          />
          <span className="flex h-8 w-8 items-center justify-center rounded-full border border-white/40 bg-white/10">
            <Plus className="h-4 w-4" aria-hidden="true" />
          </span>
          <span className="text-xs font-semibold tracking-wide">Add New Task</span>
        </motion.button>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block shrink-0">{sidebarContent}</aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            onClick={onCloseMobile}
            className="fixed inset-0 bg-slate-950/70 backdrop-blur-[2px]"
          />
          <div className="relative z-10 h-full">{sidebarContent}</div>
        </div>
      )}
    </>
  );
}
