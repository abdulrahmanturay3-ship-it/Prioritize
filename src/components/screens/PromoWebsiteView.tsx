import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowRight,
  BellRing,
  Clock,
  Download,
  Lock,
  MessageSquareHeart,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import { CharlieBlue, CharlieMicroIcon, type CharlieMood } from '../CharlieBlue';
import { DailyProgressRing, TopographicContourOverlay } from '../artwork/TopographicHeroCanvas';
import { HeroTimelineStage } from '../website/HeroTimelineStage';
import { MobileInstallShowcase } from '../website/MobileInstallShowcase';
import { WebsiteStorySections } from '../website/WebsiteStorySections';
import { InstallPrioritizeModal } from '../InstallPrioritizeModal';
import { computeCharlieGazeVector, type CharlieThoughtIcon } from '../../domain/charlieBehavior';
import {
  PAIN_SCENARIOS,
  applyLiveTimeShift,
  formatClockMinutes,
  formatCountdownClock,
  formatDurationCompact,
  getPainScenarioById,
  type DemoTimelineBlock,
  type PainScenarioId,
} from '../../domain/websiteDemo';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import { EASE_PREMIUM, SPRING_SNAPPY } from '../../lib/microInteractions';
import { playSfx } from '../../lib/appSfx';

interface PromoWebsiteViewProps {
  onOpenApp: () => void;
  onOpenLegal: (tab: 'privacy' | 'terms') => void;
  isSignedIn?: boolean;
  userDisplayName?: string;
  onSignInGoogle?: () => void;
}

type ScreenshotTabId = 'timeline' | 'charlie' | 'desktop';

const SCREENSHOT_TABS: ReadonlyArray<{
  id: ScreenshotTabId;
  label: string;
  src: string;
  aspect: 'mobile' | 'desktop';
  caption: string;
  detail: string;
}> = [
  {
    id: 'timeline',
    label: 'Today Timeline',
    src: '/screenshots/mobile-timeline.png',
    aspect: 'mobile',
    caption: 'One calm 24-hour flow for your real waking hours.',
    detail:
      'Live countdown on your active block, protected family & meal anchors, one-tap Focus timer, and Obsidian Midnight dark mode.',
  },
  {
    id: 'charlie',
    label: 'Charlie Blue AI',
    src: '/screenshots/mobile-charlie.png',
    aspect: 'mobile',
    caption: 'Schedule-aware planning without staring at a blank chat.',
    detail:
      'Charlie spots unscheduled tasks, checks in gently when life interrupts a block, and learns your real daily rhythm over time.',
  },
  {
    id: 'desktop',
    label: 'Desktop Workspace',
    src: '/screenshots/desktop-workspace.png',
    aspect: 'desktop',
    caption: 'Full desktop command center with live Day Capacity.',
    detail:
      'See planned hours vs. open breathing room, drag inbox items onto your timeline, and undo any edit with Ctrl/⌘+Z.',
  },
];

const CHARLIE_DEMO_MOODS: ReadonlyArray<{
  id: CharlieMood;
  label: string;
  thoughtIcon: CharlieThoughtIcon;
  headline: string;
  note: string;
}> = [
  {
    id: 'greeting',
    label: 'Alive',
    thoughtIcon: 'happy',
    headline: 'Eyes locked on your day',
    note: 'Pure floating robot head that tracks gaze & slides when you tilt.',
  },
  {
    id: 'celebrating',
    label: 'Finished',
    thoughtIcon: 'finished',
    headline: 'Finished the job!',
    note: 'Flashes a crisp green tick micro-icon + celebratory ping chime.',
  },
  {
    id: 'hurry',
    label: 'Hurry',
    thoughtIcon: 'hurry',
    headline: 'Time’s ticking — hurry up!',
    note: 'Alerts you cleanly when a block runs behind schedule.',
  },
  {
    id: 'shock',
    label: 'Shock',
    thoughtIcon: 'shock',
    headline: 'Whoa — sudden jolt!',
    note: 'Reacts instantly to sharp phone bumps or surprise shifts.',
  },
  {
    id: 'confused',
    label: 'Confused',
    thoughtIcon: 'question',
    headline: 'Hmm? Moving me here?',
    note: 'Floating golden ? when dragged to a new perch on screen.',
  },
  {
    id: 'angry',
    label: 'Angry',
    thoughtIcon: 'angry',
    headline: 'Hey! Easy on the pokes!',
    note: 'Angled LED visor brows & puff when poked too quickly.',
  },
  {
    id: 'dizzy',
    label: 'Dizzy',
    thoughtIcon: 'dizzy',
    headline: 'Whoa — spinning!',
    note: 'Shake your phone and Charlie’s LED eyes spin into spirals.',
  },
  {
    id: 'sleepy',
    label: 'Sleepy',
    thoughtIcon: 'sleep',
    headline: 'Power-napping…',
    note: 'Settles down and naps calmly whenever you pause touching the app.',
  },
];

const REBALANCE_BASE_BLOCKS: readonly DemoTimelineBlock[] = [
  {
    id: 'rb-1',
    title: 'Deep focus priority block',
    startMinutes: 11 * 60 + 15,
    durationMinutes: 60,
    category: 'focus',
    protected: false,
    chimeLabel: 'Flexible focus',
  },
  {
    id: 'rb-2',
    title: 'Lunch & recharge anchor',
    startMinutes: 12 * 60 + 30,
    durationMinutes: 45,
    category: 'protected',
    protected: true,
    chimeLabel: 'Human boundary',
  },
  {
    id: 'rb-3',
    title: 'Work, admin & wrap-up',
    startMinutes: 14 * 60,
    durationMinutes: 60,
    category: 'routine',
    protected: false,
    chimeLabel: 'Auto-rebalanced',
  },
];

export const PromoWebsiteView: React.FC<PromoWebsiteViewProps> = ({
  onOpenApp,
  onOpenLegal,
  isSignedIn = false,
  userDisplayName,
  onSignInGoogle,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const { isInstallable, isInstalled, install } = usePWAInstall();

  // Progressive disclosure state (Hero stays calm & focused; simulator lives in Section 2)
  const [activeScenarioId, setActiveScenarioId] = useState<PainScenarioId>('messy-day');
  const [simulatorMode, setSimulatorMode] = useState<'chaos' | 'prioritize'>('prioritize');
  const [shiftMinutes, setShiftMinutes] = useState<0 | 30 | 60>(0);
  const [demoMood, setDemoMood] = useState<CharlieMood>('greeting');
  const [focusRunning, setFocusRunning] = useState(true);
  const [focusSeconds, setFocusSeconds] = useState(24 * 60 + 42);
  const [activeShot, setActiveShot] = useState<ScreenshotTabId>('timeline');
  const [heroClockSeconds, setHeroClockSeconds] = useState(44 * 60 + 50);
  const [heroGaze, setHeroGaze] = useState<{ x: number; y: number } | null>(null);
  const [heroPetted, setHeroPetted] = useState(false);
  const [installModalOpen, setInstallModalOpen] = useState(false);

  const [waitlistEmail, setWaitlistEmail] = useState('');
  const [waitlistPlatform, setWaitlistPlatform] = useState<'android' | 'ios' | 'web'>('android');
  const [waitlistSubmitting, setWaitlistSubmitting] = useState(false);
  const [waitlistSuccess, setWaitlistSuccess] = useState(false);
  const [waitlistError, setWaitlistError] = useState<string | null>(null);

  const heroCharlieRef = useRef<HTMLDivElement | null>(null);
  const heroPetTimerRef = useRef<number | null>(null);

  const firstName = userDisplayName?.trim().split(/\s+/)[0] || '';
  const activeScenario = useMemo(
    () => getPainScenarioById(activeScenarioId),
    [activeScenarioId]
  );

  const rebalancedBlocks = useMemo(
    () =>
      applyLiveTimeShift(REBALANCE_BASE_BLOCKS, shiftMinutes).sort(
        (a, b) => a.startMinutes - b.startMinutes
      ),
    [shiftMinutes]
  );

  const currentShot =
    SCREENSHOT_TABS.find((t) => t.id === activeShot) ?? SCREENSHOT_TABS[0];

  // Subtle live clock tick on Hero & Deep Focus cards
  useEffect(() => {
    if (prefersReducedMotion) return;
    const id = window.setInterval(() => {
      setHeroClockSeconds((prev) => (prev > 60 ? prev - 1 : 45 * 60));
      if (focusRunning) {
        setFocusSeconds((prev) => (prev > 60 ? prev - 1 : 25 * 60));
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [prefersReducedMotion, focusRunning]);

  // Subtle mouse gaze tracking for Charlie Blue on the Obsidian Hero card
  useEffect(() => {
    const handleMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const el = heroCharlieRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const vec = computeCharlieGazeVector({
        anchorX: rect.left + rect.width / 2,
        anchorY: rect.top + rect.height / 2,
        targetX: e.clientX,
        targetY: e.clientY,
      });
      setHeroGaze({ x: vec.x, y: vec.y });
    };
    window.addEventListener('pointermove', handleMove, { passive: true });
    return () => {
      window.removeEventListener('pointermove', handleMove);
      if (heroPetTimerRef.current) window.clearTimeout(heroPetTimerRef.current);
    };
  }, []);

  const focusPercent = Math.max(
    8,
    Math.min(100, Math.round(((25 * 60 - focusSeconds) / (25 * 60)) * 100) + 34)
  );

  const handleHeroDownloadClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted) return;
    }
    setInstallModalOpen(true);
  };

  const handleWaitlistSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = waitlistEmail.trim();
    if (!cleaned || !cleaned.includes('@')) {
      setWaitlistError('Please enter a valid email address.');
      return;
    }
    setWaitlistError(null);
    setWaitlistSubmitting(true);
    try {
      const res = await fetch('/api/public/early-access', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleaned, platform: waitlistPlatform }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; subscribed?: boolean };
      if (!res.ok) {
        setWaitlistError(data.error || 'Could not save your email right now.');
      } else {
        setWaitlistSuccess(true);
        setWaitlistEmail('');
      }
    } catch {
      setWaitlistError('Network error. Please check your connection and try again.');
    } finally {
      setWaitlistSubmitting(false);
    }
  };

  return (
    <div
      data-testid="promo-website-root"
      className="min-h-screen overflow-x-clip bg-[#FAF9FE] text-[#151628] selection:bg-[#FBC94A]/30 selection:text-[#151628]"
    >
      {/* Ultra-Clean Minimal 2-Edge Top Bar (Brand Left, Open App CTA Right — Zero Clutter) */}
      <header className="sticky top-0 z-40 bg-[#FAF9FE]/92 backdrop-blur-md border-b border-[#E6E4F4] text-[#151628]">
        <div className="max-w-[1200px] mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-4">
          <a
            href="#top"
            className="inline-flex items-center gap-2.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4F40E8] rounded-xl shrink-0"
          >
            <img
              src="/icon.svg"
              alt=""
              width={32}
              height={32}
              className="w-8 h-8 rounded-lg shrink-0"
            />
            <span className="font-['Plus_Jakarta_Sans'] text-[17px] font-extrabold tracking-tight text-[#151628] whitespace-nowrap">
              Prioritize
            </span>
          </a>

          <nav
            aria-label="Website sections"
            className="hidden md:flex items-center gap-6 text-xs font-bold text-[#52546E]"
          >
            <a href="#how-it-works" className="hover:text-[#4F40E8] transition whitespace-nowrap">
              How it works
            </a>
            <a href="#meet-charlie" className="hover:text-[#4F40E8] transition whitespace-nowrap">
              Charlie Blue
            </a>
            <a href="#habits" className="hover:text-[#4F40E8] transition whitespace-nowrap">
              Habits
            </a>
            <a href="#meet-the-founder" className="hover:text-[#4F40E8] transition whitespace-nowrap">
              Founder
            </a>
          </nav>

          <button
            type="button"
            onClick={onOpenApp}
            className="min-h-[40px] px-5 py-2 rounded-xl bg-[#4F40E8] hover:bg-[#3F31D4] text-white text-sm font-extrabold inline-flex items-center gap-2 shadow-[0_8px_20px_rgba(79,64,232,0.22)] transition cursor-pointer shrink-0 whitespace-nowrap"
          >
            <span>{isSignedIn ? 'Your Timeline' : 'Claim Beta Access'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </header>

      <main id="top">
        {/* SECTION 1: CRISP LIGHT HERO (Breathing, Calm, Founding Cohort Frame) */}
        <section className="relative overflow-hidden bg-[#FAF9FE] text-[#151628]">
          <div className="relative z-10 max-w-[1200px] mx-auto px-5 sm:px-8 pt-12 pb-16 lg:pt-18 lg:pb-22">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-12 items-center">
              {/* Left: Clean, Breathing Value Proposition */}
              <div className="lg:col-span-6 space-y-5">
                <div
                  data-testid="hero-founding-cohort-label"
                  className="inline-flex items-center gap-2 text-xs font-extrabold text-[#4F40E8] tracking-wide"
                >
                  <span className="w-2 h-2 rounded-full bg-[#4F40E8]" aria-hidden="true" />
                  <span>Prioritize Beta · Founding Cohort (50 Spots)</span>
                </div>

                <h1 className="font-['Plus_Jakarta_Sans'] text-[clamp(2.35rem,4.4vw,3.85rem)] font-extrabold tracking-tight leading-[1.06] text-[#151628] [text-wrap:balance]">
                  Stop carrying your entire day in your head.
                </h1>

                <p className="text-base sm:text-[17px] text-[#4B4D6B] leading-relaxed max-w-[54ch]">
                  You&apos;re not lazy—you&apos;re overloaded. When everything lives as scattered
                  thoughts and endless lists, your brain stays stuck in survival mode. Prioritize
                  turns mental noise into one calm, visual timeline in 60 seconds.
                </p>

                <div className="space-y-3 pt-1">
                  <div className="flex flex-wrap items-center gap-3">
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.97 }}
                      onClick={onOpenApp}
                      data-testid="hero-plan-tomorrow-cta"
                      className="min-h-[52px] px-7 py-3 rounded-xl bg-[#4F40E8] hover:bg-[#3F31D4] text-white text-sm sm:text-base font-extrabold inline-flex items-center gap-2.5 shadow-[0_14px_34px_rgba(79,64,232,0.26)] transition cursor-pointer"
                    >
                      <span>
                        {isSignedIn && firstName
                          ? `Continue as ${firstName}`
                          : 'Claim Free Beta Access'}
                      </span>
                      <ArrowRight className="w-4 h-4" />
                    </motion.button>

                    {!isInstalled && (
                      <button
                        type="button"
                        onClick={() => void handleHeroDownloadClick()}
                        data-testid="hero-install-phone-cta"
                        className="min-h-[52px] px-5 py-3 rounded-xl border border-[#DDD9F5] hover:border-[#4F40E8] bg-white hover:bg-[#F5F4FD] text-[#151628] text-sm font-bold inline-flex items-center gap-2 transition cursor-pointer"
                      >
                        <Download className="w-4 h-4 text-[#4F40E8]" />
                        <span>Install on Phone</span>
                      </button>
                    )}
                  </div>

                  <p className="text-xs font-bold text-[#5C5E7A]">
                    Works instantly on phone &amp; laptop · No credit card required
                    {!isSignedIn && onSignInGoogle && (
                      <>
                        {' · '}
                        <button
                          type="button"
                          onClick={onSignInGoogle}
                          className="text-[#4F40E8] hover:text-[#3A2BBF] font-extrabold underline underline-offset-4 transition cursor-pointer"
                        >
                          Sign in
                        </button>
                      </>
                    )}
                  </p>
                </div>

                {/* Founding 50 Lifetime Pro Access Frame */}
                <div
                  data-testid="hero-founding-access-callout"
                  className="rounded-2xl bg-white border border-[#E4DFF8] px-4 py-3 text-xs sm:text-[13px] font-semibold text-[#33279B] leading-relaxed shadow-[0_6px_20px_rgba(79,64,232,0.06)]"
                >
                  <span className="font-extrabold text-[#151628]">Free Founding Access</span> —
                  First 50 testers keep Pro features unlocked for life in exchange for honest
                  feedback.
                </div>
              </div>

              {/* Right: Crisp Light Prioritize Live Day Showcase (One Focused Focal Visual) */}
              <div className="lg:col-span-6">
                <div
                  data-testid="hero-light-showcase"
                  className="rounded-[28px] bg-white border border-[#E6E4F4] p-5 sm:p-6 shadow-[0_24px_64px_rgba(79,64,232,0.10)] space-y-4"
                >
                  {/* Card Top Status */}
                  <div className="flex items-center justify-between gap-4 pb-3 border-b border-[#F0EFFA]">
                    <div>
                      <div className="text-[11px] font-bold text-[#4F40E8] tracking-wide">
                        Human Boundaries First · Focus Around Them
                      </div>
                      <div className="font-['Plus_Jakarta_Sans'] text-lg font-extrabold text-[#151628] mt-0.5">
                        Work, home &amp; personal goals — in sync
                      </div>
                    </div>
                    <div className="rounded-2xl bg-[#151628] p-1.5 shrink-0">
                      <DailyProgressRing percent={72} size={58} strokeWidth={6} label="Pace" />
                    </div>
                  </div>

                  {/* Clean 3-Block Real-Life Timeline Preview */}
                  <div className="space-y-2.5">
                    <div className="rounded-2xl bg-[#F6FBF8] border border-[#D4ECDF] px-4 py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-[11px] font-bold text-[#1E7A4F] tabular-nums">
                          7:00 AM – 8:30 AM · Human Boundary
                        </div>
                        <div className="text-sm font-extrabold text-[#151628] truncate">
                          Wake Up, breakfast &amp; calm morning start
                        </div>
                      </div>
                      <Lock className="w-4 h-4 text-[#1E7A4F] shrink-0" />
                    </div>

                    <div className="rounded-2xl bg-gradient-to-r from-[#5B4BE7] to-[#4734CE] border border-[#7D71FF]/40 px-4 py-3.5 shadow-[0_14px_30px_rgba(79,64,232,0.25)] space-y-2.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-[11px] font-bold text-[#FFE484] tabular-nums">
                            10:00 AM – 11:00 AM · Live Task Focus
                          </div>
                          <div className="text-sm font-extrabold text-white truncate">
                            Deep focus on your #1 priority
                          </div>
                        </div>
                        <span className="rounded-lg bg-[#FBC94A] text-[#151628] px-2.5 py-1 text-xs font-extrabold tabular-nums shrink-0">
                          {formatCountdownClock(heroClockSeconds)}
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-white/20 overflow-hidden">
                        <motion.div
                          className="h-full w-full rounded-full bg-[#FBC94A] origin-left"
                          animate={
                            prefersReducedMotion
                              ? { scaleX: 0.45 }
                              : { scaleX: [0.28, 0.78, 0.28] }
                          }
                          transition={{ repeat: Infinity, duration: 8.5, ease: 'easeInOut' }}
                        />
                      </div>
                    </div>

                    <div className="rounded-2xl bg-[#FAF9FE] border border-[#E6E4F4] px-4 py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-[11px] font-bold text-[#5C5E7A] tabular-nums">
                          1:00 PM – 3:00 PM · Protected Focus
                        </div>
                        <div className="text-sm font-extrabold text-[#151628] truncate">
                          Work, business &amp; key follow-ups
                        </div>
                      </div>
                      <span className="text-[11px] font-bold text-[#9E5B08] bg-[#FFF4D6] px-2 py-0.5 rounded-lg shrink-0">
                        2h locked
                      </span>
                    </div>
                  </div>

                  {/* Quiet Live Charlie Blue Companion Footer */}
                  <div className="pt-2 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div ref={heroCharlieRef} className="shrink-0">
                        <CharlieBlue
                          size={48}
                          mood={heroPetted ? 'affectionate' : 'greeting'}
                          gazeVector={heroGaze}
                          onPet={() => {
                            setHeroPetted(true);
                            if (heroPetTimerRef.current) window.clearTimeout(heroPetTimerRef.current);
                            heroPetTimerRef.current = window.setTimeout(
                              () => setHeroPetted(false),
                              2200
                            );
                          }}
                          ariaLabel="Interact with Charlie Blue on the Prioritize homepage"
                        />
                      </div>
                      <p className="text-xs font-medium text-[#4B4D6B] leading-snug">
                        {heroPetted
                          ? 'Ready to protect your best hours—without burning you out.'
                          : '“Sleep, meals, and recharge aren’t chores—they’re your fuel. We build focus around them.”'}
                      </p>
                    </div>
                    <a
                      href="#how-it-works"
                      className="text-xs font-extrabold text-[#4F40E8] hover:text-[#3A2BBF] whitespace-nowrap transition"
                    >
                      Try demo ↓
                    </a>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 2: PROGRESSIVE INTERACTIVE STORY — PICK YOUR REAL LIFE & SEE IT CALM DOWN */}
        <section
          id="how-it-works"
          className="border-t border-[#E6E4F4] bg-[#FAF9FE] py-16 lg:py-24"
        >
          <div className="max-w-[1200px] mx-auto px-5 sm:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
              <div className="lg:col-span-5 space-y-6">
                <div className="space-y-2.5">
                  <div className="text-xs font-bold text-[#4F40E8]">Built for real life</div>
                  <h2 className="font-['Plus_Jakarta_Sans'] text-3xl sm:text-4xl font-extrabold tracking-tight text-[#151628] [text-wrap:balance]">
                    What is making your days feel heaviest right now?
                  </h2>
                  <p className="text-sm sm:text-base text-[#4B4D6B] leading-relaxed">
                    Whether you&apos;re building a business, juggling work &amp; family, or studying
                    for exams—flip between mental chaos and one calm timeline built around your
                    human boundaries.
                  </p>
                </div>

                {/* Scenario Selector — Now with breathing space below the fold */}
                <div
                  role="tablist"
                  aria-label="Choose a real-life daily scenario"
                  className="flex flex-wrap gap-2"
                >
                  {PAIN_SCENARIOS.map((scenario) => {
                    const active = scenario.id === activeScenarioId;
                    return (
                      <button
                        key={scenario.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => {
                          setActiveScenarioId(scenario.id);
                          setSimulatorMode('prioritize');
                        }}
                        className={`min-h-[42px] px-4 py-2 rounded-xl text-xs sm:text-sm font-extrabold border transition cursor-pointer ${
                          active
                            ? 'bg-[#151628] border-[#151628] text-white shadow-xs'
                            : 'bg-white border-[#DDD9F5] text-[#4B4D6B] hover:border-[#4F40E8] hover:text-[#151628]'
                        }`}
                      >
                        {scenario.shortLabel}
                      </button>
                    );
                  })}
                </div>

                <p className="text-sm text-[#4B4D6B] leading-relaxed">
                  <strong className="text-[#151628]">{activeScenario.painQuestion}</strong>{' '}
                  {activeScenario.painSummary}
                </p>

                {/* 1-Tap Shame-Free Check-In Highlight */}
                <div className="rounded-2xl bg-white border border-[#E6E4F4] p-4 flex items-start gap-3.5">
                  <div className="w-9 h-9 rounded-xl bg-[#ECEAFE] text-[#4F40E8] flex items-center justify-center shrink-0">
                    <MessageSquareHeart className="w-4 h-4" />
                  </div>
                  <div className="space-y-1">
                    <div className="text-xs font-extrabold text-[#151628]">
                      Missed a block? Tap Done, Move, or Skip in 2 seconds.
                    </div>
                    <p className="text-xs text-[#52546E] leading-relaxed">
                      No guilt quizzes or overdue clutter—slide it to your next open slot, push it
                      to tomorrow, or rebalance the rest of your day in one tap.
                    </p>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-7">
                <HeroTimelineStage
                  scenario={activeScenario}
                  stageMode={simulatorMode}
                  onStageModeChange={setSimulatorMode}
                  onOpenApp={onOpenApp}
                />
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 3: INTERACTIVE PRODUCT MECHANICS BENTO */}
        <section
          id="capabilities"
          className="border-t border-[#E6E4F4] bg-white py-16 lg:py-24"
        >
          <div className="max-w-[1200px] mx-auto px-5 sm:px-8 space-y-12">
            <div className="max-w-[660px] space-y-3">
              <div className="text-xs font-bold text-[#4F40E8]">Engineered for calm momentum</div>
              <h2 className="font-['Plus_Jakarta_Sans'] text-3xl sm:text-4xl font-extrabold tracking-tight text-[#151628] [text-wrap:balance]">
                A planner that flexes with real life instead of burying you in overdue guilt.
              </h2>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* 01 — Wide Interactive Chronological Rebalancing Motion Card */}
              <div className="lg:col-span-2 rounded-[28px] border border-[#E6E4F4] bg-[#FAF9FE] p-6 sm:p-8 flex flex-col justify-between gap-6">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-2 max-w-[44ch]">
                    <h3 className="font-['Plus_Jakarta_Sans'] text-xl font-extrabold text-[#151628]">
                      01. Human Boundaries First
                    </h3>
                    <p className="text-sm text-[#4B4D6B] leading-relaxed">
                      Sleep, meals, and recharge aren&apos;t chores—they&apos;re your fuel. Test
                      shifting your day—flexible focus glides cleanly past your Wake Up, meal, and
                      Wind Down anchors.
                    </p>
                  </div>

                  <div
                    role="group"
                    aria-label="Simulate schedule delay"
                    className="inline-flex max-w-full overflow-x-auto no-scrollbar items-center gap-1 p-1 rounded-xl bg-[#ECEAF8] shrink-0"
                  >
                    {(
                      [
                        { value: 0, label: 'On Time' },
                        { value: 30, label: '+30m Delay' },
                        { value: 60, label: '+60m Delay' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setShiftMinutes(opt.value)}
                        className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-extrabold transition cursor-pointer whitespace-nowrap ${
                          shiftMinutes === opt.value
                            ? 'bg-white text-[#4F40E8] shadow-xs'
                            : 'text-[#52546E] hover:text-[#151628]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  {rebalancedBlocks.map((block) => {
                    const original =
                      REBALANCE_BASE_BLOCKS.find((b) => b.id === block.id) ?? block;
                    const didMove = block.startMinutes !== original.startMinutes;
                    const isPrimary = block.category === 'focus';

                    return (
                      <motion.div
                        key={block.id}
                        layout
                        animate={{
                          y: didMove ? -4 : 0,
                        }}
                        transition={SPRING_SNAPPY}
                        className={`rounded-2xl p-4 border flex flex-col justify-between gap-3 ${
                          isPrimary
                            ? 'bg-[#4F40E8] border-[#4333D6] text-white shadow-[0_12px_26px_rgba(79,64,232,0.22)]'
                            : block.protected
                              ? 'bg-white border-[#D4ECDF] text-[#151628]'
                              : 'bg-white border-[#E6E4F4] text-[#151628]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`text-xs font-extrabold tabular-nums ${
                              isPrimary
                                ? 'text-[#FFE484]'
                                : block.protected
                                  ? 'text-[#1E7A4F]'
                                  : 'text-[#4F40E8]'
                            }`}
                          >
                            {formatClockMinutes(block.startMinutes)}
                          </span>
                          {block.protected ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#1E7A4F]">
                              <Lock className="w-3 h-3" />
                              Locked
                            </span>
                          ) : (
                            <span
                              className={`text-[11px] font-bold ${
                                isPrimary ? 'text-white/80' : 'text-[#5C5E7A]'
                              }`}
                            >
                              {didMove ? 'Auto-shifted' : formatDurationCompact(block.durationMinutes)}
                            </span>
                          )}
                        </div>

                        <div>
                          <div className="text-sm font-extrabold leading-snug">{block.title}</div>
                          <div
                            className={`text-[11px] font-medium mt-1 ${
                              isPrimary ? 'text-white/80' : 'text-[#5C5E7A]'
                            }`}
                          >
                            {block.protected
                              ? 'Never overwritten by delays'
                              : `Ends ${formatClockMinutes(block.startMinutes + block.durationMinutes)}`}
                          </div>
                        </div>
                      </motion.div>
                    );
                  })}
                </div>
              </div>

              {/* 02 — Interactive Charlie Blue Companion Lab */}
              <div
                id="charlie-blue"
                className="rounded-[28px] border border-[#E6E4F4] bg-white p-6 sm:p-8 flex flex-col justify-between gap-6"
              >
                <div className="space-y-2">
                  <h3 className="font-['Plus_Jakarta_Sans'] text-xl font-extrabold text-[#151628]">
                    02. Charlie Blue Companion
                  </h3>
                  <p className="text-sm text-[#4B4D6B] leading-relaxed">
                    A sleek floating robot head with expressive LED eyes, custom micro-icon thoughts,
                    device-tilt sliding, and idle naps.
                  </p>
                </div>

                {(() => {
                  const activeDemo =
                    CHARLIE_DEMO_MOODS.find((m) => m.id === demoMood) ?? CHARLIE_DEMO_MOODS[0];
                  return (
                    <div className="flex flex-col items-center gap-3.5 py-1">
                      {/* Sculpted Idea-to-Detail Thought Cloud Preview */}
                      <div className="w-full max-w-[260px] flex flex-col items-center">
                        <div className="w-full rounded-[20px] bg-[#171932] text-white border border-[#7B6DF6]/38 px-3 py-2 shadow-md flex items-start gap-2.5">
                          <CharlieMicroIcon icon={activeDemo.thoughtIcon} size={14} />
                          <div className="min-w-0 flex-1">
                            <div className="text-[12px] font-extrabold leading-snug">
                              {activeDemo.headline}
                            </div>
                            <div className="text-[10.5px] font-medium text-[#C5C7E6] leading-snug mt-0.5">
                              {activeDemo.note}
                            </div>
                          </div>
                        </div>
                        <div aria-hidden="true" className="flex flex-col items-center mt-1 gap-1">
                          <span className="w-2.5 h-2.5 rounded-full bg-[#171932] border border-[#7B6DF6]/45" />
                          <span className="w-1.5 h-1.5 rounded-full bg-[#7B6DF6]/70" />
                        </div>
                      </div>

                      <div className="relative flex items-center justify-center w-28 h-28 rounded-full bg-[#F5F4FD] border border-[#E6E4F4]">
                        <CharlieBlue
                          size={82}
                          mood={demoMood}
                          onTap={() => setDemoMood('excited')}
                          onPet={() => setDemoMood('affectionate')}
                          ariaLabel="Test Charlie Blue animation mood"
                        />
                      </div>

                      <div className="flex flex-wrap justify-center gap-1.5">
                        {CHARLIE_DEMO_MOODS.map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => {
                              setDemoMood(m.id);
                              if (m.id === 'confused') playSfx('charlieConfused');
                              else if (m.id === 'angry') playSfx('charlieAngry');
                              else if (m.id === 'shock') playSfx('charlieShock');
                              else if (m.id === 'hurry') playSfx('charlieHurry');
                              else if (m.id === 'celebrating') playSfx('complete');
                              else playSfx('click');
                            }}
                            className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                              demoMood === m.id
                                ? 'bg-[#151628] text-white'
                                : 'bg-[#F4F3FC] text-[#4B4D6B] hover:text-[#151628]'
                            }`}
                          >
                            {m.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })()}
              </div>

              {/* 03 — Obsidian Midnight Dark Mode & Deep Focus Motion Card */}
              <div className="rounded-[28px] border border-[#232544] overflow-hidden bg-[#151628] text-white flex flex-col justify-between relative p-6 sm:p-7 gap-6">
                <TopographicContourOverlay variant="card" className="opacity-70" />

                <div className="relative z-10 space-y-5">
                  <div className="flex items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#FBC94A]">
                        <BellRing className="w-3.5 h-3.5" />
                        <span>Obsidian Mode · 10m grace</span>
                      </div>
                      <div className="font-['Plus_Jakarta_Sans'] text-3xl font-extrabold tracking-tight tabular-nums">
                        {formatCountdownClock(focusSeconds)}
                      </div>
                      <div className="text-xs font-medium text-white/75">
                        Deep craft block · Gentle bell
                      </div>
                    </div>

                    <DailyProgressRing
                      percent={focusPercent}
                      size={76}
                      strokeWidth={7}
                      label="Focus"
                    />
                  </div>

                  <div className="space-y-2">
                    <div className="h-1.5 w-full rounded-full bg-white/15 overflow-hidden">
                      <motion.div
                        className="h-full w-full rounded-full bg-[#FBC94A] origin-left"
                        animate={
                          prefersReducedMotion || !focusRunning
                            ? { scaleX: focusPercent / 100 }
                            : { scaleX: [0.34, 0.84, 0.34] }
                        }
                        transition={{
                          repeat: focusRunning && !prefersReducedMotion ? Infinity : 0,
                          duration: 8.5,
                          ease: 'easeInOut',
                        }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] font-semibold text-white/70 tabular-nums">
                      <span>Started 9:45 AM</span>
                      <span>Chime at 10:45 AM</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => setFocusRunning((r) => !r)}
                      className="min-h-[40px] px-4 py-2 rounded-xl bg-[#FBC94A] hover:bg-[#F3BD32] text-[#151628] text-xs font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer"
                    >
                      {focusRunning ? (
                        <>
                          <Pause className="w-3.5 h-3.5" />
                          <span>Pause Timer</span>
                        </>
                      ) : (
                        <>
                          <Play className="w-3.5 h-3.5" />
                          <span>Resume Focus</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => setFocusSeconds(25 * 60)}
                      className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/16 text-white text-xs font-bold transition cursor-pointer"
                    >
                      Reset 25:00
                    </button>
                  </div>

                  <div className="rounded-2xl bg-white/8 border border-white/12 px-3.5 py-3 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <div className="text-[11px] font-bold text-[#FFE484]">Up next · Protected</div>
                      <div className="font-bold text-white truncate">
                        Evening wind-down &amp; sleep
                      </div>
                    </div>
                    <span className="text-[11px] font-extrabold text-white/80 tabular-nums shrink-0">
                      10:30 PM
                    </span>
                  </div>
                </div>

                <div className="relative z-10 space-y-2 pt-4 border-t border-white/12">
                  <h3 className="font-['Plus_Jakarta_Sans'] text-xl font-extrabold">
                    03. Obsidian Dark Mode &amp; Deep Focus
                  </h3>
                  <p className="text-sm text-white/75 leading-relaxed">
                    Now built across the entire app—switch to Obsidian Midnight anytime for calm
                    late-night planning, gentle chimes, and full-screen focus timers.
                  </p>
                </div>
              </div>

              {/* 04 — Real Product Screens & Proof Card */}
              <div
                id="screenshots"
                className="lg:col-span-2 rounded-[28px] border border-[#E6E4F4] bg-[#FAF9FE] p-6 sm:p-8 flex flex-col justify-between gap-6"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <h3 className="font-['Plus_Jakarta_Sans'] text-xl font-extrabold text-[#151628]">
                      04. Inside the Live Prioritize App
                    </h3>
                    <p className="text-sm text-[#4B4D6B]">
                      Real app views captured directly from mobile &amp; desktop.
                    </p>
                  </div>

                  <div
                    role="tablist"
                    aria-label="Inspect real Prioritize screens"
                    className="inline-flex max-w-full overflow-x-auto no-scrollbar items-center gap-1 p-1 rounded-xl bg-[#ECEAF8] self-start shrink-0"
                  >
                    {SCREENSHOT_TABS.map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={activeShot === tab.id}
                        onClick={() => setActiveShot(tab.id)}
                        className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-extrabold transition cursor-pointer whitespace-nowrap ${
                          activeShot === tab.id
                            ? 'bg-white text-[#151628] shadow-xs'
                            : 'text-[#52546E] hover:text-[#151628]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>

                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={currentShot.id}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.22, ease: EASE_PREMIUM }}
                    className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center"
                  >
                    <div className="md:col-span-5 space-y-3.5">
                      <div className="font-['Plus_Jakarta_Sans'] text-lg font-extrabold text-[#151628] leading-snug">
                        {currentShot.caption}
                      </div>
                      <p className="text-sm text-[#4B4D6B] leading-relaxed">
                        {currentShot.detail}
                      </p>
                      <button
                        type="button"
                        onClick={onOpenApp}
                        className="min-h-[42px] px-4 py-2 rounded-xl bg-[#151628] hover:bg-[#272948] text-white text-xs font-extrabold inline-flex items-center gap-2 transition cursor-pointer"
                      >
                        <span>Try This Screen Live</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="md:col-span-7 flex justify-center">
                      {currentShot.aspect === 'mobile' ? (
                        <div className="rounded-[30px] p-2 bg-[#151628] shadow-[0_20px_44px_rgba(21,22,40,0.2)] max-w-[235px] w-full">
                          <img
                            src={currentShot.src}
                            alt={currentShot.label}
                            width={390}
                            height={844}
                            loading="lazy"
                            decoding="async"
                            className="w-full h-auto rounded-[22px] block border border-white/10"
                          />
                        </div>
                      ) : (
                        <div className="rounded-2xl p-2 bg-[#151628] shadow-[0_20px_44px_rgba(21,22,40,0.18)] w-full">
                          <img
                            src={currentShot.src}
                            alt={currentShot.label}
                            width={1280}
                            height={720}
                            loading="lazy"
                            decoding="async"
                            className="w-full h-auto rounded-xl block border border-white/10"
                          />
                        </div>
                      )}
                    </div>
                  </motion.div>
                </AnimatePresence>

                <div className="pt-5 border-t border-[#E6E4F4] grid grid-cols-2 sm:grid-cols-4 gap-4">
                  {[
                    { icon: Clock, value: '24h', label: 'Honest clock capacity' },
                    { icon: BellRing, value: '10 min', label: 'Gentle start grace' },
                    { icon: RotateCcw, value: '30 steps', label: 'Instant Ctrl/⌘+Z undo' },
                    { icon: ShieldCheck, value: 'Light & Dark', label: 'Obsidian Midnight theme' },
                  ].map((item) => {
                    const Icon = item.icon;
                    return (
                      <div key={item.label} className="flex items-start gap-2.5">
                        <Icon className="w-4 h-4 text-[#4F40E8] shrink-0 mt-0.5" />
                        <div>
                          <div className="font-['Plus_Jakarta_Sans'] text-sm font-extrabold text-[#151628]">
                            {item.value}
                          </div>
                          <div className="text-[11px] font-medium text-[#5C5E7A]">
                            {item.label}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 4: MEET CHARLIE BLUE, ADD-ONS (LIVE VOICE + DAY ANALYTICS), HABITS & FOUNDER */}
        <WebsiteStorySections onOpenApp={onOpenApp} />

        {/* SECTION 5: INTERACTIVE ANDROID, iOS & DESKTOP PWA DOWNLOAD HUB */}
        <MobileInstallShowcase onOpenApp={onOpenApp} />

        {/* SECTION 5: FINAL CONVERSION + POSTGRESQL RELEASE UPDATES */}
        <section className="border-t border-[#E6E4F4] bg-white py-14 lg:py-20">
          <div className="max-w-[1200px] mx-auto px-5 sm:px-8">
            <div className="relative overflow-hidden rounded-[28px] bg-[#151628] text-white p-8 sm:p-10 lg:p-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <TopographicContourOverlay variant="dashboard" className="opacity-55" />

              <div className="relative z-10 lg:col-span-6 space-y-3.5">
                <h2 className="font-['Plus_Jakarta_Sans'] text-2xl sm:text-3xl font-extrabold tracking-tight [text-wrap:balance]">
                  Ready to buy back your day?
                </h2>
                <p className="text-sm sm:text-base text-white/75 max-w-[44ch] leading-relaxed">
                  Build your first honest 24-hour timeline in under 60 seconds with Charlie Blue, or
                  leave your email for Android, iOS &amp; Charlie Blue updates.
                </p>
                <div className="pt-2 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={onOpenApp}
                    className="min-h-[48px] px-6 py-3 rounded-xl bg-[#FBC94A] hover:bg-[#F3BD32] text-[#151628] text-sm font-extrabold inline-flex items-center gap-2 transition cursor-pointer"
                  >
                    <span>{isSignedIn ? 'Open Your Timeline' : 'Open Prioritize Free'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="relative z-10 lg:col-span-6">
                <form
                  onSubmit={(e) => void handleWaitlistSubmit(e)}
                  className="rounded-2xl bg-white/10 backdrop-blur-sm border border-white/15 p-5 space-y-3.5"
                >
                  <div className="text-xs font-extrabold text-[#FFE484]">
                    Get release notes &amp; mobile updates
                  </div>

                  {waitlistSuccess ? (
                    <div className="rounded-xl bg-[#1E7A4F]/30 border border-[#4ADE80]/35 p-3.5 text-sm font-semibold text-white">
                      You&apos;re on the list. We&apos;ll send you major Prioritize mobile &amp;
                      Charlie Blue updates.
                    </div>
                  ) : (
                    <>
                      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Preferred device">
                        {(
                          [
                            { id: 'android', label: 'Android' },
                            { id: 'ios', label: 'iPhone / iPad' },
                            { id: 'web', label: 'Desktop' },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setWaitlistPlatform(opt.id)}
                            className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                              waitlistPlatform === opt.id
                                ? 'bg-white text-[#151628]'
                                : 'bg-white/10 text-white/80 hover:bg-white/18'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>

                      <div className="flex flex-col sm:flex-row gap-2.5">
                        <label htmlFor="prioritize-updates-email" className="sr-only">
                          Email address for launch updates
                        </label>
                        <input
                          id="prioritize-updates-email"
                          type="email"
                          required
                          value={waitlistEmail}
                          onChange={(e) => setWaitlistEmail(e.target.value)}
                          placeholder="you@example.com"
                          className="flex-1 min-h-[44px] rounded-xl bg-white/12 border border-white/20 px-3.5 text-sm font-medium text-white placeholder:text-white/55 focus:outline-none focus:border-[#FBC94A]"
                        />
                        <button
                          type="submit"
                          disabled={waitlistSubmitting}
                          className="min-h-[44px] px-5 rounded-xl bg-white hover:bg-[#F3F1FD] disabled:opacity-60 text-[#151628] text-xs font-extrabold whitespace-nowrap transition cursor-pointer"
                        >
                          {waitlistSubmitting ? 'Saving...' : 'Notify Me'}
                        </button>
                      </div>

                      {waitlistError && (
                        <p className="text-xs font-semibold text-[#FCA5A5]">{waitlistError}</p>
                      )}
                    </>
                  )}
                </form>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Editorial Footer */}
      <footer className="border-t border-[#E6E4F4] bg-[#FAF9FE] py-8">
        <div className="max-w-[1200px] mx-auto px-5 sm:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs font-semibold text-[#5C5E7A]">
          <div className="inline-flex items-center gap-2">
            <img src="/icon.svg" alt="" width={20} height={20} className="w-5 h-5 rounded" />
            <span className="font-bold text-[#151628]">Prioritize</span>
            <span aria-hidden="true">·</span>
            <span>Calm daily visual timeline</span>
          </div>

          <div className="flex flex-wrap items-center gap-5">
            {!isSignedIn && onSignInGoogle && (
              <button
                type="button"
                onClick={onSignInGoogle}
                className="hover:text-[#151628] transition cursor-pointer"
              >
                Sign in
              </button>
            )}
            <button
              type="button"
              onClick={onOpenApp}
              className="hover:text-[#151628] transition cursor-pointer"
            >
              Claim Free Beta Access
            </button>
            <a
              href="mailto:useprioritize@gmail.com"
              className="hover:text-[#151628] transition"
            >
              useprioritize@gmail.com
            </a>
            <button
              type="button"
              onClick={() => onOpenLegal('privacy')}
              className="hover:text-[#151628] transition cursor-pointer"
            >
              Privacy
            </button>
            <button
              type="button"
              onClick={() => onOpenLegal('terms')}
              className="hover:text-[#151628] transition cursor-pointer"
            >
              Terms
            </button>
          </div>
        </div>
      </footer>

      <InstallPrioritizeModal
        open={installModalOpen}
        onClose={() => setInstallModalOpen(false)}
        onOpenApp={onOpenApp}
      />
    </div>
  );
};
