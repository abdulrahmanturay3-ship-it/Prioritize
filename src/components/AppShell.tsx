import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  CalendarDays,
  Crown,
  Download,
  Home,
  Keyboard,
  LayoutDashboard,
  ListTodo,
  Plus,
} from 'lucide-react';
import type { UserSettings } from '../domain/types';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { BrandMark } from './BrandMark';
import { OfflineBanner } from './primitives/OfflineBanner';

export type NavTab = 'home' | 'calendar' | 'upcoming' | 'dashboard';

interface AppShellProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  onOpenCapture: () => void;
  user: UserSettings;
  isOnline: boolean;
  lastSyncedAt: number;
  viewMode?: 'desktop' | 'phone';
  isPro?: boolean;
  onOpenPaywall?: () => void;
  onOpenShortcuts?: () => void;
  hideBottomDock?: boolean;
  hideTopHeader?: boolean;
  focusMiniBar?: React.ReactNode;
  sidebarFocusMiniBar?: React.ReactNode;
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{
  id: NavTab;
  label: string;
  shortcut: string;
  Icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}> = [
  { id: 'home', label: 'Home', shortcut: '1', Icon: Home },
  { id: 'calendar', label: 'Calendar', shortcut: '2', Icon: CalendarDays },
  { id: 'upcoming', label: 'Upcoming', shortcut: '3', Icon: ListTodo },
  { id: 'dashboard', label: 'Dashboard', shortcut: '4', Icon: LayoutDashboard },
];

/**
 * Clean 5-slot mobile-first task planner shell:
 * - Desktop (>= 1024px): left sidebar with Add Task + Home, Calendar, Upcoming, Dashboard.
 * - Mobile (< 1024px): symmetrical 5-slot dock: Home | Calendar | (+) | Upcoming | Dashboard.
 */
export const AppShell: React.FC<AppShellProps> = ({
  activeTab,
  onSelectTab,
  onOpenCapture,
  user,
  isOnline,
  lastSyncedAt,
  viewMode = 'desktop',
  isPro = false,
  onOpenPaywall,
  onOpenShortcuts,
  hideBottomDock = false,
  hideTopHeader = false,
  focusMiniBar,
  sidebarFocusMiniBar,
  children,
}) => {
  const mainRef = React.useRef<HTMLElement | null>(null);

  React.useEffect(() => {
    mainRef.current?.scrollTo({ top: 0 });
  }, [activeTab]);

  const initials =
    user.displayName
      .split(/\s+/)
      .slice(0, 2)
      .map((s) => s[0]?.toUpperCase() ?? '')
      .join('') || 'PR';

  const isDesktopShell = viewMode === 'desktop';
  const { isInstallable, isInstalled, install } = usePWAInstall();

  const renderMobileTab = (
    id: NavTab,
    label: string,
    Icon: React.ComponentType<{ className?: string; strokeWidth?: number }>
  ) => {
    const active = activeTab === id;
    return (
      <button
        key={id}
        type="button"
        onClick={() => onSelectTab(id)}
        aria-current={active ? 'page' : undefined}
        className={`relative min-w-0 min-h-[52px] py-1 flex flex-col items-center justify-center gap-1 rounded-2xl transition-colors cursor-pointer ${
          active ? 'text-[#4332C8]' : 'text-[#8486A1] hover:text-[#1A1B2E]'
        }`}
      >
        <span
          className={`w-10 h-7 rounded-full flex items-center justify-center transition-colors ${
            active ? 'bg-[#ECE9FF]' : 'bg-transparent'
          }`}
        >
          <Icon className="w-[19px] h-[19px]" strokeWidth={active ? 2.4 : 2} />
        </span>
        <span
          className={`text-[10px] leading-none whitespace-nowrap tracking-tight ${
            active ? 'font-extrabold text-[#4332C8]' : 'font-semibold'
          }`}
        >
          {label}
        </span>
      </button>
    );
  };

  return (
    <div
      className={`h-dvh sm:h-full w-full bg-[#F7F6FF] flex overflow-hidden relative ${
        isDesktopShell ? 'flex-col lg:flex-row' : 'flex-col'
      }`}
    >
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[120] focus:px-4 focus:py-2 focus:rounded-xl focus:bg-[#4332C8] focus:text-white focus:text-xs focus:font-extrabold focus:shadow-lg"
      >
        Skip to main content
      </a>

      {/* Desktop Left Navigation Sidebar */}
      {isDesktopShell && (
        <aside
          aria-label="Desktop navigation"
          className="hidden lg:flex w-[240px] xl:w-[252px] shrink-0 h-full bg-white border-r border-[#E8E5F8] flex-col justify-between p-4 z-20"
        >
          <div className="space-y-5">
            {/* Brand Header */}
            <button
              type="button"
              onClick={() => onSelectTab('home')}
              className="flex items-center gap-2.5 px-1.5 text-left cursor-pointer"
            >
              <BrandMark size={32} />
              <div className="min-w-0">
                <div className="text-[15px] font-extrabold tracking-tight text-[#1A1B2E] leading-none">
                  Prioritize
                </div>
                <div className="text-[11px] font-semibold text-[#767894] mt-0.5 truncate">
                  Task Planner
                </div>
              </div>
            </button>

            {/* Primary Action: + Add Task */}
            <button
              type="button"
              disabled={!isOnline}
              onClick={onOpenCapture}
              className="w-full min-h-[44px] px-3.5 rounded-2xl bg-[#FBC94A] hover:bg-[#F5BE32] active:scale-[0.98] disabled:opacity-50 text-[#1A1B2E] font-extrabold text-sm border-b-[3px] border-[#D49D1F] shadow-xs inline-flex items-center justify-between gap-2 transition cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                <Plus className="w-4 h-4" strokeWidth={2.7} />
                <span>Add Task</span>
              </span>
              <kbd className="px-1.5 py-0.5 rounded-md bg-black/10 text-[10px] font-extrabold text-[#1A1B2E]">
                N
              </kbd>
            </button>

            {/* 4 Primary Task Planner Tabs */}
            <nav aria-label="Primary navigation" className="space-y-1">
              {NAV_ITEMS.map(({ id, label, shortcut, Icon }) => {
                const active = activeTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onSelectTab(id)}
                    aria-current={active ? 'page' : undefined}
                    className={`w-full min-h-[44px] px-3.5 rounded-2xl flex items-center justify-between gap-2 text-sm transition cursor-pointer ${
                      active
                        ? 'bg-[#5B4BE7] text-white font-extrabold shadow-sm shadow-[#5B4BE7]/20'
                        : 'text-[#52546E] hover:bg-[#F5F4FD] hover:text-[#1A1B2E] font-bold'
                    }`}
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <Icon className="w-[18px] h-[18px] shrink-0" strokeWidth={active ? 2.4 : 2} />
                      <span className="whitespace-nowrap truncate">{label}</span>
                    </span>
                    <kbd
                      aria-hidden="true"
                      className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold tabular-nums shrink-0 ${
                        active
                          ? 'bg-white/20 text-white'
                          : 'bg-[#F3F1FC] text-[#8486A1]'
                      }`}
                    >
                      {shortcut}
                    </kbd>
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Bottom User & Pro Controls */}
          <div className="space-y-2.5 pt-3 border-t border-[#F0EFFA]">
            <AnimatePresence>{sidebarFocusMiniBar ?? focusMiniBar}</AnimatePresence>

            {isInstallable && !isInstalled && (
              <button
                type="button"
                onClick={() => void install()}
                className="w-full min-h-[38px] px-3 rounded-xl bg-[#FFF6DA] hover:bg-[#FDEBA8] border border-[#F3DC96] text-[#1A1B2E] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Install App</span>
              </button>
            )}

            {onOpenPaywall && (
              <button
                type="button"
                onClick={onOpenPaywall}
                className={`w-full min-h-[38px] px-3 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  isPro
                    ? 'bg-[#E6F6EE] text-[#1E7A4F] border border-[#BFE6D2]'
                    : 'bg-[#F7F6FF] hover:bg-[#ECE9FF] border border-[#E6E2F8] text-[#4332C8]'
                }`}
              >
                <Crown className="w-3.5 h-3.5" />
                <span>{isPro ? 'Prioritize Pro Active' : 'Upgrade to Pro'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onSelectTab('dashboard')}
              className="w-full flex items-center gap-2.5 p-2 rounded-2xl hover:bg-[#F7F6FF] transition text-left cursor-pointer"
            >
              <span className="w-9 h-9 rounded-xl bg-[#ECE9FF] text-[#4332C8] font-extrabold text-xs flex items-center justify-center shrink-0">
                {initials}
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-extrabold text-[#1A1B2E] truncate">
                  {user.displayName}
                </div>
                <div className="text-[11px] font-semibold text-[#767894] truncate">
                  {isPro ? 'Pro Member' : 'Free Plan'}
                </div>
              </div>
            </button>

            {onOpenShortcuts && (
              <button
                type="button"
                onClick={onOpenShortcuts}
                aria-label="Keyboard shortcuts"
                className="w-full min-h-[34px] px-2.5 rounded-xl text-[11px] font-bold text-[#767894] hover:text-[#1A1B2E] hover:bg-[#F5F4FD] flex items-center justify-between gap-2 transition cursor-pointer"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Keyboard className="w-3.5 h-3.5 shrink-0" />
                  <span>Keyboard shortcuts</span>
                </span>
                <kbd className="px-1.5 py-0.5 rounded bg-[#F0EFFA] text-[10px] font-extrabold text-[#52546E]">
                  ?
                </kbd>
              </button>
            )}
          </div>
        </aside>
      )}

      {/* Main Content Column */}
      <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden relative">
        <OfflineBanner isOnline={isOnline} lastSyncedAt={lastSyncedAt} />

        {/* Compact Mobile Top Header (Hidden on Home curved hero & desktop sidebar view) */}
        {!hideTopHeader && (
          <header
            className={`shrink-0 z-20 bg-[#F7F6FF]/95 backdrop-blur-md border-b border-[#EAE7F8] px-4 h-12 flex items-center justify-between ${
              isDesktopShell ? 'lg:hidden' : ''
            }`}
          >
            <button
              type="button"
              onClick={() => onSelectTab('home')}
              className="flex items-center gap-2 cursor-pointer"
            >
              <BrandMark size={26} />
              <span className="text-sm font-extrabold tracking-tight text-[#1A1B2E]">
                Prioritize
              </span>
            </button>
            <button
              type="button"
              onClick={() => onSelectTab('dashboard')}
              aria-label="Open dashboard"
              className="w-8 h-8 rounded-full bg-[#ECE9FF] text-[#5B4BE7] font-extrabold text-[11px] flex items-center justify-center cursor-pointer"
            >
              {initials}
            </button>
          </header>
        )}

        {/* Main Scrollable Screen Region */}
        <main
          id="main-content"
          tabIndex={-1}
          ref={mainRef}
          className={`flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-4 pt-3 pb-7 scroll-smooth outline-none ${
            isDesktopShell ? 'lg:px-8 lg:py-6' : ''
          }`}
        >
          <div className={isDesktopShell ? 'lg:max-w-[1160px] xl:max-w-[1220px] lg:mx-auto w-full' : 'w-full'}>
            {children}
          </div>
        </main>

        {/* Mobile Symmetrical 5-Slot Floating Bottom Navigation Bar */}
        {!hideBottomDock && (
          <div
            className={`shrink-0 z-20 px-3 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] sm:pb-5 bg-linear-to-t from-[#F7F6FF] via-[#F7F6FF] to-transparent flex flex-col gap-3 ${
              isDesktopShell ? 'lg:hidden' : ''
            }`}
          >
            <AnimatePresence>{focusMiniBar}</AnimatePresence>

            <nav
              aria-label="Mobile navigation"
              className="relative w-full bg-white/98 backdrop-blur-xl border border-[#E6E2F8] rounded-[28px] px-1.5 py-1 shadow-[0_12px_30px_-8px_rgba(32,26,84,0.16)] grid grid-cols-5 items-center"
            >
              {renderMobileTab('home', 'Home', Home)}
              {renderMobileTab('calendar', 'Calendar', CalendarDays)}

              {/* Exact Mathematical Center: Elevated Golden Yellow Circular '+' Add Task FAB */}
              <div className="flex items-center justify-center -mt-6">
                <motion.button
                  type="button"
                  disabled={!isOnline}
                  whileTap={{ scale: 0.93 }}
                  onClick={onOpenCapture}
                  aria-label="Add a new task"
                  className="w-[54px] h-[54px] rounded-full bg-linear-to-br from-[#FBC94A] via-[#F7BE32] to-[#E6A414] hover:brightness-105 disabled:opacity-50 text-[#1A1B2E] border-b-[3px] border-[#C98E0E] shadow-[0_10px_24px_-4px_rgba(235,175,28,0.52)] ring-[5px] ring-[#F7F6FF] flex items-center justify-center transition cursor-pointer"
                >
                  <Plus className="w-6 h-6" strokeWidth={2.8} />
                </motion.button>
              </div>

              {renderMobileTab('upcoming', 'Upcoming', ListTodo)}
              {renderMobileTab('dashboard', 'Dashboard', LayoutDashboard)}
            </nav>
          </div>
        )}
      </div>
    </div>
  );
};
