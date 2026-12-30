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
          className={`group flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] transition-colors whitespace-nowrap ${
            isActive
              ? 'bg-white font-semibold text-[#0E4E7B] shadow-sm dark:bg-[#193A56] dark:text-white'
              : 'font-medium text-white/80 hover:bg-white/12 hover:text-white'
          }`}
        >
          <Icon
            className={`h-4 w-4 shrink-0 transition-colors ${
              isActive
                ? 'text-[#0E4E7B] dark:text-[#7EB2D4]'
                : 'text-white/70 group-hover:text-white'
            }`}
            aria-hidden="true"
          />
          <span className="flex-1 text-left truncate">{item.label}</span>
          {count > 0 && (
            <span
              className={`rounded-md px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                isActive
                  ? 'bg-[#EBF3F9] text-[#0E4E7B] dark:bg-[#0E4E7B] dark:text-white'
                  : 'bg-white/15 text-white/90'
              }`}
            >
              {count}
            </span>
          )}
        </button>
      );
    });

  const sidebarContent = (
    <div className="flex h-full w-56 flex-col bg-[#0E4E7B] text-white dark:border-r dark:border-[#1E3347] dark:bg-[#0D2133]">
      {/* Brand Header */}
      <div className="flex items-center justify-between px-4 pt-5 pb-4">
        <button
          type="button"
          onClick={() => handleNav('dashboard')}
          className="flex items-center gap-2.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white shadow-sm">
            <svg
              width="20"
              height="20"
              viewBox="0 0 28 28"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M6.5 14.5L11.2 19.2L21.5 8.8"
                stroke="#0E4E7B"
                strokeWidth="3.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </span>
          <span className="text-[15px] font-bold tracking-tight text-white whitespace-nowrap">
            TaskSession
          </span>
        </button>

        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="rounded-lg p-1 text-white/75 hover:bg-white/15 hover:text-white lg:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Navigation Links */}
      <nav aria-label="Workspace sidebar" className="flex-1 space-y-5 overflow-y-auto px-3 py-1">
        <div className="space-y-1">
          <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-white/55">
            Workspace
          </p>
          {renderNavGroup(MAIN_NAV_ITEMS)}
        </div>

        <div className="space-y-1 border-t border-white/12 pt-4">
          <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-white/55">
            Tools
          </p>
          {renderNavGroup(TOOL_NAV_ITEMS)}
        </div>
      </nav>

      {/* Primary Create Action */}
      <div className="border-t border-white/12 p-3.5">
        <button
          type="button"
          onClick={() => {
            onOpenNewTask();
            onCloseMobile();
          }}
          className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-white px-3 py-2.5 text-[13px] font-semibold text-[#0E4E7B] shadow-sm transition-colors hover:bg-[#EBF3F9] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white dark:bg-[#4BA3D9] dark:text-[#0C1926] dark:hover:bg-[#72B9E4]"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Create task</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block shrink-0 sticky top-0 h-screen">{sidebarContent}</aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            onClick={onCloseMobile}
            className="fixed inset-0 bg-[#0A1929]/50 backdrop-blur-[1px]"
          />
          <div className="relative z-10 h-full">{sidebarContent}</div>
        </div>
      )}
    </>
  );
}
