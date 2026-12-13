import {
  BarChart3,
  CalendarDays,
  CheckSquare,
  ChevronRight,
  LayoutDashboard,
  NotebookPen,
  Plus,
  Settings,
  Target,
  X,
} from 'lucide-react';
import { WorkspaceTab } from '../types/tracker';

interface SidebarProps {
  activeTab: WorkspaceTab;
  onSelectTab: (tab: WorkspaceTab) => void;
  onOpenNewTask: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: { id: WorkspaceTab; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'tasks', label: 'Daily Tasks', icon: CheckSquare },
  { id: 'weekly', label: 'Weekly Goals', icon: Target },
  { id: 'schedule', label: 'Day Overrides', icon: CalendarDays },
  { id: 'history', label: 'Reports & History', icon: BarChart3 },
  { id: 'notes', label: 'Daily Notes', icon: NotebookPen },
  { id: 'backup', label: 'Backup & Settings', icon: Settings },
];

export function Sidebar({
  activeTab,
  onSelectTab,
  onOpenNewTask,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const handleNav = (id: WorkspaceTab) => {
    onSelectTab(id);
    onCloseMobile();
  };

  const sidebarContent = (
    <div className="flex h-full w-64 flex-col bg-[#06183A] text-slate-200 dark:bg-[#040E24] border-r border-slate-900/60">
      {/* Brand Header */}
      <div className="flex items-center justify-between px-5 pt-6 pb-4">
        <button
          type="button"
          onClick={() => handleNav('dashboard')}
          className="flex items-center gap-2.5 text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky-400"
        >
          <svg
            width="28"
            height="28"
            viewBox="0 0 28 28"
            fill="none"
            aria-hidden="true"
            className="shrink-0"
          >
            <rect width="28" height="28" rx="7" fill="#0D8EFF" />
            <path
              d="M8.5 14.5L12 18L19.5 10"
              stroke="white"
              strokeWidth="2.4"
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

      {/* Primary Create New CTA */}
      <div className="px-4 pb-5">
        <button
          type="button"
          onClick={() => {
            onOpenNewTask();
            onCloseMobile();
          }}
          className="flex w-full items-center justify-between rounded-xl bg-[#0D8EFF] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#0A7AE0] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
        >
          <span>Create New</span>
          <Plus className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Navigation Links */}
      <nav aria-label="Workspace sidebar" className="flex-1 space-y-1 overflow-y-auto px-3">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNav(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`group flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                isActive
                  ? 'bg-white/12 text-white'
                  : 'text-slate-300 hover:bg-white/7 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    isActive ? 'text-sky-400' : 'text-slate-400 group-hover:text-slate-200'
                  }`}
                  aria-hidden="true"
                />
                <span className="truncate">{item.label}</span>
              </span>
              <ChevronRight
                className={`h-3.5 w-3.5 shrink-0 transition-opacity ${
                  isActive ? 'opacity-90 text-sky-300' : 'opacity-40 group-hover:opacity-80'
                }`}
                aria-hidden="true"
              />
            </button>
          );
        })}
      </nav>
    </div>
  );

  return (
    <>
      {/* Desktop Static Sidebar */}
      <aside className="hidden lg:block shrink-0">{sidebarContent}</aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            onClick={onCloseMobile}
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-[2px]"
          />
          <div className="relative z-10 h-full">{sidebarContent}</div>
        </div>
      )}
    </>
  );
}
