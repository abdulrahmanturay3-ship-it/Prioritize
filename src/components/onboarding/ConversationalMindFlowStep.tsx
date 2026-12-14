import React from 'react';
import { motion } from 'motion/react';
import { ArrowRight, Check, Plus, ShieldCheck } from 'lucide-react';
import {
  HEAVIEST_LOAD_OPTIONS,
  MAX_HEAVY_LOAD_PICKS,
  type HeavyLoadId,
} from '../../domain/onboardingPersonalization';
import {
  DAY_DERAILER_OPTIONS,
  LIFE_FIELD_OPTIONS,
  buildCharliePsychologySynthesis,
  getTailoredMindFlowChoices,
  type DayDerailerId,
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
  derailerId: DayDerailerId | null;
  selectedLoads: HeavyLoadId[];
  customMindNote: string;
  onSelectPsychologyStyle: (styleId: PsychologyStyleId) => void;
  onSelectDerailer: (derailerId: DayDerailerId) => void;
  onToggleLoad: (loadId: HeavyLoadId) => void;
  onChangeCustomMindNote: (note: string) => void;
  onContinue: () => void;
}

/**
 * Step 2: GenSpark-Inspired Interactive Psychological Discovery with Charlie Blue.
 * Echoes the user's identity in a live chat bubble, asks what quietly derails their day
 * and how their mind flows best, and synthesizes a concrete Timeline Rule before building.
 */
export const ConversationalMindFlowStep: React.FC<ConversationalMindFlowStepProps> = ({
  firstName,
  lifeField,
  customLifeField,
  psychologyStyle,
  derailerId,
  selectedLoads,
  customMindNote,
  onSelectPsychologyStyle,
  onSelectDerailer,
  onToggleLoad,
  onChangeCustomMindNote,
  onContinue,
}) => {
  const choices = getTailoredMindFlowChoices(lifeField, customLifeField);
  const synthesis = buildCharliePsychologySynthesis({
    firstName,
    fieldId: lifeField,
    customField: customLifeField,
    psychologyStyle,
    derailerId,
    customMindNote,
  });

  const fieldLabel =
    lifeField === 'custom' && customLifeField.trim()
      ? customLifeField.trim()
      : LIFE_FIELD_OPTIONS.find((f) => f.id === lifeField)?.label ?? null;

  return (
    <motion.section
      key="step-mirror"
      data-testid="onboarding-step-mirror"
      initial={{ opacity: 0, x: 18 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -18 }}
      transition={{ duration: 0.2, ease: EASE_PREMIUM }}
      className="flex-1 min-h-0 flex flex-col"
    >
      <div className="flex-1 min-h-0 overflow-y-auto py-1.5 flex flex-col gap-3.5 pr-0.5">
        {/* User Conversation Echo Pill (GenSpark-style chat rhythm) */}
        {(firstName || fieldLabel) && (
          <div className="flex justify-end">
            <div
              data-testid="onboarding-user-echo"
              className="rounded-2xl rounded-tr-sm bg-[#5B4BE7] text-white px-3.5 py-2 text-xs font-bold shadow-xs max-w-[85%]"
            >
              {[firstName && `I'm ${firstName}`, fieldLabel].filter(Boolean).join(' · ')}
            </div>
          </div>
        )}

        {/* Charlie Blue Live Conversational Synthesis Bubble */}
        <CharlieTypingBubble
          mood={derailerId ? 'empathy' : 'thinking'}
          message={synthesis.reply}
          testId="onboarding-charlie-bubble"
        />

        {/* Psychological Question 1: What quietly derails your day? */}
        <div className="space-y-1.5">
          <div className="text-xs font-extrabold text-[#52546E] dark:text-[#A4A8C7] px-0.5">
            1. What quietly derails your day most often?
          </div>
          <div
            role="radiogroup"
            aria-label="What quietly derails your day most often"
            className="flex flex-wrap gap-1.5"
          >
            {DAY_DERAILER_OPTIONS.map((opt) => {
              const active = derailerId === opt.id;
              return (
                <motion.button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  whileTap={{ scale: 0.97 }}
                  transition={SPRING_SNAPPY}
                  data-testid={`onboarding-derailer-${opt.id}`}
                  onClick={() => {
                    triggerHaptic('select');
                    playSfx('click');
                    onSelectDerailer(opt.id);
                  }}
                  className={`min-h-[36px] px-3 py-1.5 rounded-xl border text-left text-[11.5px] font-extrabold transition cursor-pointer ${
                    active
                      ? 'bg-[#151628] dark:bg-[#FBC94A] border-[#151628] dark:border-[#FBC94A] text-white dark:text-[#151628] shadow-xs'
                      : 'bg-[#FAF9FE] dark:bg-[#191C34] border-[#E6E2F8] dark:border-[#2B2F52] text-[#353752] dark:text-[#E5E7FA] hover:border-[#5B4BE7]'
                  }`}
                >
                  {opt.label}
                </motion.button>
              );
            })}
          </div>
        </div>

        {/* Psychological Question 2: Field-Tailored Mind-Flow Pace */}
        <div className="space-y-1.5">
          <div className="text-xs font-extrabold text-[#52546E] dark:text-[#A4A8C7] px-0.5">
            2. How does your mind win a busy day?
          </div>
          <div
            role="radiogroup"
            aria-label="How should Charlie pace your day"
            className="space-y-1.5"
          >
            {choices.map((opt) => {
              const active = psychologyStyle === opt.id;
              return (
                <motion.button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  whileTap={{ scale: 0.98 }}
                  transition={SPRING_SNAPPY}
                  data-testid={`onboarding-psych-${opt.id}`}
                  onClick={() => {
                    triggerHaptic('select');
                    playSfx('click');
                    onSelectPsychologyStyle(opt.id);
                  }}
                  className={`w-full px-3.5 py-2.5 rounded-2xl border text-left flex items-center justify-between gap-3 transition cursor-pointer ${
                    active
                      ? 'bg-[#5B4BE7] border-[#5B4BE7] text-white shadow-[0_8px_18px_rgba(91,75,231,0.22)]'
                      : 'bg-[#F8F7FE] dark:bg-[#191C34] border-[#E8E5F8] dark:border-[#2B2F52] text-[#1A1B2E] dark:text-[#F4F5FF] hover:border-[#5B4BE7]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-[12.5px] font-extrabold leading-tight">
                      {opt.title}
                    </div>
                    <div
                      className={`text-[11px] font-medium mt-0.5 leading-snug ${
                        active ? 'text-white/85' : 'text-[#646683] dark:text-[#9CA0C4]'
                      }`}
                    >
                      {opt.subtitle}
                    </div>
                  </div>
                  <span
                    className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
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

        {/* Live Charlie Strategy Card — shows the concrete rule Charlie will enforce */}
        <div
          data-testid="charlie-psychology-synthesis"
          className="rounded-2xl bg-[#FFF9E8] dark:bg-[#241E12] border border-[#F3DC9B] dark:border-[#5C481E] px-3.5 py-2.5 flex items-start gap-2.5"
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
        </div>

        {/* Heaviest Load Picker (1-2 picks) */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs font-extrabold text-[#52546E] dark:text-[#A4A8C7] px-0.5">
            <span>3. What pulls your attention most right now?</span>
            <span className="tabular-nums text-[#5B4BE7] dark:text-[#FBC94A]">
              {selectedLoads.length}/{MAX_HEAVY_LOAD_PICKS}
            </span>
          </div>

          <div
            role="group"
            aria-label="What pulls your attention most right now"
            className="grid grid-cols-2 gap-1.5"
          >
            {HEAVIEST_LOAD_OPTIONS.map((option) => {
              const active = selectedLoads.includes(option.id);
              return (
                <motion.button
                  key={option.id}
                  type="button"
                  aria-pressed={active}
                  whileTap={{ scale: 0.97 }}
                  transition={SPRING_SNAPPY}
                  onClick={() => onToggleLoad(option.id)}
                  data-testid={`onboarding-load-${option.id}`}
                  className={`min-h-[42px] px-3 py-1.5 rounded-xl border text-left flex items-center justify-between gap-2 transition cursor-pointer ${
                    active
                      ? 'bg-[#ECE9FF] dark:bg-[#2B2660] border-[#5B4BE7] text-[#3B2BC4] dark:text-white'
                      : 'bg-[#FAF9FE] dark:bg-[#171A31] border-[#E8E5F8] dark:border-[#2B2F52] text-[#1A1B2E] dark:text-[#F4F5FF] hover:border-[#5B4BE7]'
                  }`}
                >
                  <span className="text-[11.5px] font-extrabold leading-snug">
                    {option.label}
                  </span>
                  <span
                    className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 transition ${
                      active
                        ? 'bg-[#5B4BE7] text-white'
                        : 'bg-[#ECEAFE] dark:bg-[#272B4E] text-[#4332C8] dark:text-[#B5ACFF]'
                    }`}
                  >
                    {active ? (
                      <Check className="w-2.5 h-2.5" strokeWidth={3} />
                    ) : (
                      <Plus className="w-2.5 h-2.5" />
                    )}
                  </span>
                </motion.button>
              );
            })}
          </div>
        </div>

        {/* Optional personal note to Charlie Blue */}
        <div className="space-y-1 pb-1">
          <label
            htmlFor="onboarding-custom-mind-note"
            className="block text-[11px] font-bold text-[#646683] dark:text-[#9CA0C4] px-0.5"
          >
            Anything else Charlie should protect? (optional)
          </label>
          <input
            id="onboarding-custom-mind-note"
            data-testid="onboarding-custom-mind-note"
            type="text"
            value={customMindNote}
            onChange={(e) => onChangeCustomMindNote(e.target.value.slice(0, 120))}
            placeholder="e.g. Keep mornings quiet, I dip in energy around 3 PM..."
            className="w-full min-h-[38px] rounded-xl bg-[#F8F7FE] dark:bg-[#191C34] border border-[#E4E0F7] dark:border-[#2E3258] focus:border-[#5B4BE7] px-3.5 text-xs font-semibold text-[#1A1B2E] dark:text-white placeholder:text-[#8E90AA] outline-none transition"
          />
        </div>
      </div>

      {/* Pinned Bottom CTA */}
      <div className="shrink-0 pt-2.5 pb-[max(1.5rem,env(safe-area-inset-bottom))] lg:pb-0">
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
