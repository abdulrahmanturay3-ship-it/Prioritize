import React, { useEffect, useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowRight, Check, ShieldCheck, SlidersHorizontal, Sparkles, X } from 'lucide-react';
import { CharlieBlue } from '../../components/CharlieBlue';
import type { QuietRescueAssessment, RescueActionPlan } from '../../domain/scheduleRescue';
import type { RecoveryOption, TriggerType } from '../../domain/types';
import { EASE_PREMIUM, SPRING_SNAPPY, triggerHaptic } from '../../lib/microInteractions';
import { playSfx } from '../../lib/appSfx';

interface CharlieQuietRescueCardProps {
  assessment: QuietRescueAssessment;
  applying: boolean;
  isOnline: boolean;
  onApplyPlan: (option: RecoveryOption, triggerType: TriggerType) => Promise<void> | void;
  onOpenFullBreakdown: (options: RecoveryOption[], triggerType: TriggerType) => void;
  onDismiss: () => void;
}

export const CharlieQuietRescueCard: React.FC<CharlieQuietRescueCardProps> = ({
  assessment,
  applying,
  isOnline,
  onApplyPlan,
  onOpenFullBreakdown,
  onDismiss,
}) => {
  const prefersReduced = useReducedMotion();

  const quickPlans = useMemo<RescueActionPlan[]>(() => {
    const list: RescueActionPlan[] = [];
    if (assessment.primaryPlan) list.push(assessment.primaryPlan);
    for (const alt of assessment.alternativePlans) {
      if (!list.some((p) => p.id === alt.id)) list.push(alt);
    }
    return list;
  }, [assessment.primaryPlan, assessment.alternativePlans]);

  const [selectedPlanId, setSelectedPlanId] = useState<string>(
    () => assessment.primaryPlan?.id ?? ''
  );

  useEffect(() => {
    if (assessment.primaryPlan) {
      setSelectedPlanId((prev) =>
        quickPlans.some((p) => p.id === prev) ? prev : assessment.primaryPlan!.id
      );
    }
  }, [assessment.signature, assessment.primaryPlan, quickPlans]);

  const activePlan =
    quickPlans.find((p) => p.id === selectedPlanId) ?? assessment.primaryPlan;

  if (!activePlan) return null;

  const isUrgent = assessment.severity === 'urgent';

  return (
    <motion.section
      layout
      role="region"
      aria-label="Charlie Blue schedule rescue suggestion"
      data-testid="charlie-quiet-rescue-card"
      initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -8, scale: 0.99 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.99 }}
      transition={{ duration: 0.24, ease: EASE_PREMIUM }}
      className={`relative overflow-hidden rounded-[24px] border p-4 sm:p-4.5 shadow-[0_8px_28px_rgba(67,50,200,0.08)] dark:shadow-[0_10px_30px_rgba(0,0,0,0.32)] transition-colors ${
        isUrgent
          ? 'bg-linear-to-br from-[#FFFDF7] via-[#FFFFFF] to-[#F7F5FF] dark:from-[#1D1B2C] dark:via-[#17182B] dark:to-[#181931] border-[#F0D38A] dark:border-[#5D4B24]'
          : 'bg-linear-to-br from-[#FAF9FF] via-[#FFFFFF] to-[#F4F1FF] dark:from-[#181931] dark:via-[#16172B] dark:to-[#1B1D39] border-[#DCD6FA] dark:border-[#343866]'
      }`}
    >
      {/* Subtle left accent bar */}
      <span
        aria-hidden="true"
        className={`absolute left-0 inset-y-4 w-[3.5px] rounded-r-full ${
          isUrgent ? 'bg-[#E5A924]' : 'bg-[#5B4BE7] dark:bg-[#8D82FF]'
        }`}
      />

      <div className="pl-2 space-y-3">
        {/* Header Row: Charlie Avatar + Founder Headline + Dismiss */}
        <div className="flex items-start gap-3">
          <div className="shrink-0 -mt-0.5">
            <CharlieBlue
              size={42}
              mood={isUrgent ? 'empathy' : 'pondering'}
              interactive={false}
              ariaLabel="Charlie Blue schedule coach"
            />
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider">
              <Sparkles
                className={`w-3.5 h-3.5 shrink-0 ${
                  isUrgent
                    ? 'text-[#B86E14] dark:text-[#FBC94A]'
                    : 'text-[#5B4BE7] dark:text-[#A9A0FF]'
                }`}
              />
              <span
                className={
                  isUrgent
                    ? 'text-[#B86E14] dark:text-[#FBC94A]'
                    : 'text-[#5B4BE7] dark:text-[#B5ACFF]'
                }
              >
                {assessment.eyebrow}
              </span>
            </div>

            <h3
              data-testid="charlie-rescue-headline"
              className="text-[14.5px] sm:text-[15px] font-extrabold text-[#1A1B2E] dark:text-white leading-snug mt-0.5"
            >
              {assessment.headline}
            </h3>
            <p className="text-xs font-medium text-[#565874] dark:text-[#B5B9D6] mt-0.5 leading-relaxed">
              {assessment.subline}
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              triggerHaptic('tap');
              onDismiss();
            }}
            data-testid="charlie-rescue-dismiss-btn"
            aria-label="Dismiss schedule rescue suggestion"
            className="w-10 h-10 -mr-1.5 -mt-1.5 rounded-xl text-[#7B7D99] hover:text-[#1A1B2E] dark:text-[#9CA0C4] dark:hover:text-white hover:bg-[#EFECFA] dark:hover:bg-[#252847] flex items-center justify-center transition cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Inline Preset Switcher (only when 2+ valid quick plans exist) */}
        {quickPlans.length > 1 && (
          <div
            role="radiogroup"
            aria-label="Quick rescue strategies"
            className="flex flex-wrap items-center gap-1.5"
          >
            {quickPlans.map((plan) => {
              const selected = plan.id === activePlan.id;
              return (
                <button
                  key={plan.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  data-testid={`charlie-rescue-preset-${plan.id}`}
                  onClick={() => {
                    triggerHaptic('select');
                    setSelectedPlanId(plan.id);
                  }}
                  className={`min-h-[36px] px-3 py-1.5 rounded-xl text-[11.5px] font-extrabold border transition cursor-pointer inline-flex items-center gap-1.5 ${
                    selected
                      ? 'bg-[#5B4BE7] border-[#4B3BD6] text-white shadow-xs'
                      : 'bg-white dark:bg-[#1E213D] border-[#E4E0F7] dark:border-[#323663] text-[#454764] dark:text-[#CBD0EA] hover:border-[#ABA2F5]'
                  }`}
                >
                  {selected && <Check className="w-3 h-3 shrink-0" strokeWidth={3} />}
                  <span>{plan.label}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Concrete Before -> After Impact Preview */}
        <div
          data-testid="charlie-rescue-preview"
          className="rounded-2xl bg-[#F7F6FE] dark:bg-[#1E213B] border border-[#E8E4FA] dark:border-[#2F335E] px-3.5 py-2.5 space-y-1.5"
        >
          <div className="text-xs font-extrabold text-[#1A1B2E] dark:text-white leading-snug">
            {activePlan.headline}
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-semibold text-[#555774] dark:text-[#BDC2E0]">
            {activePlan.impactChips.map((chip, idx) => (
              <span key={`${planKey(activePlan.id, idx)}`} className="inline-flex items-center gap-1">
                {idx === 0 && assessment.protectedNeedleMoverTitle && chip.startsWith('Keeps') ? (
                  <ShieldCheck className="w-3.5 h-3.5 text-[#1E7A4F] dark:text-[#5BD19A] shrink-0" />
                ) : (
                  <ArrowRight className="w-3 h-3 text-[#6E64E8] dark:text-[#9F96FF] shrink-0" />
                )}
                <span>{chip}</span>
              </span>
            ))}
          </div>
        </div>

        {/* One-Tap Primary CTA + Full Breakdown */}
        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            transition={SPRING_SNAPPY}
            disabled={!isOnline || applying}
            data-testid="charlie-rescue-apply-btn"
            onClick={() => {
              triggerHaptic('success');
              playSfx('complete');
              void onApplyPlan(activePlan.option, assessment.triggerType);
            }}
            className="min-h-[42px] px-4 rounded-xl bg-[#FBC94A] hover:bg-[#F5BE32] disabled:opacity-50 text-[#1A1B2E] border-b-[3px] border-[#D49D1F] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shadow-xs transition cursor-pointer"
          >
            <span>{applying ? 'Fixing your day...' : activePlan.ctaLabel}</span>
            <ArrowRight className="w-3.5 h-3.5" strokeWidth={2.6} />
          </motion.button>

          {assessment.allOptions.length > 0 && (
            <button
              type="button"
              disabled={applying}
              data-testid="charlie-rescue-breakdown-btn"
              onClick={() => {
                triggerHaptic('tap');
                onOpenFullBreakdown(assessment.allOptions, assessment.triggerType);
              }}
              className="min-h-[42px] px-3.5 rounded-xl bg-white dark:bg-[#202340] hover:bg-[#F2EFFC] dark:hover:bg-[#2A2E52] border border-[#E2DDF8] dark:border-[#343866] text-[#454764] dark:text-[#D5DAEE] text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
              <span>More choices ({assessment.allOptions.length})</span>
            </button>
          )}
        </div>
      </div>
    </motion.section>
  );
};

function planKey(planId: string, idx: number): string {
  return `${planId}-${idx}`;
}
