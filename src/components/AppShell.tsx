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
  MessageSquarePlus,
  Moon,
  Plus,
  RotateCcw,
  RotateCw,
  Sun,
} from 'lucide-react';
import type { UserSettings } from '../domain/types';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { BrandMark } from './BrandMark';
import { OfflineBanner } from './primitives/OfflineBanner';
import { EASE_PREMIUM, SPRING_BOUNCE, SPRING_SNAPPY, triggerHaptic } from '../lib/microInteractions';
import { playSfx } from '../lib/appSfx';
import { prefetchCoreSheets, prefetchWorkspaceTabs } from '../lib/routePrefetch';

export type NavTab = 'home' | 'calendar' | 'upcoming' | 'dashboard';

interface AppShellProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  onOpenCapture: () => void;
  captureOpen?: boolean;
  user: UserSettings;
  avatarUrl?: string;
  isOnline: boolean;
  lastSyncedAt: number;
  viewMode?: 'desktop' | 'phone';
  isPro?: boolean;
  onOpenPaywall?: () => void;
  onOpenShortcuts?: () => void;
  onOpenFeedback?: () => void;
  onOpenInstallGuide?: () => void;
  hideBottomDock?: boolean;
  hideTopHeader?: boolean;
  focusMiniBar?: React.ReactNode;
  sidebarFocusMiniBar?: React.ReactNode;
  canUndo?: boolean;
  canRedo?: boolean;
  undoLabel?: string | null;
  redoLabel?: string | null;
  onUndo?: () => void;
  onRedo?: () => void;
  resolvedTheme?: 'light' | 'dark';
  onToggleTheme?: () => void;
  isGuest?: boolean;
  onOpenAuth?: () => void;
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{
  id: NavTab;
  label: string;
  shortcut: string;
  Icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}> = [
  { id: 'home', label: 'Today', shortcut: '1', Icon: Home },
  { id: 'calendar', label: 'Calendar', shortcut: '2', Icon: CalendarDays },
  { id: 'upcoming', label: 'Inbox', shortcut: '3', Icon: ListTodo },
  { id: 'dashboard', label: 'Dashboard', shortcut: '4', Icon: LayoutDashboard },
];

/**
 * Clean 5-slot mobile-first task planner shell:
 * - Desktop (>= 1024px): left sidebar with Add Task + Today, Calendar, Inbox, Settings.
 * - Mobile (< 1024px): symmetrical 5-slot dock: Today | Calendar | (+) | Inbox | Settings.
 */
export const AppShell: React.FC<AppShellProps> = ({
  activeTab,
  onSelectTab,
  onOpenCapture,
  captureOpen = false,
  user,
  avatarUrl,
  isOnline,
  lastSyncedAt,
  viewMode = 'desktop',
  isPro = false,
  onOpenPaywall,
  onOpenShortcuts,
  onOpenFeedback,
  onOpenInstallGuide,
  hideBottomDock = false,
  hideTopHeader = false,
  focusMiniBar,
  sidebarFocusMiniBar,
  canUndo = false,
  canRedo = false,
  undoLabel,
  redoLabel,
  onUndo,
  onRedo,
  resolvedTheme = 'light',
  onToggleTheme,
  isGuest = false,
  onOpenAuth,
  children,
}) => {
  const mainRef = React.useRef<HTMLElement | null>(null);
  const prevTabRef = React.useRef<NavTab>(activeTab);
  const tabOrder: readonly NavTab[] = ['home', 'calendar', 'upcoming', 'dashboard'];
  const tabDirection =
    tabOrder.indexOf(activeTab) >= tabOrder.indexOf(prevTabRef.current) ? 1 : -1;

  React.useEffect(() => {
    prevTabRef.current = activeTab;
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
      <motion.button
        key={id}
        type="button"
        whileTap={{ scale: 0.92 }}
        transition={SPRING_SNAPPY}
        onPointerEnter={prefetchWorkspaceTabs}
        onClick={() => {
          triggerHaptic('select');
          playSfx('swipe');
          onSelectTab(id);
        }}
        aria-current={active ? 'page' : undefined}
        className={`relative min-w-0 min-h-[52px] py-1 flex flex-col items-center justify-center gap-1 rounded-2xl transition-colors cursor-pointer ${
          active ? 'text-[#4332C8]' : 'text-[#8486A1] hover:text-[#1A1B2E]'
        }`}
      >
        <span className="relative w-11 h-7 rounded-full flex items-center justify-center">
          {active && (
            <motion.span
              layoutId="mobile-nav-active-pill"
              transition={SPRING_SNAPPY}
              className="absolute inset-0 rounded-full bg-[#ECE9FF]"
            />
          )}
          <motion.span
            animate={{ scale: active ? 1.08 : 1, y: active ? -0.5 : 0 }}
            transition={SPRING_BOUNCE}
            className="relative z-10 flex items-center justify-center"
          >
            <Icon className="w-[19px] h-[19px]" strokeWidth={active ? 2.4 : 2} />
          </motion.span>
        </span>
        <span
          className={`text-[10px] leading-none whitespace-nowrap tracking-tight transition-colors ${
            active ? 'font-extrabold text-[#4332C8]' : 'font-semibold'
          }`}
        >
          {label}
        </span>
      </motion.button>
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

            {/* Primary Action: + Add Task / Event / Reminder */}
            <motion.button
              type="button"
              disabled={!isOnline}
              whileHover={{ y: -1.5, scale: 1.01 }}
              whileTap={{ scale: 0.96 }}
              transition={SPRING_BOUNCE}
              onClick={() => {
                triggerHaptic('tap');
                playSfx('click');
                onOpenCapture();
              }}
              className="w-full min-h-[46px] px-3.5 rounded-2xl bg-[#FBC94A] hover:bg-[#F5BE32] disabled:opacity-50 text-[#1A1B2E] font-extrabold text-sm border-b-[3px] border-[#D49D1F] shadow-sm inline-flex items-center justify-between gap-2 transition-colors cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                <motion.span
                  animate={{ rotate: captureOpen ? 45 : 0 }}
                  transition={SPRING_BOUNCE}
                  className="inline-flex items-center justify-center"
                >
                  <Plus className="w-4 h-4" strokeWidth={2.8} />
                </motion.span>
                <span>Add Item</span>
              </span>
              <kbd className="px-1.5 py-0.5 rounded-md bg-black/10 text-[10px] font-extrabold text-[#1A1B2E]">
                N
              </kbd>
            </motion.button>

            {/* Contextual Undo / Redo Bar (appears automatically after edits, deletes, or check-offs) */}
            <AnimatePresence>
              {(canUndo || canRedo) && onUndo && onRedo && (
                <motion.div
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={SPRING_SNAPPY}
                  data-testid="sidebar-undo-redo"
                  className="grid grid-cols-2 gap-1.5"
                >
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.95 }}
                    disabled={!canUndo}
                    onClick={() => {
                      triggerHaptic('tap');
                      onUndo();
                    }}
                    title={undoLabel ? `Undo: ${undoLabel} (Ctrl+Z)` : 'Undo (Ctrl+Z)'}
                    aria-label={undoLabel ? `Undo ${undoLabel}` : 'Undo last change'}
                    className="min-h-[34px] px-2.5 rounded-xl bg-[#F4F2FF] hover:bg-[#E7E2FF] disabled:opacity-35 text-[#4332C8] text-[11px] font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                    <span>Undo</span>
                  </motion.button>
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.95 }}
                    disabled={!canRedo}
                    onClick={() => {
                      triggerHaptic('tap');
                      onRedo();
                    }}
                    title={redoLabel ? `Redo: ${redoLabel} (Ctrl+Shift+Z)` : 'Redo (Ctrl+Shift+Z)'}
                    aria-label={redoLabel ? `Redo ${redoLabel}` : 'Redo last undone change'}
                    className="min-h-[34px] px-2.5 rounded-xl bg-[#F4F2FF] hover:bg-[#E7E2FF] disabled:opacity-35 text-[#4332C8] text-[11px] font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                  >
                    <RotateCw className="w-3.5 h-3.5 shrink-0" />
                    <span>Redo</span>
                  </motion.button>
                </motion.div>
              )}
            </AnimatePresence>

            {/* 4 Primary Task Planner Tabs */}
            <nav aria-label="Primary navigation" className="space-y-1">
              {NAV_ITEMS.map(({ id, label, shortcut, Icon }) => {
                const active = activeTab === id;
                return (
                  <motion.button
                    key={id}
                    type="button"
                    whileTap={{ scale: 0.98 }}
                    transition={SPRING_SNAPPY}
                    onClick={() => {
                      triggerHaptic('select');
                      onSelectTab(id);
                    }}
                    aria-current={active ? 'page' : undefined}
                    className={`relative w-full min-h-[44px] px-3.5 rounded-2xl flex items-center justify-between gap-2 text-sm transition-colors cursor-pointer ${
                      active
                        ? 'text-white font-extrabold'
                        : 'text-[#52546E] hover:bg-[#F5F4FD] hover:text-[#1A1B2E] font-bold'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="desktop-nav-active-bg"
                        transition={SPRING_SNAPPY}
                        className="absolute inset-0 rounded-2xl bg-[#5B4BE7] shadow-sm shadow-[#5B4BE7]/22"
                      />
                    )}
                    <span className="relative z-10 flex items-center gap-3 min-w-0">
                      <Icon className="w-[18px] h-[18px] shrink-0" strokeWidth={active ? 2.4 : 2} />
                      <span className="whitespace-nowrap truncate">{label}</span>
                    </span>
                    <kbd
                      aria-hidden="true"
                      className={`relative z-10 px-1.5 py-0.5 rounded-md text-[10px] font-bold tabular-nums shrink-0 ${
                        active
                          ? 'bg-white/20 text-white'
                          : 'bg-[#F3F1FC] text-[#8486A1]'
                      }`}
                    >
                      {shortcut}
                    </kbd>
                  </motion.button>
                );
              })}
            </nav>
          </div>

          {/* Bottom User & Pro Controls */}
          <div className="space-y-2.5 pt-3 border-t border-[#F0EFFA]">
            <AnimatePresence>{sidebarFocusMiniBar ?? focusMiniBar}</AnimatePresence>

            {!isInstalled && (isInstallable || onOpenInstallGuide) && (
              <button
                type="button"
                onClick={() => {
                  if (isInstallable) {
                    void install();
                  } else {
                    onOpenInstallGuide?.();
                  }
                }}
                data-testid="sidebar-install-btn"
                className="w-full min-h-[38px] px-3 rounded-xl bg-[#FFF6DA] hover:bg-[#FDEBA8] border border-[#F3DC96] text-[#1A1B2E] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Install Prioritize</span>
              </button>
            )}

            {onOpenFeedback && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('tap');
                  onOpenFeedback();
                }}
                data-testid="sidebar-feedback-btn"
                className="w-full min-h-[38px] px-3 rounded-xl bg-[#F7F6FF] hover:bg-[#ECE9FF] border border-[#E6E2F8] text-[#4332C8] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
              >
                <MessageSquarePlus className="w-3.5 h-3.5" />
                <span>Send Feedback</span>
              </button>
            )}

            {onOpenPaywall && isPro && (
              <button
                type="button"
                onClick={onOpenPaywall}
                className="w-full min-h-[38px] px-3 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer bg-[#E6F6EE] text-[#1E7A4F] border border-[#BFE6D2]"
              >
                <Crown className="w-3.5 h-3.5" />
                <span>Prioritize Pro Active</span>
              </button>
            )}

            <button
              type="button"
              data-testid={isGuest ? 'guest-profile-save-btn' : 'user-profile-chip'}
              onClick={() => {
                if (isGuest && onOpenAuth) {
                  onOpenAuth();
                  return;
                }
                onSelectTab('dashboard');
              }}
              className="w-full flex items-center gap-2.5 p-2 rounded-2xl hover:bg-[#F7F6FF] dark:hover:bg-[#1E223D] transition text-left cursor-pointer"
            >
              <span className="w-9 h-9 rounded-xl bg-[#ECE9FF] text-[#4332C8] font-extrabold text-xs flex items-center justify-center shrink-0 overflow-hidden">
                {user.avatarUrl || avatarUrl ? (
                  <img
                    src={user.avatarUrl || avatarUrl}
                    alt={`${user.displayName} avatar`}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  initials
                )}
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-extrabold text-[#1A1B2E] dark:text-[#F4F5FF] truncate">
                  {user.displayName}
                </div>
                <div
                  className={`text-[11px] font-semibold truncate ${
                    isGuest
                      ? 'text-[#5B4BE7] dark:text-[#B5ACFF]'
                      : 'text-[#767894] dark:text-[#9CA0C4]'
                  }`}
                >
                  {isGuest ? 'Guest · Tap to save' : 'All tools free'}
                </div>
              </div>
            </button>

            {onToggleTheme && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('tap');
                  onToggleTheme();
                }}
                aria-label={
                  resolvedTheme === 'dark'
                    ? 'Switch to Light theme'
                    : 'Switch to Obsidian Midnight dark theme'
                }
                data-testid="sidebar-theme-toggle"
                className="w-full min-h-[36px] px-2.5 rounded-xl text-[11px] font-bold text-[#52546E] hover:text-[#1A1B2E] hover:bg-[#F5F4FD] flex items-center justify-between gap-2 transition cursor-pointer"
              >
                <span className="inline-flex items-center gap-2">
                  {resolvedTheme === 'dark' ? (
                    <Sun className="w-3.5 h-3.5 text-[#FBC94A]" />
                  ) : (
                    <Moon className="w-3.5 h-3.5 text-[#5B4BE7]" />
                  )}
                  <span>
                    {resolvedTheme === 'dark' ? 'Light Theme' : 'Obsidian Dark'}
                  </span>
                </span>
                <span className="text-[10px] font-extrabold text-[#767894]">
                  {resolvedTheme === 'dark' ? 'On' : 'Try'}
                </span>
              </button>
            )}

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
            className={`shrink-0 z-20 bg-[#F7F6FF]/95 backdrop-blur-md border-b border-[#EAE7F8] px-3 h-14 flex items-center justify-between ${
              isDesktopShell ? 'lg:hidden' : ''
            }`}
          >
            <button
              type="button"
              onClick={() => onSelectTab('home')}
              className="min-h-[40px] px-1.5 -ml-1 flex items-center gap-2 rounded-xl cursor-pointer"
            >
              <BrandMark size={26} />
              <span className="text-sm font-extrabold tracking-tight text-[#1A1B2E]">
                Prioritize
              </span>
            </button>
            <div className="flex items-center gap-1.5">
              {(canUndo || canRedo) && onUndo && onRedo && (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={!canUndo}
                    onClick={() => {
                      triggerHaptic('tap');
                      onUndo();
                    }}
                    aria-label={undoLabel ? `Undo ${undoLabel}` : 'Undo'}
                    title={undoLabel ? `Undo: ${undoLabel}` : 'Undo'}
                    className="w-10 h-10 rounded-full bg-[#ECE9FF] hover:bg-[#DFDAFF] disabled:opacity-35 text-[#4332C8] flex items-center justify-center transition cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={!canRedo}
                    onClick={() => {
                      triggerHaptic('tap');
                      onRedo();
                    }}
                    aria-label={redoLabel ? `Redo ${redoLabel}` : 'Redo'}
                    title={redoLabel ? `Redo: ${redoLabel}` : 'Redo'}
                    className="w-10 h-10 rounded-full bg-[#ECE9FF] hover:bg-[#DFDAFF] disabled:opacity-35 text-[#4332C8] flex items-center justify-center transition cursor-pointer"
                  >
                    <RotateCw className="w-4 h-4" />
                  </button>
                </div>
              )}

              {onOpenFeedback && (
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('tap');
                    onOpenFeedback();
                  }}
                  aria-label="Send Feedback"
                  data-testid="mobile-header-feedback-btn"
                  className="min-h-[38px] px-3 rounded-full bg-[#ECE9FF] hover:bg-[#DFDAFF] text-[#4332C8] text-[11px] font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer"
                >
                  <MessageSquarePlus className="w-3.5 h-3.5" />
                  <span>Feedback</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => onSelectTab('dashboard')}
                aria-label={`Open ${user.displayName}'s dashboard and profile`}
                className="w-10 h-10 rounded-full bg-[#ECE9FF] text-[#5B4BE7] font-extrabold text-xs flex items-center justify-center overflow-hidden cursor-pointer shrink-0"
              >
                {user.avatarUrl || avatarUrl ? (
                  <img
                    src={user.avatarUrl || avatarUrl}
                    alt={`${user.displayName} avatar`}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  initials
                )}
              </button>
            </div>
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
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, x: tabDirection * 18 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.2, ease: EASE_PREMIUM }}
            className={isDesktopShell ? 'lg:max-w-[1160px] xl:max-w-[1220px] lg:mx-auto w-full' : 'w-full'}
          >
            {children}
          </motion.div>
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
              {renderMobileTab('home', 'Today', Home)}
              {renderMobileTab('calendar', 'Calendar', CalendarDays)}

              {/* Exact Mathematical Center: Elevated Golden Yellow Circular '+' Add Item FAB */}
              <div className="flex items-center justify-center -mt-6">
                <motion.button
                  type="button"
                  disabled={!isOnline}
                  whileHover={{ scale: 1.07, y: -2 }}
                  whileTap={{ scale: 0.86, y: 1 }}
                  animate={{
                    scale: captureOpen ? 0.92 : 1,
                    y: captureOpen ? 2 : 0,
                  }}
                  transition={SPRING_BOUNCE}
                  onPointerEnter={prefetchCoreSheets}
                  onPointerDown={prefetchCoreSheets}
                  onClick={() => {
                    triggerHaptic('tap');
                    playSfx('click');
                    onOpenCapture();
                  }}
                  aria-label="Add a task or fixed event"
                  className="w-[56px] h-[56px] rounded-full bg-linear-to-br from-[#FBC94A] via-[#F7BE32] to-[#E6A414] hover:brightness-105 disabled:opacity-50 text-[#1A1B2E] border-b-[3px] border-[#C98E0E] shadow-[0_12px_26px_-4px_rgba(235,175,28,0.58)] ring-[5px] ring-[#F7F6FF] flex items-center justify-center transition-colors cursor-pointer"
                >
                  <motion.span
                    animate={{ rotate: captureOpen ? 45 : 0 }}
                    transition={SPRING_BOUNCE}
                    className="inline-flex items-center justify-center"
                  >
                    <Plus className="w-6 h-6" strokeWidth={2.9} />
                  </motion.span>
                </motion.button>
              </div>

              {renderMobileTab('upcoming', 'Inbox', ListTodo)}
              {renderMobileTab('dashboard', 'Dashboard', LayoutDashboard)}
            </nav>
          </div>
        )}
      </div>
    </div>
  );
};
