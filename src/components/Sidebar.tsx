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
          className={`group flex w-full items-center gap-2.5 rounded-[4px] px-2.5 py-2 text-[13px] transition-colors whitespace-nowrap ${
            isActive
              ? 'bg-[#E9F2FF] font-semibold text-[#0C66E4] dark:bg-[#1C2B41] dark:text-[#579DFF]'
              : 'font-medium text-[#44546F] hover:bg-[#F1F2F4] hover:text-[#172B4D] dark:text-[#9FADBC] dark:hover:bg-[#22272B] dark:hover:text-[#DEE4EA]'
          }`}
        >
          <Icon
            className={`h-4 w-4 shrink-0 transition-colors ${
              isActive
                ? 'text-[#0C66E4] dark:text-[#579DFF]'
                : 'text-[#626F86] group-hover:text-[#172B4D] dark:text-[#738496] dark:group-hover:text-[#DEE4EA]'
            }`}
            aria-hidden="true"
          />
          <span className="flex-1 text-left truncate">{item.label}</span>
          {count > 0 && (
            <span
              className={`font-mono text-[11px] font-medium tabular-nums ${
                isActive
                  ? 'text-[#0C66E4] dark:text-[#579DFF]'
                  : 'text-[#626F86] dark:text-[#738496]'
              }`}
            >
              {count}
            </span>
          )}
        </button>
      );
    });

  const sidebarContent = (
    <div className="flex h-full w-56 flex-col border-r border-[#DFE1E6] bg-white text-[#172B4D] dark:border-[#2C333A] dark:bg-[#161A1D] dark:text-[#DEE4EA]">
      {/* Brand Header */}
      <div className="flex items-center justify-between px-4 pt-4 pb-3">
        <button
          type="button"
          onClick={() => handleNav('dashboard')}
          className="flex items-center gap-2 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0C66E4]"
        >
          <svg
            width="24"
            height="24"
            viewBox="0 0 28 28"
            fill="none"
            aria-hidden="true"
            className="shrink-0"
          >
            <rect width="28" height="28" rx="6" fill="#0C66E4" />
            <path
              d="M8.5 14.5L12.1 18.1L19.5 10.2"
              stroke="white"
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span className="font-display text-[15px] font-bold tracking-tight text-[#172B4D] dark:text-[#DEE4EA] whitespace-nowrap">
            TaskSession
          </span>
        </button>

        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="rounded p-1 text-[#626F86] hover:bg-[#F1F2F4] hover:text-[#172B4D] lg:hidden dark:text-[#9FADBC] dark:hover:bg-[#22272B]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Navigation Links */}
      <nav aria-label="Workspace sidebar" className="flex-1 space-y-4 overflow-y-auto px-2.5 py-2">
        <div className="space-y-0.5">
          <p className="px-2.5 pb-1 text-[11px] font-semibold text-[#626F86] dark:text-[#738496]">
            Workspace
          </p>
          {renderNavGroup(MAIN_NAV_ITEMS)}
        </div>

        <div className="space-y-0.5 border-t border-[#F1F2F4] pt-3 dark:border-[#22272B]">
          <p className="px-2.5 pb-1 text-[11px] font-semibold text-[#626F86] dark:text-[#738496]">
            Tools
          </p>
          {renderNavGroup(TOOL_NAV_ITEMS)}
        </div>
      </nav>

      {/* Clean Compact Create Action */}
      <div className="border-t border-[#DFE1E6] p-3 dark:border-[#2C333A]">
        <button
          type="button"
          onClick={() => {
            onOpenNewTask();
            onCloseMobile();
          }}
          className="flex w-full items-center justify-center gap-1.5 rounded-[4px] bg-[#0C66E4] px-3 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-[#0055CC] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0C66E4] dark:bg-[#579DFF] dark:text-[#1D2125] dark:hover:bg-[#85B8FF]"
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
            className="fixed inset-0 bg-[#091E42]/45 backdrop-blur-[1px]"
          />
          <div className="relative z-10 h-full">{sidebarContent}</div>
        </div>
      )}
    </>
  );
}
