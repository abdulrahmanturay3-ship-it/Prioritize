import React from 'react';
import { motion } from 'motion/react';
import { Check, Pause, Play } from 'lucide-react';
import {
  formatCountdownClock,
  type FocusSessionState,
} from '../domain/focusTimer';

interface FocusMiniBarProps {
  session: FocusSessionState;
  secondsLeft: number;
  isOnline: boolean;
  variant?: 'bar' | 'sidebar';
  onExpand: () => void;
  onTogglePause: () => void;
  onComplete: () => void;
}

/**
 * Persistent floating Focus Mini-Bar anchored in the desktop sidebar or above the mobile bottom dock
 * whenever a focus session is active in the background.
 */
export const FocusMiniBar: React.FC<FocusMiniBarProps> = ({
  session,
  secondsLeft,
  isOnline,
  variant = 'bar',
  onExpand,
  onTogglePause,
  onComplete,
}) => {
  const progress =
    session.totalSeconds > 0
      ? Math.max(0, Math.min(1, secondsLeft / session.totalSeconds))
      : 0;
  const r = 13;
  const circ = 2 * Math.PI * r;
  const dashOffset = circ * (1 - progress);
  const formattedClock = formatCountdownClock(secondsLeft);

  if (variant === 'sidebar') {
    return (
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 12 }}
        transition={{ type: 'spring', stiffness: 400, damping: 32 }}
        aria-label="Active focus session bar"
        className="w-full rounded-[20px] bg-linear-to-br from-[#3E2DC2] via-[#5543E0] to-[#7458F5] text-white p-3 shadow-md shadow-[#4332C8]/25 border border-white/15 space-y-2.5"
      >
        <button
          type="button"
          onClick={onExpand}
          aria-label={`Open active focus for ${session.taskTitle}`}
          className="w-full min-w-0 flex items-center gap-2.5 text-left cursor-pointer group"
        >
          <div className="relative w-9 h-9 flex items-center justify-center shrink-0">
            <svg className="w-9 h-9 -rotate-90" viewBox="0 0 34 34" aria-hidden="true">
              <circle
                cx="17"
                cy="17"
                r={r}
                stroke="rgba(255,255,255,0.22)"
                strokeWidth="3"
                fill="none"
              />
              <circle
                cx="17"
                cy="17"
                r={r}
                stroke="#FBC94A"
                strokeWidth="3"
                strokeLinecap="round"
                fill="none"
                strokeDasharray={circ}
                strokeDashoffset={dashOffset}
                className="transition-[stroke-dashoffset] duration-300"
              />
            </svg>
            <span
              className={`w-2 h-2 rounded-full ${
                session.isRunning ? 'bg-[#FBC94A]' : 'bg-white/55'
              }`}
            />
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-1.5">
              <span className="text-[10px] font-extrabold tracking-wide text-[#FFE49B] whitespace-nowrap">
                {session.isRunning ? 'Focusing' : 'Paused'}
              </span>
              <span
                data-testid="focus-minibar-clock"
                className="text-xs font-extrabold tabular-nums text-white whitespace-nowrap shrink-0"
              >
                {formattedClock}
              </span>
            </div>
            <div className="text-xs font-bold text-white/95 truncate leading-tight mt-0.5 group-hover:underline">
              {session.taskTitle}
            </div>
          </div>
        </button>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={onTogglePause}
            aria-label={session.isRunning ? 'Pause focus timer' : 'Resume focus timer'}
            className="min-h-[34px] rounded-xl bg-white/16 hover:bg-white/25 active:scale-95 inline-flex items-center justify-center gap-1.5 text-[11px] font-extrabold text-white transition cursor-pointer whitespace-nowrap"
          >
            {session.isRunning ? (
              <>
                <Pause className="w-3.5 h-3.5 shrink-0" />
                <span>Pause</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5 fill-current shrink-0" />
                <span>Resume</span>
              </>
            )}
          </button>

          <button
            type="button"
            disabled={!isOnline}
            onClick={onComplete}
            aria-label={`Complete ${session.taskTitle}`}
            className="min-h-[34px] rounded-xl bg-[#FBC94A] hover:bg-[#F5BE32] active:scale-95 disabled:opacity-50 inline-flex items-center justify-center gap-1.5 text-[11px] font-extrabold text-[#1A1B2E] transition shadow-xs cursor-pointer whitespace-nowrap"
          >
            <Check className="w-3.5 h-3.5 shrink-0" strokeWidth={2.8} />
            <span>Done</span>
          </button>
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 16 }}
      transition={{ type: 'spring', stiffness: 400, damping: 32 }}
      aria-label="Active focus session bar"
      className="w-full rounded-[22px] bg-linear-to-r from-[#3E2DC2] via-[#5543E0] to-[#7458F5] text-white px-3 py-2.5 shadow-lg shadow-[#4332C8]/30 border border-white/15 flex items-center gap-2.5"
    >
      {/* Tap left/center area to expand full FocusView */}
      <button
        type="button"
        onClick={onExpand}
        aria-label={`Open active focus for ${session.taskTitle}`}
        className="flex-1 min-w-0 flex items-center gap-2.5 text-left cursor-pointer"
      >
        <div className="relative w-9 h-9 flex items-center justify-center shrink-0">
          <svg className="w-9 h-9 -rotate-90" viewBox="0 0 34 34" aria-hidden="true">
            <circle
              cx="17"
              cy="17"
              r={r}
              stroke="rgba(255,255,255,0.22)"
              strokeWidth="3"
              fill="none"
            />
            <circle
              cx="17"
              cy="17"
              r={r}
              stroke="#FBC94A"
              strokeWidth="3"
              strokeLinecap="round"
              fill="none"
              strokeDasharray={circ}
              strokeDashoffset={dashOffset}
              className="transition-[stroke-dashoffset] duration-300"
            />
          </svg>
          <span
            className={`w-2 h-2 rounded-full ${
              session.isRunning ? 'bg-[#FBC94A]' : 'bg-white/55'
            }`}
          />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-[10px] font-extrabold tracking-wide text-[#FFE49B] whitespace-nowrap">
              {session.isRunning ? 'Focusing' : 'Paused'}
            </span>
            <span
              data-testid="focus-minibar-clock"
              className="text-xs font-extrabold tabular-nums text-white whitespace-nowrap shrink-0"
            >
              {formattedClock}
            </span>
          </div>
          <div className="text-xs font-bold text-white/95 truncate leading-tight mt-0.5">
            {session.taskTitle}
          </div>
        </div>
      </button>

      {/* Direct Pause/Resume & Complete controls without opening the full view */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={onTogglePause}
          aria-label={session.isRunning ? 'Pause focus timer' : 'Resume focus timer'}
          className="w-9 h-9 rounded-full bg-white/16 hover:bg-white/25 active:scale-95 flex items-center justify-center text-white transition cursor-pointer"
        >
          {session.isRunning ? (
            <Pause className="w-4 h-4" />
          ) : (
            <Play className="w-4 h-4 fill-current" />
          )}
        </button>

        <button
          type="button"
          disabled={!isOnline}
          onClick={onComplete}
          aria-label={`Complete ${session.taskTitle}`}
          className="w-9 h-9 rounded-full bg-[#FBC94A] hover:bg-[#F5BE32] active:scale-95 disabled:opacity-50 flex items-center justify-center text-[#1A1B2E] transition shadow-xs cursor-pointer"
        >
          <Check className="w-4 h-4" strokeWidth={2.7} />
        </button>
      </div>
    </motion.div>
  );
};
