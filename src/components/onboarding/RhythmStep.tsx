import React from 'react';
import { motion } from 'motion/react';
import { ArrowRight, ChevronDown, ChevronUp, Clock, Moon, Sun, Sunrise } from 'lucide-react';
import {
  ENERGY_RHYTHM_OPTIONS,
  type EnergyRhythmId,
} from '../../domain/onboardingSteps';
import type { OnboardingDraft } from '../../domain/types';
import { formatMinutesTo12h, formatMinutesToHHMM, parseHHMMToMinutes } from '../../domain/blueprint';
import { EASE_PREMIUM, SPRING_SNAPPY, triggerHaptic } from '../../lib/microInteractions';
import { playSfx } from '../../lib/appSfx';

interface RhythmStepProps {
  draft: OnboardingDraft;
  activeEnergyId: EnergyRhythmId | null;
  showCustomTimes: boolean;
  setShowCustomTimes: React.Dispatch<React.SetStateAction<boolean>>;
  customTimesRef: React.RefObject<HTMLDivElement | null>;
  applyWakeSleepUpdate: (
    wakeMinutes: number,
    sleepMinutes: number,
    peakFocus?: OnboardingDraft['peakFocus']
  ) => void;
  onContinue: () => void;
  guideHeader: React.ReactNode;
}

const EnergyIcon: React.FC<{ id: EnergyRhythmId }> = ({ id }) => {
  if (id === 'morning') return <Sunrise className="w-4 h-4" />;
  if (id === 'daytime') return <Sun className="w-4 h-4" />;
  return <Moon className="w-4 h-4" />;
};

/**
 * Onboarding Step 3: Wake & wind-down rhythm preset selector with progressive
 * disclosure for exact wake/sleep time customization.
 */
export const RhythmStep: React.FC<RhythmStepProps> = ({
  draft,
  activeEnergyId,
  showCustomTimes,
  setShowCustomTimes,
  customTimesRef,
  applyWakeSleepUpdate,
  onContinue,
  guideHeader,
}) => {
  return (
    <motion.section
      key="step-rhythm"
      data-testid="onboarding-step-rhythm"
      initial={{ opacity: 0, x: 18 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -18 }}
      transition={{ duration: 0.2, ease: EASE_PREMIUM }}
      className="flex-1 min-h-0 flex flex-col"
    >
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain py-2 flex flex-col">
        <div className="lg:my-auto flex flex-col gap-3.5 py-1">
          {guideHeader}

          {/* Just 3 Crystal-Clear Choices */}
          <div
            role="radiogroup"
            aria-label="When are you most active"
            className="space-y-2.5"
          >
            {ENERGY_RHYTHM_OPTIONS.map((opt) => {
              const active = activeEnergyId === opt.id;
              return (
                <motion.button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  whileTap={{ scale: 0.98 }}
                  transition={SPRING_SNAPPY}
                  data-testid={`onboarding-rhythm-${opt.id}`}
                  onClick={() => {
                    triggerHaptic('select');
                    playSfx('click');
                    applyWakeSleepUpdate(opt.wakeMinutes, opt.sleepMinutes, opt.peakFocus);
                  }}
                  className={`w-full min-h-[68px] px-4 py-3.5 rounded-2xl border text-left flex items-center justify-between gap-3 transition cursor-pointer ${
                    active
                      ? 'bg-[#5B4BE7] border-[#5B4BE7] text-white shadow-[0_10px_22px_rgba(91,75,231,0.22)]'
                      : 'bg-[#F8F7FE] dark:bg-[#191C34] border-[#E8E5F8] dark:border-[#2B2F52] text-[#1A1B2E] dark:text-[#F4F5FF] hover:border-[#5B4BE7]'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                        active
                          ? 'bg-white/20 text-white'
                          : 'bg-[#ECEAFE] dark:bg-[#25294C] text-[#4332C8] dark:text-[#B5ACFF]'
                      }`}
                    >
                      <EnergyIcon id={opt.id} />
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-extrabold leading-tight">
                        {opt.label}
                      </div>
                      <div
                        className={`text-xs font-medium mt-0.5 ${
                          active ? 'text-white/85' : 'text-[#646683] dark:text-[#9CA0C4]'
                        }`}
                      >
                        {opt.description}
                      </div>
                    </div>
                  </div>

                  <span
                    className={`text-[11px] font-extrabold tabular-nums shrink-0 ${
                      active ? 'text-[#FFE484]' : 'text-[#5B4BE7] dark:text-[#B5ACFF]'
                    }`}
                  >
                    {opt.windowLabel}
                  </span>
                </motion.button>
              );
            })}
          </div>

          {/* Progressive Disclosure: Optional Exact Wake & Wind Down Adjustment */}
          <div className="space-y-2.5 pb-2">
            <button
              type="button"
              aria-expanded={showCustomTimes}
              onClick={() => {
                triggerHaptic('tap');
                playSfx('click');
                setShowCustomTimes((v) => !v);
              }}
              data-testid="onboarding-toggle-custom-times"
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#F4F2FF] dark:bg-[#191C34] border border-[#E4E0F7] dark:border-[#2E3258] hover:border-[#5B4BE7] flex items-center justify-between gap-2 text-xs font-extrabold text-[#4332C8] dark:text-[#C4BCFF] transition cursor-pointer"
            >
              <span className="inline-flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 shrink-0" />
                <span>Customize exact wake &amp; sleep times</span>
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#646683] dark:text-[#9CA0C4] shrink-0">
                <span className="tabular-nums">
                  {formatMinutesTo12h(draft.wakeMinutes)} – {formatMinutesTo12h(draft.sleepMinutes)}
                </span>
                {showCustomTimes ? (
                  <ChevronUp className="w-4 h-4 text-[#5B4BE7] dark:text-[#B5ACFF]" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-[#5B4BE7] dark:text-[#B5ACFF]" />
                )}
              </span>
            </button>

            {showCustomTimes && (
              <div
                ref={customTimesRef}
                data-testid="onboarding-custom-times-panel"
                className="grid grid-cols-2 gap-2.5 p-3 rounded-2xl bg-[#F8F7FE] dark:bg-[#171A31] border border-[#E6E2F8] dark:border-[#2B2F52]"
              >
                <div>
                  <label
                    htmlFor="onb-wake"
                    className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#9E5B08] dark:text-[#F6C85F] mb-1"
                  >
                    <Sunrise className="w-3.5 h-3.5" />
                    <span>Wake Up</span>
                  </label>
                  <input
                    id="onb-wake"
                    data-testid="onboarding-wake-input"
                    type="time"
                    value={formatMinutesToHHMM(draft.wakeMinutes)}
                    onChange={(e) => {
                      if (!e.target.value) return;
                      applyWakeSleepUpdate(
                        parseHHMMToMinutes(e.target.value),
                        draft.sleepMinutes
                      );
                    }}
                    className="w-full min-h-[42px] rounded-xl bg-[#F8F7FE] dark:bg-[#191C34] border border-[#E6E2F8] dark:border-[#2E3258] px-3 text-sm font-extrabold tabular-nums outline-none focus:border-[#5B4BE7]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="onb-sleep"
                    className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#4332C8] dark:text-[#B5ACFF] mb-1"
                  >
                    <Moon className="w-3.5 h-3.5" />
                    <span>Wind Down</span>
                  </label>
                  <input
                    id="onb-sleep"
                    data-testid="onboarding-sleep-input"
                    type="time"
                    value={formatMinutesToHHMM(draft.sleepMinutes)}
                    onChange={(e) => {
                      if (!e.target.value) return;
                      applyWakeSleepUpdate(
                        draft.wakeMinutes,
                        parseHHMMToMinutes(e.target.value)
                      );
                    }}
                    className="w-full min-h-[42px] rounded-xl bg-[#F8F7FE] dark:bg-[#191C34] border border-[#E6E2F8] dark:border-[#2E3258] px-3 text-sm font-extrabold tabular-nums outline-none focus:border-[#5B4BE7]"
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Pinned Bottom Thumb-Zone CTA */}
      <div className="shrink-0 pt-3 pb-[max(1.75rem,env(safe-area-inset-bottom))] lg:pb-0">
        <motion.button
          type="button"
          whileTap={{ scale: 0.98 }}
          onClick={onContinue}
          data-testid="onboarding-continue-btn"
          className="w-full min-h-[52px] px-6 rounded-2xl bg-[#5B4BE7] hover:bg-[#4938D6] text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-[0_10px_24px_rgba(91,75,231,0.24)] transition cursor-pointer"
        >
          <span>Continue</span>
          <ArrowRight className="w-4 h-4" />
        </motion.button>
      </div>
    </motion.section>
  );
};
