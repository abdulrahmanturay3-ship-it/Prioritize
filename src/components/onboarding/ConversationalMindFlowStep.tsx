import React, { useEffect, useRef } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowRight, Check, ShieldCheck } from 'lucide-react';
import {
  buildCharliePsychologySynthesis,
  getTailoredMindFlowChoices,
  type LifeFieldId,
} from '../../domain/onboardingPersona';
import type { PsychologyStyleId } from '../../domain/onboardingSteps';
import { EASE_PREMIUM, SPRING_SNAPPY, triggerHaptic } from '../../lib/microInteractions';
import { playSfx } from '../../lib/appSfx';
import { CharlieTypingBubble } from './CharlieTypingBubble';

interface ConversationalMindFlowStepProps {
  firstName: string;
  lifeField: LifeFieldId | null;
  customLifeField: string;
  psychologyStyle: PsychologyStyleId;
  onSelectPsychologyStyle: (styleId: PsychologyStyleId) => void;
  onContinue: () => void;
}

/**
 * Step 2: Focused, Single-Screen Conversational Pace Discovery with Charlie Blue.
 * Uses top-safe flex centering (`my-auto` inside a normal flow scroller) so short
 * mobile viewports NEVER clip the user echo or Charlie's reply above scrollTop = 0.
 */
export const ConversationalMindFlowStep: React.FC<ConversationalMindFlowStepProps> = ({
  firstName,
  lifeField,
  customLifeField,
  psychologyStyle,
  onSelectPsychologyStyle,
  onContinue,
}) => {
  const prefersReduced = useReducedMotion();
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
  }, []);

  const choices = getTailoredMindFlowChoices(lifeField, customLifeField);
  const synthesis = buildCharliePsychologySynthesis({
    firstName,
    fieldId: lifeField,
    customField: customLifeField,
    psychologyStyle,
    derailerId: null,
  });

  const echoText = firstName
    ? `I'm ${firstName}`
    : lifeField === 'custom' && customLifeField.trim()
      ? customLifeField.trim()
      : null;

  return (
    <motion.section
      key="step-mirror"
      data-testid="onboarding-step-mirror"
      initial={prefersReduced ? { opacity: 0 } : { opacity: 0, x: 16 }}
      animate={{ opacity: 1, x: 0 }}
      exit={prefersReduced ? { opacity: 0 } : { opacity: 0, x: -16 }}
      transition={{ duration: 0.22, ease: EASE_PREMIUM }}
      className="flex-1 min-h-0 flex flex-col"
    >
      {/* Top-safe scroll area: my-auto centers on tall screens & anchors safely to top on small phones */}
      <div
        ref={scrollContainerRef}
        className="flex-1 min-h-0 overflow-y-auto overscroll-contain py-2 pr-0.5 flex flex-col"
      >
        <div className="lg:my-auto flex flex-col gap-3.5 py-1">
          {/* Natural User Echo Bubble */}
          {echoText && (
            <motion.div
              initial={prefersReduced ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.18, ease: EASE_PREMIUM }}
              className="flex justify-end"
            >
              <div
                data-testid="onboarding-user-echo"
                className="rounded-2xl rounded-tr-sm bg-[#5B4BE7] text-white px-3.5 py-2 text-xs font-bold shadow-xs max-w-[85%]"
              >
                {echoText}
              </div>
            </motion.div>
          )}

          {/* Charlie Blue Live Conversational Reply */}
          <CharlieTypingBubble
            mood="empathy"
            message={synthesis.reply}
            testId="onboarding-charlie-bubble"
          />

          {/* One Clear Choice: Field-Tailored Mind-Flow Pace */}
          <div className="space-y-2">
            <div className="text-xs font-extrabold text-[#52546E] dark:text-[#A4A8C7] px-0.5">
              How does your mind win a busy day?
            </div>
            <div
              role="radiogroup"
              aria-label="How does your mind win a busy day"
              className="space-y-2"
            >
              {choices.map((opt, idx) => {
                const active = psychologyStyle === opt.id;
                return (
                  <motion.button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    initial={prefersReduced ? false : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: 0.2,
                      delay: prefersReduced ? 0 : 0.04 * idx,
                      ease: EASE_PREMIUM,
                    }}
                    whileTap={{ scale: 0.98 }}
                    data-testid={`onboarding-psych-${opt.id}`}
                    onClick={() => {
                      triggerHaptic('select');
                      playSfx('click');
                      onSelectPsychologyStyle(opt.id);
                    }}
                    className={`w-full px-4 py-3 rounded-2xl border text-left flex items-center justify-between gap-3 transition cursor-pointer ${
                      active
                        ? 'bg-[#5B4BE7] border-[#5B4BE7] text-white shadow-[0_8px_18px_rgba(91,75,231,0.22)]'
                        : 'bg-[#F8F7FE] dark:bg-[#191C34] border-[#E8E5F8] dark:border-[#2B2F52] text-[#1A1B2E] dark:text-[#F4F5FF] hover:border-[#5B4BE7]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-[13px] font-extrabold leading-tight">
                        {opt.title}
                      </div>
                      <div
                        className={`text-[11.5px] font-medium mt-0.5 leading-snug ${
                          active ? 'text-white/85' : 'text-[#646683] dark:text-[#9CA0C4]'
                        }`}
                      >
                        {opt.subtitle}
                      </div>
                    </div>
                    <span
                      className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 transition ${
                        active
                          ? 'bg-white/24 text-white'
                          : 'bg-[#ECEAFE] dark:bg-[#272B4E] text-transparent'
                      }`}
                    >
                      <Check className="w-3 h-3" strokeWidth={3} />
                    </span>
                  </motion.button>
                );
              })}
            </div>
          </div>

          {/* Live Accurate Charlie's Rule Preview */}
          <motion.div
            key={`${psychologyStyle}-${synthesis.recommendedBufferMinutes}`}
            initial={prefersReduced ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={SPRING_SNAPPY}
            data-testid="charlie-psychology-synthesis"
            className="rounded-2xl bg-[#FFF9E8] dark:bg-[#241E12] border border-[#F3DC9B] dark:border-[#5C481E] px-3.5 py-3 flex items-start gap-2.5"
          >
            <span className="w-6 h-6 rounded-lg bg-[#FBC94A] text-[#151628] flex items-center justify-center shrink-0 mt-0.5">
              <ShieldCheck className="w-3.5 h-3.5" />
            </span>
            <div className="min-w-0">
              <div className="text-[10.5px] font-extrabold uppercase tracking-wider text-[#9A5B0F] dark:text-[#FCD36A]">
                Charlie&apos;s Rule · {synthesis.recommendedBufferMinutes}m Buffers
              </div>
              <p className="text-xs font-semibold text-[#1A1B2E] dark:text-[#F4F5FF] leading-snug mt-0.5">
                {synthesis.protectiveRule}
              </p>
            </div>
          </motion.div>
        </div>
      </div>

      {/* Pinned Bottom CTA */}
      <div className="shrink-0 pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom))] lg:pb-0">
        <motion.button
          type="button"
          whileTap={{ scale: 0.98 }}
          onClick={onContinue}
          data-testid="onboarding-continue-btn"
          className="w-full min-h-[52px] px-6 rounded-2xl bg-[#5B4BE7] hover:bg-[#4938D6] text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-[0_10px_24px_rgba(91,75,231,0.24)] transition cursor-pointer"
        >
          <span>Shape my daily rhythm</span>
          <ArrowRight className="w-4 h-4" />
        </motion.button>
      </div>
    </motion.section>
  );
};
