import React from 'react';
import { motion } from 'motion/react';
import { ArrowRight, Check, Plus, Sparkles } from 'lucide-react';
import {
  LIFE_FIELD_OPTIONS,
  buildCharlieIdentityReply,
  type LifeFieldId,
} from '../../domain/onboardingPersona';
import { EASE_PREMIUM, SPRING_SNAPPY, triggerHaptic } from '../../lib/microInteractions';
import { playSfx } from '../../lib/appSfx';
import { CharlieTypingBubble } from './CharlieTypingBubble';

interface ConversationalIdentityStepProps {
  displayName: string;
  firstName: string;
  lifeField: LifeFieldId | null;
  customLifeField: string;
  onChangeName: (name: string) => void;
  onSelectLifeField: (field: LifeFieldId) => void;
  onChangeCustomLifeField: (value: string) => void;
  onContinue: () => void;
}

/**
 * Step 1: Conversational Introduction with Charlie Blue.
 * Replaces generic form toggles with an interactive AI dialogue:
 * name introduction + diversified real-life field picker (with custom write-in).
 */
export const ConversationalIdentityStep: React.FC<ConversationalIdentityStepProps> = ({
  displayName,
  firstName,
  lifeField,
  customLifeField,
  onChangeName,
  onSelectLifeField,
  onChangeCustomLifeField,
  onContinue,
}) => {
  const charlieMessage = buildCharlieIdentityReply(firstName, lifeField, customLifeField);

  return (
    <motion.section
      key="step-identity"
      data-testid="onboarding-step-identity"
      initial={{ opacity: 0, x: 18 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -18 }}
      transition={{ duration: 0.2, ease: EASE_PREMIUM }}
      className="flex-1 min-h-0 flex flex-col"
    >
      <div className="flex-1 min-h-0 overflow-y-auto py-2 flex flex-col gap-4">
        {/* Founding Cohort Note */}
        <div
          data-testid="onboarding-founding-banner"
          className="rounded-2xl bg-[#FFF6DA] dark:bg-[#2A2312] border border-[#F3D88B] dark:border-[#5C4716] px-3.5 py-2 flex items-center justify-between gap-2.5"
        >
          <div className="min-w-0">
            <div className="text-[11px] font-extrabold text-[#7A4A0B] dark:text-[#FBC94A]">
              Founding Cohort · First 50 Testers
            </div>
            <p className="text-[11.5px] font-semibold text-[#5C3A08] dark:text-[#F5DFA0] leading-snug">
              Free lifetime Pro unlocked while we shape Prioritize together.
            </p>
          </div>
          <Sparkles className="w-4 h-4 text-[#B86E14] dark:text-[#FBC94A] shrink-0" aria-hidden="true" />
        </div>

        {/* Conversational Charlie Blue Prompt with Typing Dots */}
        <CharlieTypingBubble
          mood={lifeField ? 'excited' : 'greeting'}
          message={charlieMessage}
          testId="onboarding-charlie-bubble"
        />

        {/* Name Reply Input */}
        <div className="space-y-1.5">
          <label
            htmlFor="onboarding-name-input"
            className="block text-xs font-extrabold text-[#52546E] dark:text-[#A4A8C7] px-0.5"
          >
            Your first name
          </label>
          <input
            id="onboarding-name-input"
            data-testid="onboarding-name-input"
            type="text"
            autoComplete="given-name"
            value={displayName}
            onChange={(e) => onChangeName(e.target.value.slice(0, 60))}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                onContinue();
              }
            }}
            placeholder="Type your name..."
            className="w-full min-h-[46px] rounded-2xl bg-[#F8F7FE] dark:bg-[#191C34] border border-[#E4E0F7] dark:border-[#2E3258] focus:border-[#5B4BE7] px-4 text-sm font-extrabold text-[#1A1B2E] dark:text-white placeholder:text-[#8E90AA] outline-none transition"
          />
        </div>

        {/* Diversified Life Field Picker */}
        <div className="space-y-2">
          <div className="flex items-center justify-between px-0.5">
            <span className="text-xs font-extrabold text-[#52546E] dark:text-[#A4A8C7]">
              What fills most of your days?
            </span>
            <span className="text-[11px] font-bold text-[#5B4BE7] dark:text-[#B5ACFF]">
              Tailors Charlie Blue
            </span>
          </div>

          <div
            role="radiogroup"
            aria-label="What fills most of your days"
            className="grid grid-cols-2 gap-2"
          >
            {LIFE_FIELD_OPTIONS.map((field) => {
              const active = lifeField === field.id;
              return (
                <motion.button
                  key={field.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  whileTap={{ scale: 0.98 }}
                  transition={SPRING_SNAPPY}
                  data-testid={`onboarding-field-${field.id}`}
                  onClick={() => {
                    triggerHaptic('select');
                    playSfx('click');
                    onSelectLifeField(field.id);
                  }}
                  className={`px-2.5 py-2 rounded-xl border text-left flex items-start justify-between gap-2 transition cursor-pointer ${
                    active
                      ? 'bg-[#5B4BE7] border-[#5B4BE7] text-white shadow-[0_8px_18px_rgba(91,75,231,0.22)]'
                      : 'bg-[#F8F7FE] dark:bg-[#191C34] border-[#E8E5F8] dark:border-[#2B2F52] text-[#1A1B2E] dark:text-[#F4F5FF] hover:border-[#5B4BE7]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-[12px] font-extrabold leading-tight">
                      {field.label}
                    </div>
                    <div
                      className={`text-[10px] font-medium mt-0.5 leading-snug ${
                        active ? 'text-white/85' : 'text-[#646683] dark:text-[#9CA0C4]'
                      }`}
                    >
                      {field.shortHint}
                    </div>
                  </div>
                  <span
                    className={`w-4 h-4 mt-0.5 rounded-full flex items-center justify-center shrink-0 ${
                      active
                        ? 'bg-white/24 text-white'
                        : 'bg-[#ECEAFE] dark:bg-[#272B4E] text-transparent'
                    }`}
                  >
                    <Check className="w-2.5 h-2.5" strokeWidth={3} />
                  </span>
                </motion.button>
              );
            })}
          </div>

          {/* Custom "Something else" option */}
          <button
            type="button"
            data-testid="onboarding-field-custom"
            aria-pressed={lifeField === 'custom'}
            onClick={() => {
              triggerHaptic('select');
              playSfx('click');
              onSelectLifeField('custom');
            }}
            className={`w-full min-h-[40px] px-3.5 py-2 rounded-xl border text-xs font-extrabold flex items-center justify-between gap-2 transition cursor-pointer ${
              lifeField === 'custom'
                ? 'bg-[#ECE9FF] dark:bg-[#262254] border-[#5B4BE7] text-[#4332C8] dark:text-white'
                : 'bg-[#FAF9FE] dark:bg-[#15182E] border-dashed border-[#D6D0F5] dark:border-[#343866] text-[#52546E] dark:text-[#A4A8C7] hover:border-[#5B4BE7]'
            }`}
          >
            <span className="inline-flex items-center gap-1.5">
              <Plus className="w-3.5 h-3.5" />
              <span>Something else — tell Charlie in your own words</span>
            </span>
          </button>

          {lifeField === 'custom' && (
            <input
              type="text"
              autoFocus
              data-testid="onboarding-field-custom-input"
              aria-label="Describe what you do"
              value={customLifeField}
              onChange={(e) => onChangeCustomLifeField(e.target.value.slice(0, 80))}
              placeholder="e.g. Med student + part-time coach, Filmmaker, Trader..."
              className="w-full min-h-[42px] rounded-xl bg-white dark:bg-[#14172E] border border-[#5B4BE7] px-3.5 text-xs font-bold text-[#1A1B2E] dark:text-white placeholder:text-[#8E90AA] outline-none"
            />
          )}
        </div>
      </div>

      {/* Pinned Bottom CTA */}
      <div className="shrink-0 pt-3 pb-[max(1.75rem,env(safe-area-inset-bottom))] lg:pb-0">
        <motion.button
          type="button"
          whileTap={{ scale: 0.98 }}
          onClick={onContinue}
          data-testid="onboarding-continue-btn"
          className="w-full min-h-[52px] px-6 rounded-2xl bg-[#5B4BE7] hover:bg-[#4938D6] text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-[0_10px_24px_rgba(91,75,231,0.24)] transition cursor-pointer"
        >
          <span>{firstName ? `Continue as ${firstName}` : 'Continue'}</span>
          <ArrowRight className="w-4 h-4" />
        </motion.button>
      </div>
    </motion.section>
  );
};
