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
          className={`group flex w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-[13.5px] transition-all whitespace-nowrap ${
            isActive
              ? 'bg-gradient-to-r from-[#0E4E7B] to-[#125C8E] font-semibold text-white shadow-[0_6px_18px_rgba(14,78,123,0.35)] ring-1 ring-white/10'
              : 'font-medium text-[#8EA5BA] hover:bg-white/[0.06] hover:text-white'
          }`}
        >
          <Icon
            className={`h-[18px] w-[18px] shrink-0 transition-colors ${
              isActive ? 'text-white' : 'text-[#738A9F] group-hover:text-white'
            }`}
            aria-hidden="true"
          />
          <span className="flex-1 text-left truncate">{item.label}</span>
          {count > 0 && (
            <span
              className={`text-[12px] font-medium tabular-nums ${
                isActive ? 'text-white/90' : 'text-[#6D849A] group-hover:text-white/80'
              }`}
            >
              {count}
            </span>
          )}
        </button>
      );
    });

  const sidebarContent = (
    <div className="flex h-full w-60 flex-col bg-[#060B10] text-white border-r border-white/[0.05]">
      {/* Brand Header */}
      <div className="flex items-center justify-between px-4 pt-6 pb-5">
        <button
          type="button"
          onClick={() => handleNav('dashboard')}
          className="flex items-center gap-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0E4E7B]"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#176596] to-[#0E4E7B] shadow-[0_4px_14px_rgba(14,78,123,0.45)] ring-1 ring-[#4BA3D9]/30">
            <span className="flex h-6 w-6 items-center justify-center rounded-full ring-1 ring-white/40">
              <svg
                width="14"
                height="14"
                viewBox="0 0 20 20"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M4.5 10.5L8.2 14.2L15.5 6.5"
                  stroke="white"
                  strokeWidth="2.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </span>
          </span>
          <span className="text-[19px] font-bold tracking-tight text-white whitespace-nowrap">
            TaskSession
          </span>
        </button>

        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="rounded-lg p-1.5 text-[#8EA5BA] hover:bg-white/10 hover:text-white lg:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Navigation Links */}
      <nav aria-label="Workspace sidebar" className="flex-1 space-y-6 overflow-y-auto px-3 py-1">
        <div className="space-y-1">
          {renderNavGroup(MAIN_NAV_ITEMS)}
        </div>

        <div className="space-y-1">
          <p className="px-3.5 pb-1.5 text-[12px] font-medium text-[#698096]">
            Tools
          </p>
          {renderNavGroup(TOOL_NAV_ITEMS)}
        </div>
      </nav>

      {/* Bottom Prominent Add New Task Card Button */}
      <div className="px-3.5 pb-4 pt-3">
        <button
          type="button"
          onClick={() => {
            onOpenNewTask();
            onCloseMobile();
          }}
          className="group relative flex w-full flex-col items-center justify-center gap-2.5 overflow-hidden rounded-2xl bg-gradient-to-b from-[#1A6596] via-[#0E4E7B] to-[#0B436B] px-4 py-5 text-white shadow-[0_10px_28px_rgba(14,78,123,0.42)] ring-1 ring-[#66B2E2]/20 transition-all hover:from-[#1F72A8] hover:to-[#0E4E7B] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4BA3D9]"
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white/15 ring-1 ring-white/25 transition-transform group-hover:scale-105">
            <Plus className="h-5 w-5 text-white" aria-hidden="true" />
          </span>
          <span className="text-[13.5px] font-semibold tracking-tight text-white">
            Add New Task
          </span>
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
            className="fixed inset-0 bg-[#060B10]/65 backdrop-blur-[1px]"
          />
          <div className="relative z-10 h-full">{sidebarContent}</div>
        </div>
      )}
    </>
  );
}
