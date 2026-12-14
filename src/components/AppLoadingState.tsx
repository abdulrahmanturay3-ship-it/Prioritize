import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { AlertTriangle, Check, Clock, LogOut, RefreshCw, Smartphone } from 'lucide-react';
import { BrandMark } from './BrandMark';
import { getLoadingJourneySnapshot } from '../domain/loadingJourney';
import { EASE_PREMIUM, SPRING_SNAPPY } from '../lib/microInteractions';

interface AppLoadingStateProps {
  mode: 'auth' | 'workspace' | 'error';
  errorMessage?: string | null;
  onRetry?: () => void;
  onContinueLocally?: () => void;
  onSignOut?: () => void;
}

/**
 * Lightweight inline animated task-timeline illustration for fast loading states.
 * Zero external image requests so it renders instantly even on slow 2G/3G networks.
 */
const AnimatedTimelineLoaderGraphic: React.FC<{ reduced: boolean }> = ({ reduced }) => (
  <div
    aria-hidden="true"
    className="relative w-full h-[116px] rounded-2xl bg-[linear-gradient(145deg,#F3F0FF_0%,#FAF9FF_55%,#FFF7E0_100%)] dark:bg-[linear-gradient(145deg,#1D203B_0%,#181A31_60%,#28231A_100%)] border border-[#E5E0FB] dark:border-[#2C3057] overflow-hidden px-4 py-3 flex items-center justify-center"
  >
    {/* Subtle vertical timeline rail */}
    <div className="absolute left-7 top-3 bottom-3 w-[2px] rounded-full bg-linear-to-b from-[#5B4BE7] via-[#988BFF] to-[#FBC94A]/60" />

    <div className="w-full pl-6 space-y-2">
      {/* Row 1: Animated Active Focus Card */}
      <motion.div
        animate={reduced ? undefined : { x: [0, 4, 0], opacity: [0.92, 1, 0.92] }}
        transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
        className="flex items-center justify-between gap-2 rounded-xl bg-[#5B4BE7] text-white px-3 py-2 shadow-[0_8px_18px_rgba(91,75,231,0.22)]"
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-4 h-4 rounded-full bg-[#FBC94A] text-[#151628] flex items-center justify-center shrink-0">
            <Check className="w-2.5 h-2.5" strokeWidth={3} />
          </span>
          <span className="text-[11px] font-extrabold truncate">Morning Focus</span>
        </div>
        <span className="text-[10px] font-bold text-[#FFE484] tabular-nums shrink-0">9:00 AM</span>
      </motion.div>

      {/* Row 2: Animated Floating Recharge Card */}
      <motion.div
        animate={reduced ? undefined : { x: [0, -3, 0], opacity: [0.85, 1, 0.85] }}
        transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut', delay: 0.35 }}
        className="flex items-center justify-between gap-2 rounded-xl bg-white dark:bg-[#232645] border border-[#E6E2FA] dark:border-[#343866] px-3 py-1.5"
      >
        <div className="flex items-center gap-2 min-w-0">
          <Clock className="w-3.5 h-3.5 text-[#5B4BE7] dark:text-[#B5ACFF] shrink-0" />
          <span className="text-[11px] font-bold text-[#1A1B2E] dark:text-white truncate">
            Protected Recharge
          </span>
        </div>
        <span className="text-[10px] font-bold text-[#646683] dark:text-[#A4A8C7] tabular-nums shrink-0">
          12:30 PM
        </span>
      </motion.div>
    </div>
  </div>
);

/**
 * Branded progressive loading journey & resilient recovery shell.
 * Renders an instant, zero-network animated task-manager scene so slow connections
 * feel calm and purposeful from the first frame.
 */
export const AppLoadingState: React.FC<AppLoadingStateProps> = ({
  mode,
  errorMessage,
  onRetry,
  onContinueLocally,
  onSignOut,
}) => {
  const prefersReduced = Boolean(useReducedMotion());
  const [elapsedMs, setElapsedMs] = useState(0);

  useEffect(() => {
    if (mode === 'error') return;
    setElapsedMs(0);
    const startedAt = Date.now();
    const timer = window.setInterval(() => {
      setElapsedMs(Date.now() - startedAt);
    }, 180);
    return () => window.clearInterval(timer);
  }, [mode]);

  if (mode === 'error') {
    return (
      <div className="flex-1 bg-[#F7F6FF] dark:bg-[#0D0E18] flex items-center justify-center p-6">
        <motion.div
          initial={{ opacity: 0, y: 12, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={SPRING_SNAPPY}
          role="alert"
          className="w-full max-w-sm rounded-[26px] bg-white dark:bg-[#17192D] border border-[#E8E6F5] dark:border-[#2B2E4E] p-6 shadow-sm space-y-4 text-center"
        >
          <div className="w-12 h-12 rounded-2xl bg-[#FFF4D6] dark:bg-[#2B2214] border border-[#F3D88B] dark:border-[#4D3D1E] text-[#B86E14] dark:text-[#FBC94A] mx-auto flex items-center justify-center">
            <AlertTriangle className="w-6 h-6" />
          </div>

          <div className="space-y-1.5">
            <h1 className="text-lg font-extrabold text-[#1A1B2E] dark:text-white">
              Could not load your schedule
            </h1>
            <p className="text-xs text-[#52546E] dark:text-[#A4A8C7] leading-relaxed">
              {errorMessage ||
                'Your connection timed out or the server is waking up. Try again in a moment.'}
            </p>
          </div>

          <div className="space-y-2 pt-1">
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="w-full min-h-[44px] rounded-2xl bg-[#FBC94A] hover:bg-[#F5BE32] text-[#1A1B2E] border-b-2 border-[#D49D1F] text-sm font-extrabold inline-flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Try again</span>
              </button>
            )}

            {onContinueLocally && (
              <button
                type="button"
                onClick={onContinueLocally}
                className="w-full min-h-[42px] rounded-2xl bg-[#ECE9FF] hover:bg-[#DFDAFF] text-[#4332C8] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>Preview on this device</span>
              </button>
            )}

            {onSignOut && (
              <button
                type="button"
                onClick={onSignOut}
                className="w-full min-h-[38px] rounded-xl text-[#6A6C89] hover:text-[#1A1B2E] text-xs font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign out</span>
              </button>
            )}
          </div>
        </motion.div>
      </div>
    );
  }

  const journey = getLoadingJourneySnapshot(mode, elapsedMs);

  return (
    <div
      data-testid="app-loading-journey"
      className="flex-1 bg-[#F7F6FF] dark:bg-[#0D0E18] flex items-center justify-center p-6"
      role="status"
      aria-live="polite"
    >
      <motion.div
        initial={{ opacity: 0, y: 10, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.24, ease: EASE_PREMIUM }}
        className="w-full max-w-sm rounded-[28px] bg-white dark:bg-[#17192D] border border-[#E8E6F5] dark:border-[#2B2E4E] p-6 shadow-[0_14px_40px_-14px_rgba(91,75,231,0.16)] space-y-4"
      >
        {/* Brand Header */}
        <div className="flex items-center gap-3.5">
          <motion.div
            animate={prefersReduced ? undefined : { scale: [1, 1.05, 1] }}
            transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
            className="w-11 h-11 rounded-2xl bg-[#F4F2FF] dark:bg-[#232645] border border-[#E4DFFA] dark:border-[#343866] flex items-center justify-center shrink-0"
          >
            <BrandMark size={28} />
          </motion.div>
          <div className="min-w-0 flex-1">
            <div className="text-[15px] font-extrabold tracking-tight text-[#1A1B2E] dark:text-white">
              Prioritize
            </div>
            <AnimatePresence mode="wait">
              <motion.div
                key={journey.activeStep.id}
                data-testid="loading-journey-stage"
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.18, ease: EASE_PREMIUM }}
                className="text-xs font-extrabold text-[#5B4BE7] dark:text-[#B5ACFF] mt-0.5"
              >
                {journey.activeStep.label}
              </motion.div>
            </AnimatePresence>
          </div>
        </div>

        {/* Live Animated Task-Manager Scene */}
        <AnimatedTimelineLoaderGraphic reduced={prefersReduced} />

        {/* Smooth Growing Purple Progress Bar */}
        <div className="space-y-2">
          <div className="relative h-2.5 w-full rounded-full bg-[#ECE9FF] dark:bg-[#25284A] overflow-hidden">
            <motion.div
              data-testid="loading-journey-bar"
              className="h-full rounded-full bg-linear-to-r from-[#5B4BE7] via-[#7463F5] to-[#988BFF]"
              initial={{ width: '16%' }}
              animate={{ width: `${journey.progressPercent}%` }}
              transition={{ duration: 0.4, ease: EASE_PREMIUM }}
            />
          </div>
          <p className="text-[11.5px] font-medium text-[#646683] dark:text-[#9CA0C4]">
            {journey.activeStep.detail}
          </p>
        </div>

        {/* Calm Reassurance if Connection is Slow */}
        <AnimatePresence>
          {journey.isSlowConnection && journey.slowConnectionMessage && (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.22 }}
              className="rounded-2xl bg-[#FFF9EB] dark:bg-[#272013] border border-[#F5DFAA] dark:border-[#4D3D1E] px-3.5 py-2.5 space-y-2"
            >
              <p className="text-[11px] font-semibold text-[#8A5A14] dark:text-[#FBC94A] leading-snug">
                {journey.slowConnectionMessage}
              </p>
              {onContinueLocally && (
                <button
                  type="button"
                  onClick={onContinueLocally}
                  className="text-[11px] font-extrabold text-[#5B4BE7] dark:text-[#B5ACFF] hover:underline cursor-pointer"
                >
                  Open offline preview on this device →
                </button>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
};
