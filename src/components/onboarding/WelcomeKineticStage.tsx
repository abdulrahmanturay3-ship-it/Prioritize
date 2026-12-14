import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowRight, Check, Clock, Lock, Utensils } from 'lucide-react';
import { BrandMark } from '../BrandMark';
import { CharlieBlue } from '../CharlieBlue';
import artWelcomeLayer from '../../assets/images/art_welcome_layer_1795898638244.webp';
import { EASE_PREMIUM } from '../../lib/microInteractions';

interface WelcomeKineticStageProps {
  isSignedIn: boolean;
  resolvedTheme?: 'light' | 'dark';
  onToggleTheme?: () => void;
  onCancelReplay?: () => void;
  onStart: () => void;
  onSignIn: () => void;
}

/**
 * Full-bleed purple Welcome Stage for Prioritize.
 * Places the Prioritize emblem and wordmark boldly centered in front/on top
 * of the orbiting task-manager artwork — zero premature settings chrome.
 */
export const WelcomeKineticStage: React.FC<WelcomeKineticStageProps> = ({
  isSignedIn,
  onCancelReplay,
  onStart,
  onSignIn,
}) => {
  const prefersReduced = useReducedMotion();

  const floatA = prefersReduced
    ? undefined
    : {
        y: [0, -8, 0],
        rotate: [-2.5, -1, -2.5],
      };

  const floatB = prefersReduced
    ? undefined
    : {
        y: [0, 9, 0],
        rotate: [2.5, 0.8, 2.5],
      };

  const floatC = prefersReduced
    ? undefined
    : {
        y: [0, -6, 0],
        rotate: [1.5, 3, 1.5],
      };

  return (
    <div
      data-testid="onboarding-screen"
      className="relative h-[100dvh] w-full bg-[linear-gradient(155deg,#4634DA_0%,#5B4BE7_48%,#715DF6_100%)] text-white flex flex-col overflow-hidden selection:bg-white/20"
    >
      {/* Ambient Orbital Backdrop (Pure GPU-only) */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute top-[30%] left-1/2 -translate-x-1/2 -translate-y-1/2 w-[560px] h-[560px] rounded-full bg-[radial-gradient(circle,rgba(255,255,255,0.22)_0%,rgba(251,201,74,0.14)_36%,transparent_72%)]" />
        <motion.svg
          viewBox="0 0 800 800"
          fill="none"
          animate={prefersReduced ? undefined : { rotate: 360 }}
          transition={{ duration: 70, repeat: Infinity, ease: 'linear' }}
          className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[820px] h-[820px] opacity-25"
        >
          <circle cx="400" cy="400" r="220" stroke="#FFFFFF" strokeWidth="1.2" strokeDasharray="5 9" />
          <circle cx="400" cy="400" r="320" stroke="#FBC94A" strokeWidth="1" strokeOpacity="0.6" strokeDasharray="3 11" />
        </motion.svg>
      </div>

      {/* Clean Safe-Area Top Bar — only Replay Close button when replaying from Settings */}
      <header className="relative z-10 w-full max-w-3xl mx-auto px-5 sm:px-6 pt-[max(1.25rem,env(safe-area-inset-top))] pb-1 flex items-center justify-end shrink-0 min-h-[44px]">
        {onCancelReplay && (
          <button
            type="button"
            onClick={onCancelReplay}
            className="min-h-[40px] px-3.5 rounded-xl bg-white/12 hover:bg-white/20 border border-white/20 text-xs font-bold text-white transition cursor-pointer whitespace-nowrap"
          >
            Close
          </button>
        )}
      </header>

      {/* Main Kinetic Stage */}
      <main className="relative z-10 flex-1 min-h-0 w-full max-w-lg mx-auto px-5 sm:px-6 flex flex-col justify-between">
        <motion.section
          key="step-welcome"
          data-testid="onboarding-step-welcome"
          aria-labelledby="onboarding-home-title"
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -12 }}
          transition={{ duration: 0.28, ease: EASE_PREMIUM }}
          className="flex-1 min-h-0 flex flex-col justify-between"
        >
          {/* Centered Front-and-Center Logo + Living Animated Task Stage */}
          <div className="flex-1 flex flex-col items-center justify-center text-center gap-4 py-1">
            {/* Hero Prioritize Brand Emblem — Bold, Centered, Front & Top */}
            <motion.div
              data-testid="welcome-hero-logo"
              initial={{ opacity: 0, scale: 0.92, y: -6 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{ duration: 0.34, ease: EASE_PREMIUM }}
              className="inline-flex flex-col items-center gap-2 z-20"
            >
              <div className="w-16 h-16 sm:w-[72px] sm:h-[72px] rounded-[22px] bg-white shadow-[0_18px_42px_rgba(21,22,40,0.28)] border border-white/80 flex items-center justify-center ring-4 ring-white/18">
                <BrandMark size={40} animated />
              </div>
              <span className="font-['Plus_Jakarta_Sans'] text-xl sm:text-2xl font-extrabold tracking-[-0.03em] text-white drop-shadow-xs">
                Prioritize
              </span>
            </motion.div>

            {/* Orbiting Animated Task-Manager Canvas behind & beneath the Hero Logo */}
            <div
              data-testid="welcome-kinetic-canvas"
              className="relative w-full max-w-[356px] sm:max-w-[448px] h-[206px] sm:h-[228px] flex items-center justify-center"
            >
              {/* Center Framed Editorial Artwork Card */}
              <motion.div
                initial={{ opacity: 0, scale: 0.94 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.38, ease: EASE_PREMIUM, delay: 0.06 }}
                className="relative w-[164px] h-[164px] sm:w-[184px] sm:h-[184px] rounded-[28px] bg-white/16 border border-white/30 p-2 shadow-[0_24px_56px_rgba(21,22,40,0.32)] backdrop-blur-md"
              >
                <div className="w-full h-full rounded-[22px] overflow-hidden bg-[#ECE9FF] relative">
                  <img
                    src={artWelcomeLayer}
                    alt="Prioritize visual timeline organizing scattered tasks into calm blocks"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#151628]/45 via-transparent to-transparent" />
                  <div className="absolute bottom-2 inset-x-2 flex items-center justify-between gap-1.5 rounded-xl bg-white/94 px-2.5 py-1.5 shadow-sm">
                    <span className="text-[11px] font-extrabold text-[#151628] truncate">
                      Today · In Flow
                    </span>
                    <span className="w-4 h-4 rounded-full bg-[#1E7A4F] text-white flex items-center justify-center shrink-0">
                      <Check className="w-2.5 h-2.5" strokeWidth={3} />
                    </span>
                  </div>
                </div>
              </motion.div>

              {/* Floating Task Card 1 (Top Left): Active Focus Block */}
              <motion.div
                animate={floatA}
                transition={{ duration: 4.8, repeat: Infinity, ease: 'easeInOut' }}
                className="absolute top-1 left-0 rounded-2xl bg-white text-[#151628] px-3 py-2 shadow-[0_14px_30px_rgba(21,22,40,0.22)] border border-white/80 flex items-center gap-2 max-w-[164px]"
              >
                <span className="w-6 h-6 rounded-lg bg-[#5B4BE7] text-white flex items-center justify-center shrink-0">
                  <Clock className="w-3.5 h-3.5" />
                </span>
                <div className="text-left min-w-0">
                  <div className="text-[11px] font-extrabold leading-tight truncate">Deep Focus</div>
                  <div className="text-[10px] font-bold text-[#5B4BE7] tabular-nums">9:30 AM · 1h 30m</div>
                </div>
              </motion.div>

              {/* Floating Task Card 2 (Bottom Right): Protected Meal Anchor */}
              <motion.div
                animate={floatB}
                transition={{ duration: 5.4, repeat: Infinity, ease: 'easeInOut', delay: 0.4 }}
                className="absolute bottom-0 right-0 rounded-2xl bg-[#FFF7DF] text-[#151628] px-3 py-2 shadow-[0_14px_30px_rgba(21,22,40,0.22)] border border-[#FBC94A]/70 flex items-center gap-2 max-w-[162px]"
              >
                <span className="w-6 h-6 rounded-lg bg-[#FBC94A] text-[#151628] flex items-center justify-center shrink-0">
                  <Utensils className="w-3.5 h-3.5" />
                </span>
                <div className="text-left min-w-0">
                  <div className="text-[11px] font-extrabold leading-tight truncate">Lunch Protected</div>
                  <div className="text-[10px] font-bold text-[#9A5B0F] inline-flex items-center gap-1 tabular-nums">
                    <Lock className="w-2.5 h-2.5" />
                    <span>12:30 PM</span>
                  </div>
                </div>
              </motion.div>

              {/* Floating Companion Card 3 (Top Right): Charlie Blue Greeting */}
              <motion.div
                animate={floatC}
                transition={{ duration: 4.2, repeat: Infinity, ease: 'easeInOut', delay: 0.8 }}
                className="absolute top-2 right-0 sm:right-1 rounded-2xl bg-[#151628]/90 text-white px-2.5 py-1.5 shadow-[0_12px_28px_rgba(21,22,40,0.3)] border border-white/15 flex items-center gap-2"
              >
                <CharlieBlue size={26} mood="greeting" interactive={false} />
                <div className="text-left">
                  <div className="text-[10px] font-extrabold text-[#FBC94A] leading-tight">Charlie Blue</div>
                  <div className="text-[9.5px] font-semibold text-white/80 leading-tight">Ready to plan</div>
                </div>
              </motion.div>
            </div>

            {/* Clean Typographic Headline */}
            <div className="space-y-2">
              <h1
                id="onboarding-home-title"
                data-testid="onboarding-home-title"
                className="font-['Plus_Jakarta_Sans'] text-3xl sm:text-[40px] font-extrabold tracking-[-0.03em] text-white leading-[1.06] [text-wrap:balance]"
              >
                Your calm day, shaped around real life.
              </h1>
              <p className="text-sm sm:text-[15px] font-medium text-[#EAE7FF] max-w-[34ch] mx-auto leading-snug">
                Meet Charlie Blue — a personal planner that listens to how your mind works before booking a single hour.
              </p>
            </div>
          </div>

          {/* Pinned Bottom Action Zone */}
          <div className="shrink-0 pt-2 pb-[max(1.75rem,env(safe-area-inset-bottom))] sm:pb-7 space-y-2">
            <motion.button
              type="button"
              whileTap={{ scale: 0.98 }}
              onClick={onStart}
              data-testid="onboarding-get-started-btn"
              className="w-full min-h-[54px] px-6 rounded-2xl bg-[#FBC94A] hover:bg-[#F5BE32] text-[#151628] text-base font-extrabold inline-flex items-center justify-center gap-2 shadow-[0_14px_34px_rgba(21,22,40,0.24)] border-b-[3px] border-[#D9A31E] transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <span>Start Now</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </motion.button>

            {!isSignedIn && (
              <button
                type="button"
                data-testid="onboarding-existing-signin-btn"
                onClick={onSignIn}
                className="w-full min-h-[42px] rounded-xl text-xs sm:text-[13px] font-bold text-white/95 hover:text-white hover:bg-white/12 transition cursor-pointer"
              >
                Already have an account? Sign in
              </button>
            )}
          </div>
        </motion.section>
      </main>
    </div>
  );
};
