import React from 'react';
import { motion } from 'motion/react';
import { CheckCircle2, Clock, Lock, Sparkles } from 'lucide-react';
import { CharlieBlue, type CharlieMood } from '../CharlieBlue';
import { TopographicContourOverlay } from '../artwork/TopographicHeroCanvas';
import { formatMinutesTo12h, parseHHMMToMinutes } from '../../domain/blueprint';
import { SPRING_SNAPPY } from '../../lib/microInteractions';
import { ONBOARDING_STEP_LABELS } from '../../domain/onboardingSteps';
import type { OnboardingDraft } from '../../domain/types';

interface OnboardingDesktopPreviewProps {
  stepIndex: number;
  draft: OnboardingDraft;
  wakeLabel: string;
  sleepLabel: string;
  openHoursLabel: string;
  charlieMood: CharlieMood;
  charlieNote: string;
  charlieGaze?: { x: number; y: number } | null;
  onTapCharlie?: () => void;
  onPetCharlie?: () => void;
}

const STEP_LABELS = ONBOARDING_STEP_LABELS;

export const OnboardingDesktopPreview: React.FC<OnboardingDesktopPreviewProps> = ({
  stepIndex,
  draft,
  wakeLabel,
  sleepLabel,
  openHoursLabel,
  charlieMood,
  charlieNote,
  charlieGaze = null,
  onTapCharlie,
  onPetCharlie,
}) => {
  const firstName = draft.displayName.trim().split(/\s+/)[0] || '';
  const enabledAnchors = draft.anchors.filter((a) => a.enabled).slice(0, 6);
  const previewTasks = draft.tasks.slice(0, 3);

  return (
    <aside
      data-testid="onboarding-desktop-preview"
      className="hidden lg:flex lg:flex-col rounded-[28px] bg-[#151628] text-white border border-[#282B4E] shadow-[0_24px_60px_rgba(21,22,40,0.22)] overflow-hidden relative"
    >
      <TopographicContourOverlay variant="hero" className="opacity-65" />

      <div className="relative z-10 p-7 space-y-6">
        {/* Header with Founding Cohort Frame */}
        <div className="space-y-1.5 min-w-0">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-[#FBC94A]">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Prioritize Beta · Founding Cohort (50 Spots)</span>
          </div>
          <h2 className="font-['Plus_Jakarta_Sans'] text-xl font-extrabold tracking-tight leading-snug truncate">
            {firstName ? `${firstName}'s Honest 24h Day` : 'Your Honest 24h Day'}
          </h2>
          <p className="text-xs font-medium text-white/75 tabular-nums">
            {wakeLabel} – {sleepLabel} · {openHoursLabel} open space
          </p>
        </div>

        {/* Live Interactive Charlie Blue Coaching Strip */}
        <div className="rounded-2xl bg-white/8 border border-white/12 p-3.5 flex items-center gap-3.5">
          <div className="shrink-0">
            <CharlieBlue
              size={54}
              mood={charlieMood}
              gazeVector={charlieGaze}
              onTap={onTapCharlie}
              onPet={onPetCharlie}
              ariaLabel="Charlie Blue live onboarding companion"
            />
          </div>
          <div className="min-w-0 space-y-0.5">
            <div className="text-[11px] font-extrabold text-[#FBC94A]">
              Charlie Blue · {STEP_LABELS[stepIndex] ?? 'Setup'}
            </div>
            <p className="text-xs font-medium text-white/85 leading-relaxed line-clamp-2">
              {charlieNote}
            </p>
          </div>
        </div>

        {/* Live Protected Anchors Preview */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between text-[11px] font-bold text-white/65">
            <span>Protected meals &amp; breaks</span>
            <span className="tabular-nums text-[#FBC94A]">
              {draft.anchors.filter((a) => a.enabled).length} saved
            </span>
          </div>

          <div className="space-y-2">
            {enabledAnchors.map((anchor) => (
              <motion.div
                key={anchor.id}
                layout
                transition={SPRING_SNAPPY}
                className="rounded-xl bg-white/8 border border-white/10 px-3.5 py-2.5 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Lock className="w-3.5 h-3.5 text-[#4ADE80] shrink-0" />
                  <span className="text-xs font-bold text-white truncate">{anchor.title}</span>
                </div>
                <span className="text-[11px] font-bold text-white/75 tabular-nums shrink-0">
                  {formatMinutesTo12h(parseHHMMToMinutes(anchor.startTime))}
                </span>
              </motion.div>
            ))}
          </div>
        </div>

        {/* Live First Tasks Preview */}
        <div className="space-y-2 pt-1 border-t border-white/10">
          <div className="flex items-center justify-between text-[11px] font-bold text-white/65">
            <span>Today&apos;s top tasks</span>
            <span className="tabular-nums text-white/80">{draft.tasks.length} added</span>
          </div>

          {previewTasks.length > 0 ? (
            <div className="space-y-1.5">
              {previewTasks.map((task) => (
                <div
                  key={task.id}
                  className="rounded-xl bg-[#4F40E8]/35 border border-[#7C6FFF]/35 px-3.5 py-2 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#FBC94A] shrink-0" />
                    <span className="text-xs font-bold text-white truncate">{task.title}</span>
                  </div>
                  <span className="text-[11px] font-bold text-[#FFE484] tabular-nums shrink-0">
                    {task.estimateMinutes >= 60
                      ? task.estimateMinutes % 60 === 0
                        ? `${Math.floor(task.estimateMinutes / 60)}h`
                        : `${Math.floor(task.estimateMinutes / 60)}h ${task.estimateMinutes % 60}m`
                      : `${task.estimateMinutes}m`}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-xl bg-white/5 border border-dashed border-white/15 px-3.5 py-2.5 flex items-center gap-2 text-xs text-white/60">
              <Clock className="w-3.5 h-3.5 shrink-0" />
              <span>Your first focus tasks will appear here as you add them.</span>
            </div>
          )}
        </div>

        {/* Quiet Footer */}
        <div className="pt-2 flex items-center justify-between text-[11px] font-semibold text-white/60">
          <span>Free Founding Access</span>
          <span>Esc to go back</span>
        </div>
      </div>
    </aside>
  );
};
