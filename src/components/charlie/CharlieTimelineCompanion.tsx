import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowRight, CalendarClock, Plus, Sparkles, X } from 'lucide-react';
import { CharlieBlue } from '../CharlieBlue';
import {
  CHARLIE_TAP_HINT_STORAGE_KEY,
  CHARLIE_TOUR_STORAGE_KEY,
  buildCharlieTourSteps,
  shouldShowFirstRunTour,
  shouldShowTapMeHint,
} from '../../domain/charlieTour';
import { EASE_PREMIUM, SPRING_BOUNCE, triggerHaptic } from '../../lib/microInteractions';
import { playSfx } from '../../lib/appSfx';

interface CharlieTimelineCompanionProps {
  firstName: string;
  hasCompletedOnboarding: boolean;
  isDemoAutostart?: boolean;
  hidden?: boolean;
  rescueReady?: boolean;
  onOpenCharlie: () => void;
}

function readLocalFlag(key: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}

function writeLocalFlag(key: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, '1');
  } catch {
    // Ignore private-mode / quota errors
  }
}

/**
 * Always-available Floating Charlie Blue Companion + 3-Step First-Run Tour.
 * - Sits cleanly in the bottom-right corner above the mobile navigation dock.
 * - Walks first-time users through Timeline -> Gold + -> Charlie Blue in 3 quick taps.
 * - Displays a gentle "Tap me" cue until the user taps Charlie for the first time.
 */
export const CharlieTimelineCompanion: React.FC<CharlieTimelineCompanionProps> = ({
  firstName,
  hasCompletedOnboarding,
  isDemoAutostart = false,
  hidden = false,
  rescueReady = false,
  onOpenCharlie,
}) => {
  const prefersReduced = useReducedMotion();
  const [tourCompleted, setTourCompleted] = useState<boolean>(() =>
    readLocalFlag(CHARLIE_TOUR_STORAGE_KEY)
  );
  const [hintSeen, setHintSeen] = useState<boolean>(() =>
    readLocalFlag(CHARLIE_TAP_HINT_STORAGE_KEY)
  );
  const [tourStepIdx, setTourStepIdx] = useState(0);

  const steps = useMemo(() => buildCharlieTourSteps(firstName), [firstName]);
  const tourVisible =
    !hidden &&
    shouldShowFirstRunTour({
      tourCompleted,
      isDemoAutostart,
      hasCompletedOnboarding,
    });
  const activeStep = steps[Math.min(tourStepIdx, steps.length - 1)];
  const highlightCharlieFab = tourVisible && activeStep.id === 'charlie';

  const tapMeVisible =
    !hidden &&
    shouldShowTapMeHint({
      hintSeen,
      tourVisible,
      isDemoAutostart,
    });

  // Sync if localStorage is cleared externally (e.g., replay onboarding)
  useEffect(() => {
    if (hasCompletedOnboarding && !readLocalFlag(CHARLIE_TOUR_STORAGE_KEY)) {
      setTourCompleted(false);
    }
  }, [hasCompletedOnboarding]);

  const finishTour = () => {
    triggerHaptic('select');
    playSfx('click');
    writeLocalFlag(CHARLIE_TOUR_STORAGE_KEY);
    setTourCompleted(true);
  };

  const handleNextTourStep = () => {
    if (tourStepIdx < steps.length - 1) {
      triggerHaptic('tap');
      playSfx('click');
      setTourStepIdx((prev) => prev + 1);
      return;
    }
    finishTour();
  };

  const handleTapCharlie = () => {
    triggerHaptic('tap');
    playSfx('click');
    if (!hintSeen) {
      writeLocalFlag(CHARLIE_TAP_HINT_STORAGE_KEY);
      setHintSeen(true);
    }
    if (tourVisible) {
      writeLocalFlag(CHARLIE_TOUR_STORAGE_KEY);
      setTourCompleted(true);
    }
    onOpenCharlie();
  };

  if (hidden || !hasCompletedOnboarding) return null;

  const StepIcon =
    activeStep.id === 'timeline'
      ? CalendarClock
      : activeStep.id === 'capture'
        ? Plus
        : Sparkles;

  return (
    <>
      {/* First-Time 3-Step Interactive Charlie Blue Tour Card */}
      <AnimatePresence>
        {tourVisible && (
          <motion.aside
            key="charlie-guided-tour"
            role="dialog"
            aria-label="Charlie Blue quick app guide"
            data-testid="charlie-guided-tour"
            initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.96 }}
            transition={{ duration: 0.24, ease: EASE_PREMIUM }}
            className="fixed left-4 right-4 bottom-[164px] sm:left-auto sm:right-6 sm:w-[372px] sm:bottom-[96px] lg:bottom-[92px] z-50 rounded-[26px] bg-white dark:bg-[#171A33] border-2 border-[#D9D2FC] dark:border-[#3A3E70] shadow-[0_22px_50px_rgba(32,26,90,0.22)] p-4"
          >
            <div className="flex items-start gap-3">
              <div className="shrink-0 -mt-0.5">
                <CharlieBlue
                  size={44}
                  mood={activeStep.id === 'charlie' ? 'excited' : 'greeting'}
                  interactive={false}
                  ariaLabel="Charlie Blue guide"
                />
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[10.5px] font-extrabold uppercase tracking-wider text-[#5B4BE7] dark:text-[#B5ACFF]">
                    <StepIcon className="w-3.5 h-3.5" />
                    <span>{activeStep.eyebrow}</span>
                  </span>
                  <button
                    type="button"
                    onClick={finishTour}
                    data-testid="charlie-tour-skip-btn"
                    aria-label="Skip quick tour"
                    className="min-h-[28px] px-2 rounded-lg text-[11px] font-bold text-[#747794] dark:text-[#9CA0C4] hover:text-[#1A1B2E] dark:hover:text-white inline-flex items-center gap-1 transition cursor-pointer"
                  >
                    <span>Skip</span>
                    <X className="w-3 h-3" />
                  </button>
                </div>

                <h3
                  data-testid="charlie-tour-title"
                  className="text-sm font-extrabold text-[#1A1B2E] dark:text-white mt-1 leading-snug"
                >
                  {activeStep.title}
                </h3>
                <p className="text-xs font-medium text-[#52546E] dark:text-[#C5C8E4] mt-1 leading-relaxed">
                  {activeStep.body}
                </p>
              </div>
            </div>

            <div className="mt-3.5 pt-3 border-t border-[#EEEBF9] dark:border-[#282C50] flex items-center justify-between gap-3">
              {/* 3 Progress Dots */}
              <div className="flex items-center gap-1.5" aria-hidden="true">
                {steps.map((s, idx) => (
                  <span
                    key={s.id}
                    className={`h-1.5 rounded-full transition-all ${
                      idx === tourStepIdx
                        ? 'w-5 bg-[#5B4BE7] dark:bg-[#FBC94A]'
                        : idx < tourStepIdx
                          ? 'w-2 bg-[#A79BFF]'
                          : 'w-2 bg-[#E4E0F7] dark:bg-[#2F345C]'
                    }`}
                  />
                ))}
              </div>

              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                onClick={handleNextTourStep}
                data-testid="charlie-tour-next-btn"
                className="min-h-[38px] px-4 rounded-xl bg-[#5B4BE7] hover:bg-[#4938D6] text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-sm transition cursor-pointer"
              >
                <span>{activeStep.ctaLabel}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </motion.button>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Persistent Bottom-Right Floating Charlie Blue Companion */}
      <div className="fixed right-4 bottom-[96px] lg:right-6 lg:bottom-6 z-40 flex items-center gap-2 pointer-events-none">
        <AnimatePresence>
          {tapMeVisible && (
            <motion.button
              key="charlie-tap-me-pill"
              type="button"
              data-testid="charlie-tap-me-pill"
              onClick={handleTapCharlie}
              initial={prefersReduced ? { opacity: 0 } : { opacity: 0, x: 8, scale: 0.92 }}
              animate={
                prefersReduced
                  ? { opacity: 1 }
                  : { opacity: 1, x: 0, scale: 1, y: [0, -2, 0] }
              }
              exit={{ opacity: 0, x: 6, scale: 0.9 }}
              transition={
                prefersReduced
                  ? { duration: 0.18 }
                  : {
                      opacity: { duration: 0.22 },
                      y: { duration: 2.4, repeat: Infinity, ease: 'easeInOut' },
                    }
              }
              className="pointer-events-auto min-h-[34px] px-3 py-1.5 rounded-full bg-white dark:bg-[#191C36] border border-[#DFDAFA] dark:border-[#363A6A] shadow-[0_10px_24px_rgba(45,35,120,0.16)] text-[11.5px] font-extrabold text-[#4332C8] dark:text-[#D5CEFF] hover:border-[#5B4BE7] transition cursor-pointer whitespace-nowrap"
            >
              Tap me
            </motion.button>
          )}
        </AnimatePresence>

        <motion.button
          type="button"
          data-testid="charlie-timeline-fab"
          aria-label="Open Charlie Blue planner assistant"
          title="Ask Charlie Blue"
          whileHover={prefersReduced ? undefined : { scale: 1.06, y: -2 }}
          whileTap={{ scale: 0.94 }}
          transition={SPRING_BOUNCE}
          onClick={handleTapCharlie}
          className={`pointer-events-auto relative w-14 h-14 rounded-full bg-white dark:bg-[#191C36] border-2 flex items-center justify-center shadow-[0_14px_32px_rgba(52,40,140,0.22)] transition cursor-pointer ${
            highlightCharlieFab
              ? 'border-[#FBC94A] ring-4 ring-[#FBC94A]/40'
              : 'border-[#DDD7FA] dark:border-[#363A6A] hover:border-[#5B4BE7]'
          }`}
        >
          <CharlieBlue
            size={42}
            mood={highlightCharlieFab ? 'excited' : rescueReady ? 'pondering' : 'greeting'}
            interactive={false}
            ariaLabel="Charlie Blue assistant"
          />
          <span
            aria-hidden="true"
            className={`absolute -top-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-[#FBC94A] border-2 border-white dark:border-[#191C36] ${
              rescueReady ? 'animate-pulse ring-2 ring-[#FBC94A]/50' : ''
            }`}
          />
        </motion.button>
      </div>
    </>
  );
};
