import React, { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  ArrowRight,
  AudioLines,
  Calendar,
  Menu,
  RefreshCw,
  Target,
  X,
} from 'lucide-react';
import {
  QUICK_ACTION_MODES,
  buildAppLaunchQuery,
  formatCountdownClock,
  type InstallPlatformTab,
  type QuickActionModeId,
} from '../../domain/websiteDemo';
import { HeroOrbitalBackdrop } from './HeroOrbitalBackdrop';

const NAV_ITEMS = [
  { href: '#system', label: 'System' },
  { href: '#charlie-blue', label: 'Charlie Blue' },
  { href: '#for-you', label: 'For You' },
  { href: '#pricing', label: 'Pricing' },
] as const;

const MODE_ICON_MAP: Record<QuickActionModeId, React.ComponentType<{ className?: string }>> = {
  timeline: Calendar,
  focus: Target,
  rhythms: RefreshCw,
  voice: AudioLines,
};

interface WebsiteHeaderProps {
  onOpenApp: (query?: string) => void;
  isSignedIn: boolean;
  onOpenSignIn?: () => void;
}

export const WebsiteHeader: React.FC<WebsiteHeaderProps> = ({
  onOpenApp,
  isSignedIn,
  onOpenSignIn,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <header className="relative z-30 px-5 sm:px-8 lg:px-12 py-3.5 sm:py-4 border-b border-indigo-950/[0.05]">
      <div className="flex items-center justify-between gap-4 sm:gap-6">
        {/* Zone 1: Purple P mark + Brand */}
        <a
          href="#top"
          className="min-h-[44px] sm:min-h-[36px] inline-flex items-center gap-2.5 font-['Plus_Jakarta_Sans'] text-[18px] font-extrabold tracking-[-0.03em] text-[#151628] whitespace-nowrap shrink-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5B4BE7] focus-visible:ring-offset-2"
        >
          <span
            aria-hidden="true"
            className="w-7 h-7 rounded-lg bg-[#5B4BE7] text-white inline-flex items-center justify-center text-sm font-extrabold shadow-[0_4px_12px_rgba(91,75,231,0.3)]"
          >
            P
          </span>
          <span>Prioritize</span>
        </a>

        {/* Zone 2: Center single-line navigation */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-6 text-[13.5px] font-semibold text-[#4A4C66]"
        >
          {NAV_ITEMS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="min-h-[36px] px-1.5 inline-flex items-center hover:text-[#151628] transition-colors whitespace-nowrap shrink-0 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5B4BE7] focus-visible:ring-offset-2"
            >
              {item.label}
            </a>
          ))}
        </nav>

        {/* Zone 3: Single Primary Action + Mobile toggle */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onOpenApp()}
            data-testid="navbar-open-app"
            className="min-h-[44px] sm:min-h-[38px] px-4 sm:px-5 rounded-full bg-[#5B4BE7] hover:bg-[#4938D6] text-white text-xs sm:text-[13px] font-bold inline-flex items-center gap-1.5 shadow-[0_6px_18px_rgba(91,75,231,0.28)] transition whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#151628] focus-visible:ring-offset-2 focus-visible:ring-offset-white"
          >
            <span>{isSignedIn ? 'My Timeline' : 'Open App'}</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-nav-drawer"
            className="md:hidden w-11 h-11 rounded-xl border border-indigo-950/15 text-[#151628] flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5B4BE7] focus-visible:ring-offset-2"
          >
            {mobileMenuOpen ? (
              <X className="w-5 h-5" aria-hidden="true" />
            ) : (
              <Menu className="w-5 h-5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Clean Mobile Drawer */}
      {mobileMenuOpen && (
        <nav
          id="mobile-nav-drawer"
          aria-label="Mobile navigation"
          className="md:hidden mt-3 pt-3 border-t border-indigo-950/[0.08] flex flex-col gap-1"
        >
          {NAV_ITEMS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              onClick={() => setMobileMenuOpen(false)}
              className="min-h-[44px] px-2 flex items-center text-sm font-bold text-[#1F2138] hover:text-[#5B4BE7] rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5B4BE7]"
            >
              {item.label}
            </a>
          ))}
          {!isSignedIn && onOpenSignIn && (
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onOpenSignIn();
              }}
              className="min-h-[44px] px-2 flex items-center text-left text-sm font-bold text-[#4B3CD6] rounded-lg cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5B4BE7]"
            >
              Sign in
            </button>
          )}
        </nav>
      )}
    </header>
  );
};

interface HeroShowcaseSectionProps {
  onOpenApp: (query?: string) => void;
  onOpenInstall: (tab?: InstallPlatformTab) => void;
}

export const HeroShowcaseSection: React.FC<HeroShowcaseSectionProps> = ({
  onOpenApp,
  onOpenInstall,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const [draftInput, setDraftInput] = useState('');
  const [activeModeId, setActiveModeId] = useState<QuickActionModeId>('timeline');
  const [countdownSeconds, setCountdownSeconds] = useState(24 * 60 + 59);
  const [scrollParallaxY, setScrollParallaxY] = useState(0);
  const [desktopShotFailed, setDesktopShotFailed] = useState(false);
  const [mobileShotFailed, setMobileShotFailed] = useState(false);

  // Subtle ticking tabular-nums clock for Hero live countdown pill
  useEffect(() => {
    if (prefersReducedMotion) return;
    const id = window.setInterval(() => {
      setCountdownSeconds((prev) => (prev <= 1 ? 24 * 60 + 59 : prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [prefersReducedMotion]);

  // Subtle 0.12x GPU-only parallax for hero product showcase
  useEffect(() => {
    if (prefersReducedMotion) return;
    let rafId = 0;
    const onScroll = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        const y = Math.min(260, Math.max(0, window.scrollY));
        setScrollParallaxY(Math.round(y * 0.12 * 10) / 10);
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [prefersReducedMotion]);

  const activeMode =
    QUICK_ACTION_MODES.find((item) => item.id === activeModeId) ?? QUICK_ACTION_MODES[0];

  const handleHeroSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const query = buildAppLaunchQuery({ draft: draftInput });
    onOpenApp(query || undefined);
  };

  const handleQuickTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
    let nextIdx = idx;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % QUICK_ACTION_MODES.length;
    else if (e.key === 'ArrowLeft')
      nextIdx = (idx - 1 + QUICK_ACTION_MODES.length) % QUICK_ACTION_MODES.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = QUICK_ACTION_MODES.length - 1;
    else return;

    e.preventDefault();
    const nextMode = QUICK_ACTION_MODES[nextIdx];
    setActiveModeId(nextMode.id);
    const nextBtn = document.getElementById(`quick-tab-${nextMode.id}`);
    nextBtn?.focus();
  };

  return (
    <section
      aria-labelledby="hero-heading"
      className="px-5 sm:px-8 lg:px-12 pt-8 sm:pt-10 pb-6"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
        {/* Left Hero Copy & Interactive Capture Pill */}
        <div className="lg:col-span-6 space-y-5">
          <p className="text-[11px] font-bold tracking-[0.11em] uppercase text-[#565872]">
            FOUNDING COHORT · FREE FOR FIRST 50
          </p>

          <h1
            id="hero-heading"
            className="font-['Plus_Jakarta_Sans'] font-extrabold text-[clamp(1.95rem,3.45vw,2.95rem)] tracking-[-0.03em] leading-[1.1] text-[#151628]"
          >
            <span className="lg:whitespace-nowrap">Turn Overloaded Days</span>
            <br />
            <span className="inline-flex flex-wrap items-center gap-x-2">
              <span>Into Calm</span>
              <span className="relative inline-flex items-center align-baseline">
                <span className="inline-block bg-[#F5C443] text-[#151628] px-3 py-0.5 rounded-[12px] -rotate-2 shadow-[0_6px_16px_rgba(245,196,67,0.3)]">
                  Action
                </span>
                {/* Two subtle twinkling gold SVG stars */}
                <motion.svg
                  width="26"
                  height="24"
                  viewBox="0 0 26 24"
                  fill="none"
                  aria-hidden="true"
                  className="ml-1 -mt-4 shrink-0"
                  animate={
                    prefersReducedMotion
                      ? { opacity: 1 }
                      : { opacity: [0.7, 1, 0.7], scale: [0.94, 1.08, 0.94] }
                  }
                  transition={{ repeat: Infinity, duration: 2.6, ease: 'easeInOut' }}
                >
                  <path
                    d="M9 1L10.7 6.3L16 8L10.7 9.7L9 15L7.3 9.7L2 8L7.3 6.3Z"
                    fill="#F5C443"
                  />
                  <path
                    d="M21 12L21.9 14.7L24.6 15.6L21.9 16.5L21 19.2L20.1 16.5L17.4 15.6L20.1 14.7Z"
                    fill="#F5C443"
                  />
                </motion.svg>
              </span>
            </span>
          </h1>

          <p className="text-base sm:text-[17px] font-medium text-[#4A4C66] max-w-[40ch] leading-relaxed">
            One calm visual timeline for your entire life.
          </p>

          {/* Interactive Rounded Pill Input Bar */}
          <form
            onSubmit={handleHeroSubmit}
            className="rounded-full bg-white border border-indigo-950/15 shadow-[0_10px_28px_rgba(21,22,40,0.08)] p-1.5 pl-4 sm:pl-5 flex items-center gap-2 max-w-[445px] focus-within:border-[#5B4BE7] focus-within:ring-2 focus-within:ring-[#5B4BE7]/25 transition"
          >
            <label htmlFor="hero-mind-input" className="sr-only">
              What is weighing on your mind?
            </label>
            <input
              id="hero-mind-input"
              type="text"
              value={draftInput}
              onChange={(e) => setDraftInput(e.target.value)}
              placeholder="What is weighing on your mind?"
              maxLength={120}
              className="flex-1 min-w-0 min-h-[44px] sm:min-h-[38px] bg-transparent text-sm font-medium text-[#151628] placeholder:text-[#595B75] focus:outline-none"
            />
            <button
              type="submit"
              data-testid="hero-plan-free-btn"
              className="min-h-[44px] sm:min-h-[38px] px-4 sm:px-5 rounded-full bg-[#5B4BE7] hover:bg-[#4938D6] text-white text-xs sm:text-[13px] font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#151628] focus-visible:ring-offset-2 focus-visible:ring-offset-white"
            >
              <span>Plan Free</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </form>

          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs font-medium text-[#595B75]">
            <span>Free for our first 50 testers</span>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => onOpenInstall('android')}
              data-testid="hero-install-link"
              className="min-h-[44px] sm:min-h-[28px] px-1 inline-flex items-center font-semibold text-[#4B3CD6] hover:text-[#3728B8] hover:underline rounded-md cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5B4BE7] focus-visible:ring-offset-2"
            >
              Or install on iOS &amp; Android ↓
            </button>
          </div>
        </div>

        {/* Right Column: Layered Frameless Desktop + Mobile Screenshots over Orbital Sun-to-Moon Backdrop */}
        <div className="lg:col-span-6 relative py-8 sm:py-10 lg:py-8 px-3 sm:px-6">
          <HeroOrbitalBackdrop />

          {/* Parallax Wrapper (GPU-only translate3d) */}
          <div
            className="relative z-10 mx-auto max-w-[480px]"
            style={{
              transform: prefersReducedMotion
                ? undefined
                : `translate3d(0, ${-scrollParallaxY}px, 0)`,
            }}
          >
            {/* Frameless Desktop Workspace Screenshot */}
            <div className="relative pr-6 sm:pr-10 pb-3">
              {desktopShotFailed ? (
                <div className="aspect-[16/10] rounded-2xl bg-[#F4F2FE] border border-indigo-950/10 p-6 flex flex-col justify-center">
                  <div className="text-sm font-extrabold text-[#151628]">Prioritize Desktop Timeline</div>
                  <p className="text-xs text-[#4A4C66] mt-1">
                    Visual day timeline, Inbox Queue, and real-time open capacity.
                  </p>
                </div>
              ) : (
                <img
                  src="/screenshots/desktop-workspace.png"
                  alt="Prioritize desktop workspace displaying today's visual timeline, inbox queue, and day capacity"
                  width={1280}
                  height={720}
                  referrerPolicy="no-referrer"
                  onError={() => setDesktopShotFailed(true)}
                  className="w-full h-auto rounded-2xl border border-indigo-950/10 shadow-[0_22px_54px_rgba(21,22,40,0.16)] block bg-white"
                />
              )}

              {/* Live Ticking Tabular-Nums Countdown Pill (unobstructed bottom-left float) */}
              <div
                aria-label="Live focus session countdown preview"
                className="absolute -bottom-1 left-3 z-20 rounded-full bg-white/95 border border-indigo-950/10 px-3 py-1 shadow-[0_8px_20px_rgba(21,22,40,0.1)] flex items-center gap-2 text-[11px]"
              >
                <span className="font-semibold text-[#4A4C66]">Focus block</span>
                <span className="font-['JetBrains_Mono'] font-bold text-[#4B3CD6] tabular-nums">
                  {formatCountdownClock(countdownSeconds)}
                </span>
              </div>

              {/* Layered Frameless Mobile Timeline Screenshot */}
              <div className="absolute -bottom-5 right-1 w-[26.5%] max-w-[126px]">
                {mobileShotFailed ? (
                  <div className="aspect-[9/19] rounded-[18px] bg-[#151628] text-white p-3 flex items-center justify-center text-center text-[11px] font-bold shadow-xl">
                    Mobile Timeline
                  </div>
                ) : (
                  <img
                    src="/screenshots/mobile-timeline.png"
                    alt="Prioritize mobile app screen showing protected morning meals and focus blocks"
                    width={390}
                    height={844}
                    referrerPolicy="no-referrer"
                    onError={() => setMobileShotFailed(true)}
                    className="w-full h-auto rounded-[16px] border-2 border-white shadow-[0_18px_40px_rgba(21,22,40,0.24)] block bg-white"
                  />
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 3. FLOATING QUICK-ACTION BAR */}
      <div className="mt-8 max-w-2xl mx-auto">
        <div className="rounded-2xl sm:rounded-full bg-white border border-indigo-950/10 shadow-[0_12px_32px_rgba(21,22,40,0.08)] p-2 sm:p-1.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-1.5">
          <div
            role="tablist"
            aria-label="Choose Prioritize quick mode"
            className="grid grid-cols-2 sm:flex sm:flex-nowrap items-center gap-1 flex-1 min-w-0"
          >
            {QUICK_ACTION_MODES.map((mode, idx) => {
              const Icon = MODE_ICON_MAP[mode.id];
              const isActive = mode.id === activeModeId;
              return (
                <button
                  key={mode.id}
                  id={`quick-tab-${mode.id}`}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  aria-controls="quick-action-panel"
                  tabIndex={isActive ? 0 : -1}
                  onClick={() => setActiveModeId(mode.id)}
                  onKeyDown={(e) => handleQuickTabKeyDown(e, idx)}
                  className={`relative min-h-[44px] sm:min-h-[36px] px-3 sm:px-3.5 rounded-xl sm:rounded-full text-xs font-bold inline-flex items-center justify-center sm:justify-start gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5B4BE7] focus-visible:ring-offset-1 ${
                    isActive ? 'text-[#151628]' : 'text-[#52546E] hover:text-[#151628]'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="quick-action-active-pill"
                      transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                      className="absolute inset-0 rounded-xl sm:rounded-full bg-[#F3F1FF] border border-[#5B4BE7]/25"
                      aria-hidden="true"
                    />
                  )}
                  <Icon
                    className={`relative z-10 w-3.5 h-3.5 shrink-0 ${
                      isActive ? 'text-[#4B3CD6]' : 'text-[#595B75]'
                    }`}
                  />
                  <span className="relative z-10">{mode.label}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() =>
              onOpenApp(
                buildAppLaunchQuery({
                  draft: draftInput,
                  modeQuery: activeMode.query,
                }) || undefined
              )
            }
            data-testid="quick-action-launch-btn"
            className="w-full sm:w-auto min-h-[44px] sm:min-h-[36px] px-5 rounded-xl sm:rounded-full bg-[#F5C443] hover:bg-[#EBB629] text-[#151628] text-xs font-extrabold whitespace-nowrap shrink-0 shadow-2xs transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#151628] focus-visible:ring-offset-2 focus-visible:ring-offset-white"
          >
            Launch
          </button>
        </div>
        <p
          id="quick-action-panel"
          role="tabpanel"
          aria-labelledby={`quick-tab-${activeModeId}`}
          className="text-center text-[11.5px] font-medium text-[#595B75] mt-2"
        >
          {activeMode.hint}
        </p>
      </div>
    </section>
  );
};
