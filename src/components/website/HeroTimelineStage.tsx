import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowRight, BellRing, Lock, Sparkles, TriangleAlert } from 'lucide-react';
import { CharlieBlue, type CharlieMood } from '../CharlieBlue';
import { DailyProgressRing, TopographicContourOverlay } from '../artwork/TopographicHeroCanvas';
import { computeCharlieGazeVector } from '../../domain/charlieBehavior';
import {
  computeDayHealth,
  formatClockMinutes,
  formatCountdownClock,
  formatDurationCompact,
  type PainScenario,
} from '../../domain/websiteDemo';
import { EASE_PREMIUM, SPRING_GENTLE, SPRING_SNAPPY } from '../../lib/microInteractions';

interface HeroTimelineStageProps {
  scenario: PainScenario;
  stageMode: 'chaos' | 'prioritize';
  onStageModeChange: (mode: 'chaos' | 'prioritize') => void;
  onOpenApp: () => void;
}

export const HeroTimelineStage: React.FC<HeroTimelineStageProps> = ({
  scenario,
  stageMode,
  onStageModeChange,
  onOpenApp,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const [heroGaze, setHeroGaze] = useState<{ x: number; y: number } | null>(null);
  const [charlieReact, setCharlieReact] = useState<'idle' | 'petted' | 'tapped'>('idle');
  const [remainingSeconds, setRemainingSeconds] = useState(scenario.liveRemainingSeconds);

  const charlieAnchorRef = useRef<HTMLDivElement | null>(null);
  const reactTimerRef = useRef<number | null>(null);

  // Sync live countdown whenever the visitor switches pain scenarios
  useEffect(() => {
    setRemainingSeconds(scenario.liveRemainingSeconds);
  }, [scenario.id, scenario.liveRemainingSeconds]);

  // Subtle 1s live timer tick while in Prioritize Flow mode
  useEffect(() => {
    if (prefersReducedMotion || stageMode !== 'prioritize') return;
    const id = window.setInterval(() => {
      setRemainingSeconds((prev) => (prev > 60 ? prev - 1 : scenario.liveRemainingSeconds));
    }, 1000);
    return () => window.clearInterval(id);
  }, [prefersReducedMotion, stageMode, scenario.liveRemainingSeconds]);

  // Cursor gaze tracking for Charlie Blue on desktop mouse pointers
  useEffect(() => {
    const handleMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const el = charlieAnchorRef.current;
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
      if (reactTimerRef.current) window.clearTimeout(reactTimerRef.current);
    };
  }, []);

  const health = useMemo(
    () =>
      computeDayHealth(
        scenario.structuredBlocks,
        scenario.wakeMinutes,
        scenario.sleepMinutes
      ),
    [scenario]
  );

  const charlieMood: CharlieMood =
    charlieReact === 'petted'
      ? 'affectionate'
      : charlieReact === 'tapped'
        ? 'excited'
        : stageMode === 'chaos'
          ? 'empathy'
          : 'greeting';

  const charlieCaption =
    charlieReact === 'petted'
      ? 'Hehe, ready when you are!'
      : charlieReact === 'tapped'
        ? 'Tap "Organize" or open the app!'
        : stageMode === 'chaos'
          ? scenario.charlieChaosNote
          : scenario.charlieCalmNote;

  const triggerReaction = (kind: 'petted' | 'tapped') => {
    setCharlieReact(kind);
    if (reactTimerRef.current) window.clearTimeout(reactTimerRef.current);
    reactTimerRef.current = window.setTimeout(() => setCharlieReact('idle'), 2300);
  };

  return (
    <div
      data-testid="hero-motion-stage"
      className="relative rounded-[28px] border border-[#DDD9F5] bg-white shadow-[0_24px_64px_rgba(39,30,112,0.14)] overflow-hidden"
    >
      {/* Signature Prioritize Purple Topographic Header */}
      <div className="relative overflow-hidden bg-gradient-to-br from-[#5B4BE7] via-[#4F40E8] to-[#3B2DC2] px-5 pt-5 pb-5 sm:px-6 text-white">
        <TopographicContourOverlay variant="hero" />

        <div className="relative z-10 flex items-center justify-between gap-4">
          <div className="min-w-0 space-y-1.5">
            <div className="flex items-center gap-2 text-[11px] font-bold text-[#FFE484] tracking-wide">
              <span>{scenario.shortLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="text-white/85 tabular-nums">{scenario.currentTimeLabel}</span>
            </div>

            <div className="font-['Plus_Jakarta_Sans'] text-lg sm:text-xl font-extrabold tracking-tight leading-snug">
              {stageMode === 'prioritize'
                ? 'Your Honest 24h Flow'
                : 'Unbounded To-Do Chaos'}
            </div>

            <div className="text-xs font-medium text-white/80 tabular-nums">
              {stageMode === 'prioritize'
                ? `${formatDurationCompact(health.plannedMinutes)} planned · ${formatDurationCompact(health.openMinutes)} breathing room`
                : '5 colliding tasks · 0 protected meals · 11:45 PM burnout'}
            </div>
          </div>

          <DailyProgressRing
            percent={stageMode === 'prioritize' ? 68 : 14}
            size={74}
            strokeWidth={7}
            label={stageMode === 'prioritize' ? 'Flow' : 'Chaos'}
          />
        </div>

        {/* Interactive Before/After Switcher Right Inside the Live Product Stage */}
        <div className="relative z-10 mt-4 flex flex-wrap items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="Toggle hero stage between messy list and Prioritize flow"
            className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#151628]/25 backdrop-blur-sm border border-white/15"
          >
            <button
              type="button"
              role="tab"
              aria-selected={stageMode === 'chaos'}
              onClick={() => onStageModeChange('chaos')}
              className={`min-h-[36px] px-3.5 py-1.5 rounded-lg text-xs font-extrabold transition cursor-pointer ${
                stageMode === 'chaos'
                  ? 'bg-[#FFE4E6] text-[#9F1239] shadow-xs'
                  : 'text-white/85 hover:text-white'
              }`}
            >
              Messy List
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={stageMode === 'prioritize'}
              onClick={() => onStageModeChange('prioritize')}
              className={`min-h-[36px] px-3.5 py-1.5 rounded-lg text-xs font-extrabold transition cursor-pointer ${
                stageMode === 'prioritize'
                  ? 'bg-white text-[#151628] shadow-xs'
                  : 'text-white/85 hover:text-white'
              }`}
            >
              Prioritize Flow
            </button>
          </div>

          {stageMode === 'chaos' ? (
            <button
              type="button"
              onClick={() => onStageModeChange('prioritize')}
              className="min-h-[36px] px-3.5 py-1.5 rounded-lg bg-[#FBC94A] hover:bg-[#F3BD32] text-[#151628] text-xs font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Fix This Day</span>
            </button>
          ) : (
            <span className="text-[11px] font-bold text-white/90 tabular-nums">
              {health.protectedRestLabel}
            </span>
          )}
        </div>
      </div>

      {/* Live Animated Canvas Body */}
      <div className="p-4 sm:p-5 bg-[#FAF9FE]">
        <AnimatePresence mode="wait" initial={false}>
          {stageMode === 'chaos' ? (
            <motion.div
              key={`chaos-${scenario.id}`}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.22, ease: EASE_PREMIUM }}
              className="space-y-2.5"
            >
              {scenario.chaosItems.map((item, idx) => (
                <motion.div
                  key={item.id}
                  initial={
                    prefersReducedMotion
                      ? { opacity: 0 }
                      : { opacity: 0, x: idx % 2 === 0 ? -12 : 12, rotate: item.tiltDeg }
                  }
                  animate={{
                    opacity: 1,
                    x: 0,
                    rotate: prefersReducedMotion ? 0 : item.tiltDeg * 0.65,
                  }}
                  transition={{ delay: idx * 0.04, ...SPRING_GENTLE }}
                  className="rounded-2xl bg-[#FFF6F6] border border-[#F3D2D2] px-3.5 py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <TriangleAlert className="w-4 h-4 text-[#D92D20] shrink-0" />
                    <span className="text-xs sm:text-[13px] font-bold text-[#7A271A] truncate">
                      {item.label}
                    </span>
                  </div>
                  <span className="text-[11px] font-extrabold text-[#B42318] shrink-0 whitespace-nowrap">
                    {item.issue}
                  </span>
                </motion.div>
              ))}
            </motion.div>
          ) : (
            <motion.div
              key={`flow-${scenario.id}`}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.24, ease: EASE_PREMIUM }}
              className="space-y-2.5"
            >
              {scenario.structuredBlocks.map((block, idx) => {
                const startLabel = formatClockMinutes(block.startMinutes);
                const endLabel = formatClockMinutes(block.startMinutes + block.durationMinutes);
                const isLive = Boolean(block.isLive);

                return (
                  <motion.div
                    key={block.id}
                    layout
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: idx * 0.05, ...SPRING_SNAPPY }}
                    className={`rounded-2xl px-4 py-3 border transition-colors ${
                      isLive
                        ? 'bg-[#4F40E8] border-[#4333D6] text-white shadow-[0_12px_28px_rgba(79,64,232,0.24)]'
                        : block.protected
                          ? 'bg-white border-[#D9EFE2] text-[#151628]'
                          : 'bg-white border-[#E6E4F4] text-[#151628]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div
                          className={`flex items-center gap-1.5 text-[11px] font-bold tabular-nums ${
                            isLive
                              ? 'text-[#FFE484]'
                              : block.protected
                                ? 'text-[#1E7A4F]'
                                : 'text-[#5C5E7A]'
                          }`}
                        >
                          <span>
                            {startLabel} – {endLabel}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{formatDurationCompact(block.durationMinutes)}</span>
                        </div>
                        <div className="text-xs sm:text-sm font-extrabold mt-0.5 truncate">
                          {block.title}
                        </div>
                      </div>

                      {isLive ? (
                        <div className="shrink-0 rounded-lg bg-[#FBC94A] text-[#151628] px-2.5 py-1 text-xs font-extrabold tabular-nums">
                          {formatCountdownClock(remainingSeconds)}
                        </div>
                      ) : block.protected ? (
                        <span className="shrink-0 inline-flex items-center gap-1 text-[11px] font-bold text-[#1E7A4F]">
                          <Lock className="w-3 h-3" />
                          Protected
                        </span>
                      ) : (
                        <span className="shrink-0 inline-flex items-center gap-1 text-[11px] font-bold text-[#4F40E8]">
                          <BellRing className="w-3 h-3" />
                          Chime
                        </span>
                      )}
                    </div>

                    {isLive && (
                      <div className="mt-2.5 space-y-1.5">
                        <div className="h-1.5 w-full rounded-full bg-white/20 overflow-hidden">
                          <motion.div
                            className="h-full w-full rounded-full bg-[#FBC94A] origin-left"
                            animate={
                              prefersReducedMotion
                                ? { scaleX: 0.42 }
                                : { scaleX: [0.24, 0.78, 0.24] }
                            }
                            transition={{
                              repeat: Infinity,
                              duration: 9,
                              ease: 'easeInOut',
                            }}
                          />
                        </div>
                        <div className="flex items-center justify-between text-[11px] font-semibold text-white/85">
                          <span>{block.chimeLabel}</span>
                          <span>On pace</span>
                        </div>
                      </div>
                    )}
                  </motion.div>
                );
              })}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Interactive Charlie Blue Companion Bar at Base of Stage */}
        <div className="mt-4 pt-3.5 border-t border-[#E6E4F4] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div ref={charlieAnchorRef} className="shrink-0">
              <CharlieBlue
                size={52}
                mood={charlieMood}
                gazeVector={heroGaze}
                onTap={() => triggerReaction('tapped')}
                onPet={() => triggerReaction('petted')}
                ariaLabel="Tap or press and hold Charlie Blue on the Prioritize interactive stage"
              />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-extrabold text-[#4F40E8]">
                Charlie Blue · Tap or hold me
              </div>
              <p className="text-xs font-semibold text-[#3C3E58] leading-snug line-clamp-2">
                {charlieCaption}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenApp}
            className="shrink-0 min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#151628] hover:bg-[#272948] text-white text-xs font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer"
          >
            <span>Try Live</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
