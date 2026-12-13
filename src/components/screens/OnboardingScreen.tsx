import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Coffee,
  Dumbbell,
  Footprints,
  Moon,
  Pencil,
  Plus,
  Sparkles,
  Sun,
  Sunrise,
  Trash2,
  Utensils,
  X,
} from 'lucide-react';
import { BrandMark } from '../BrandMark';
import { CharlieBlue, type CharlieMood } from '../CharlieBlue';
import { OnboardingDesktopPreview } from './OnboardingDesktopPreview';
import {
  OnboardingConfettiBurst,
  OnboardingSaveProgressModal,
} from './OnboardingCelebrationParts';
import {
  buildHumanBoundaryAnchors,
  computeOnboardingPreviewTimeline,
  computeSleepAndWakeMetrics,
  createInitialOnboardingDraft,
  deriveWorkWindowForWakeSleep,
  formatMinutesTo12h,
  formatMinutesToHHMM,
  parseHHMMToMinutes,
  rebalanceHumanBoundaryAnchorsForWakeSleep,
  updateAnchorStartTime,
} from '../../domain/blueprint';
import {
  HEAVIEST_LOAD_OPTIONS,
  MAX_HEAVY_LOAD_PICKS,
  deriveOnboardingProfileFromLoads,
  formatMirrorEchoLine,
  getTailoredStarterOptions,
  toggleHeavyLoadSelection,
  type HeavyLoadId,
  type TailoredStarterOption,
} from '../../domain/onboardingPersonalization';
import {
  ENERGY_RHYTHM_OPTIONS,
  ONBOARDING_STEPS,
  POPULAR_RECHARGE_PRESETS,
  PSYCHOLOGY_STYLE_OPTIONS,
  RECHARGE_DURATION_OPTIONS,
  TASK_DURATION_OPTIONS,
  addOnboardingAnchor,
  addOnboardingTask,
  applyPsychologyStyleToDraft,
  computeDurationFromTimeRange,
  computeEndHHMMFromStartAndDuration,
  computePresetRechargeStartHHMM,
  detectMatchingEnergyRhythm,
  extractFirstName,
  getAnchorDurationMinutes,
  getOnboardingProgressPercent,
  getOnboardingStepIndex,
  removeOnboardingAnchor,
  removeOnboardingTask,
  updateOnboardingAnchor,
  updateOnboardingTask,
  type OnboardingStepId,
  type PsychologyStyleId,
  type RechargePresetOption,
  type TaskTimingMode,
} from '../../domain/onboardingSteps';
import { formatDurationHuman } from '../../domain/scheduler';
import { EASE_PREMIUM, SPRING_SNAPPY, triggerHaptic } from '../../lib/microInteractions';
import { playSfx } from '../../lib/appSfx';
import type { OnboardingAnchorDraft, OnboardingDraft } from '../../domain/types';

interface OnboardingScreenProps {
  initialTimezone: string;
  initialDisplayName?: string;
  isSignedIn: boolean;
  signingIn?: boolean;
  authError?: string | null;
  onSaveWithGoogle: (draft: OnboardingDraft) => Promise<boolean>;
  onSaveWithFacebook?: (draft: OnboardingDraft) => Promise<boolean>;
  onSaveWithEmailPassword?: (
    draft: OnboardingDraft,
    credentials: { displayName?: string; email: string; password: string; mode: 'signup' | 'signin' }
  ) => Promise<boolean>;
  onForgotPassword?: (email: string) => Promise<void>;
  onStartLocally: (draft: OnboardingDraft, options?: { forceLocal?: boolean }) => void;
  onSignInExisting: () => Promise<void>;
  onOpenExistingSignIn?: () => void;
  onLoadSampleDay: () => Promise<void>;
  onCancelReplay?: () => void;
  resolvedTheme?: 'light' | 'dark';
  onToggleTheme?: () => void;
}

function BoundaryIcon({ anchor }: { anchor: OnboardingAnchorDraft }) {
  const lower = anchor.title.toLowerCase();
  if (lower.includes('tea') || lower.includes('coffee')) {
    return <Coffee className="w-3.5 h-3.5 shrink-0" />;
  }
  if (lower.includes('gym') || lower.includes('workout') || lower.includes('swim') || lower.includes('run')) {
    return <Dumbbell className="w-3.5 h-3.5 shrink-0" />;
  }
  if (lower.includes('walk') || lower.includes('park')) {
    return <Footprints className="w-3.5 h-3.5 shrink-0" />;
  }
  return <Utensils className="w-3.5 h-3.5 shrink-0" />;
}

function EnergyIcon({ id }: { id: 'morning' | 'daytime' | 'night' }) {
  if (id === 'morning') return <Sunrise className="w-4 h-4 shrink-0" />;
  if (id === 'night') return <Moon className="w-4 h-4 shrink-0" />;
  return <Sun className="w-4 h-4 shrink-0" />;
}

/**
 * Duolingo-style Charlie Blue guide header:
 * Charlie sits gently beside a single crisp speech bubble on every step.
 */
const CharlieGuideHeader: React.FC<{
  mood: CharlieMood;
  message: string;
  testId?: string;
}> = ({ mood, message, testId }) => (
  <div className="flex items-center gap-3.5">
    <div className="shrink-0">
      <CharlieBlue
        size={56}
        mood={mood}
        ariaLabel="Charlie Blue onboarding guide"
      />
    </div>
    <div
      data-testid={testId}
      className="relative flex-1 rounded-2xl rounded-tl-md bg-[#F5F3FF] dark:bg-[#1B1E3B] border border-[#E4DFFA] dark:border-[#2F3462] px-4 py-3 text-[13.5px] sm:text-[14.5px] font-bold text-[#1F1E3A] dark:text-[#EEF0FF] leading-snug"
    >
      {message}
    </div>
  </div>
);

export const OnboardingScreen: React.FC<OnboardingScreenProps> = ({
  initialTimezone,
  initialDisplayName = '',
  isSignedIn,
  signingIn = false,
  authError = null,
  onSaveWithGoogle,
  onSaveWithFacebook,
  onSaveWithEmailPassword,
  onForgotPassword,
  onStartLocally,
  onSignInExisting,
  onOpenExistingSignIn,
  onCancelReplay,
  resolvedTheme = 'light',
  onToggleTheme,
}) => {
  const [step, setStep] = useState<OnboardingStepId>('welcome');
  const [selectedLoads, setSelectedLoads] = useState<HeavyLoadId[]>([]);
  const [psychologyStyle, setPsychologyStyle] = useState<PsychologyStyleId>('gentle_pace');
  const [editedAnchorIds, setEditedAnchorIds] = useState<Set<string>>(() => new Set());
  const [showCustomTimes, setShowCustomTimes] = useState(false);
  const [showSaveModal, setShowSaveModal] = useState(false);

  const [draft, setDraft] = useState<OnboardingDraft>(() => {
    const base = createInitialOnboardingDraft(initialTimezone);
    const defaultRhythm = ENERGY_RHYTHM_OPTIONS[1]; // Regular daytime: 7:30 AM – 10:30 PM
    const workWindow = deriveWorkWindowForWakeSleep(
      defaultRhythm.wakeMinutes,
      defaultRhythm.sleepMinutes
    );
    const initialCleanName = extractFirstName(initialDisplayName);
    return applyPsychologyStyleToDraft(
      {
        ...base,
        displayName: initialCleanName,
        wakeMinutes: defaultRhythm.wakeMinutes,
        sleepMinutes: defaultRhythm.sleepMinutes,
        workStartMinutes: workWindow.workStartMinutes,
        workEndMinutes: workWindow.workEndMinutes,
        peakFocus: defaultRhythm.peakFocus,
        anchors: buildHumanBoundaryAnchors(defaultRhythm.wakeMinutes, defaultRhythm.sleepMinutes),
        tasks: [], // Always start genuinely empty — never inject ghost tasks!
      },
      'gentle_pace'
    );
  });

  // Step 3 custom recharge composer state
  const [showCustomRechargeForm, setShowCustomRechargeForm] = useState(false);
  const [customRechargeTitle, setCustomRechargeTitle] = useState('');
  const [customRechargeStart, setCustomRechargeStart] = useState('17:30');
  const [customRechargeDuration, setCustomRechargeDuration] = useState<number>(45);

  // Step 4 & 5 user-owned task add / edit state with full timing control
  const [customTitle, setCustomTitle] = useState('');
  const [customDuration, setCustomDuration] = useState<number>(60);
  const [customTimingMode, setCustomTimingMode] = useState<TaskTimingMode>('smart');
  const [customStartTime, setCustomStartTime] = useState('14:00');
  const [customEndTime, setCustomEndTime] = useState('15:00');
  const [customDueByTime, setCustomDueByTime] = useState('18:00');

  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [editTitleValue, setEditTitleValue] = useState('');
  const [editDurationValue, setEditDurationValue] = useState<number>(60);
  const [editTimingMode, setEditTimingMode] = useState<TaskTimingMode>('smart');
  const [editStartTime, setEditStartTime] = useState('14:00');
  const [editDueByTime, setEditDueByTime] = useState('18:00');

  // Trigger celebratory feedback once when entering the final step
  useEffect(() => {
    if (step === 'celebrate') {
      triggerHaptic('success');
      playSfx('complete');
    }
  }, [step]);

  // Wire Escape key cleanly (close save modal -> cancel inline edit -> step back)
  // and Enter key on the purple cover splash to start onboarding immediately.
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter' && step === 'welcome' && !showSaveModal) {
        const activeTag = document.activeElement?.tagName.toLowerCase();
        if (activeTag !== 'button' && activeTag !== 'a' && activeTag !== 'input') {
          e.preventDefault();
          triggerHaptic('tap');
          playSfx('click');
          setStep('identity');
        }
        return;
      }
      if (e.key !== 'Escape') return;
      if (showSaveModal) {
        setShowSaveModal(false);
        return;
      }
      if (editingTaskId) {
        setEditingTaskId(null);
        return;
      }
      const idx = getOnboardingStepIndex(step);
      if (idx > 0) {
        triggerHaptic('tap');
        setStep(ONBOARDING_STEPS[idx - 1]);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showSaveModal, editingTaskId, step]);

  const activeStepIdx = getOnboardingStepIndex(step);
  const progressPercent = getOnboardingProgressPercent(step);
  const firstName = useMemo(() => extractFirstName(draft.displayName), [draft.displayName]);

  const mirrorEchoLine = useMemo(
    () => formatMirrorEchoLine(selectedLoads, firstName),
    [selectedLoads, firstName]
  );

  const tailoredStarters = useMemo(
    () => getTailoredStarterOptions(selectedLoads).slice(0, 3),
    [selectedLoads]
  );

  const rhythmMetrics = useMemo(
    () => computeSleepAndWakeMetrics(draft.wakeMinutes, draft.sleepMinutes),
    [draft.wakeMinutes, draft.sleepMinutes]
  );
  const activeEnergyId = useMemo(
    () => detectMatchingEnergyRhythm(draft.wakeMinutes, draft.sleepMinutes),
    [draft.wakeMinutes, draft.sleepMinutes]
  );
  const sleepsPastMidnight = draft.sleepMinutes <= draft.wakeMinutes;

  const fuelAnchors = useMemo(
    () => draft.anchors.filter((a) => a.category !== 'MEETING'),
    [draft.anchors]
  );
  const activeBoundaryCount = useMemo(
    () => fuelAnchors.filter((a) => a.enabled).length,
    [fuelAnchors]
  );

  // Chronological preview built STRICTLY from what the user actually selected, anchored to live clock NOW (never hardcoded 9:00 AM!)
  const previewTimelineItems = useMemo(
    () => computeOnboardingPreviewTimeline(draft, Date.now()),
    [draft]
  );

  const handleToggleLoad = (id: HeavyLoadId) => {
    triggerHaptic('select');
    playSfx('click');
    setSelectedLoads((prev) => {
      const next = toggleHeavyLoadSelection(prev, id, MAX_HEAVY_LOAD_PICKS);
      const derived = deriveOnboardingProfileFromLoads(next);
      setDraft((d) => ({
        ...d,
        persona: derived.persona,
      }));
      return next;
    });
  };

  const applyWakeSleepUpdate = (
    nextWake: number,
    nextSleep: number,
    nextPeak?: OnboardingDraft['peakFocus']
  ) => {
    const workWindow = deriveWorkWindowForWakeSleep(nextWake, nextSleep);
    setDraft((prev) => ({
      ...prev,
      wakeMinutes: nextWake,
      sleepMinutes: nextSleep,
      workStartMinutes: workWindow.workStartMinutes,
      workEndMinutes: workWindow.workEndMinutes,
      peakFocus: nextPeak ?? prev.peakFocus,
      anchors: rebalanceHumanBoundaryAnchorsForWakeSleep(
        prev.anchors,
        nextWake,
        nextSleep,
        editedAnchorIds
      ),
    }));
  };

  const toggleFuelAnchor = (anchorId: string) => {
    triggerHaptic('select');
    playSfx('click');
    setDraft((prev) => ({
      ...prev,
      anchors: prev.anchors.map((a) =>
        a.id === anchorId ? { ...a, enabled: !a.enabled } : a
      ),
    }));
  };

  const handleBoundaryTimeChange = (anchorId: string, nextStartHHMM: string) => {
    if (!nextStartHHMM) return;
    setEditedAnchorIds((prev) => {
      const next = new Set(prev);
      next.add(anchorId);
      return next;
    });
    setDraft((prev) => ({
      ...prev,
      anchors: prev.anchors.map((a) =>
        a.id === anchorId ? updateAnchorStartTime(a, nextStartHHMM) : a
      ),
    }));
  };

  const handleBoundaryDurationChange = (anchorId: string, nextDuration: number) => {
    setEditedAnchorIds((prev) => {
      const next = new Set(prev);
      next.add(anchorId);
      return next;
    });
    setDraft((prev) => ({
      ...prev,
      anchors: updateOnboardingAnchor(prev.anchors, anchorId, { durationMinutes: nextDuration }),
    }));
  };

  const handleAddPopularRecharge = (preset: RechargePresetOption) => {
    triggerHaptic('select');
    playSfx('click');
    const id = `custom-recharge-${preset.id}-${Date.now()}`;
    const startTime = computePresetRechargeStartHHMM(preset, draft.wakeMinutes, draft.sleepMinutes);
    setEditedAnchorIds((prev) => new Set(prev).add(id));
    setDraft((prev) => ({
      ...prev,
      anchors: addOnboardingAnchor(prev.anchors, {
        id,
        title: preset.title,
        startTime,
        durationMinutes: preset.durationMinutes,
        category: preset.category,
      }),
    }));
  };

  const handleAddCustomRecharge = (e?: React.FormEvent) => {
    e?.preventDefault();
    const cleaned = customRechargeTitle.trim();
    if (!cleaned) return;
    triggerHaptic('select');
    playSfx('click');
    const id = `custom-recharge-${Date.now()}`;
    setEditedAnchorIds((prev) => new Set(prev).add(id));
    setDraft((prev) => ({
      ...prev,
      anchors: addOnboardingAnchor(prev.anchors, {
        id,
        title: cleaned,
        startTime: customRechargeStart,
        durationMinutes: customRechargeDuration,
        category: 'BREAK',
      }),
    }));
    setCustomRechargeTitle('');
    setShowCustomRechargeForm(false);
  };

  const handleRemoveCustomAnchor = (anchorId: string) => {
    triggerHaptic('tap');
    playSfx('click');
    setDraft((prev) => ({
      ...prev,
      anchors: removeOnboardingAnchor(prev.anchors, anchorId),
    }));
  };

  const toggleStarterIdea = (starter: TailoredStarterOption) => {
    triggerHaptic('select');
    playSfx('click');
    setDraft((prev) => {
      const existing = prev.tasks.find(
        (t) => t.title.toLowerCase() === starter.title.toLowerCase()
      );
      if (existing) {
        return {
          ...prev,
          tasks: removeOnboardingTask(prev.tasks, existing.id),
        };
      }
      return {
        ...prev,
        tasks: addOnboardingTask(
          prev.tasks,
          starter.title,
          starter.durationMinutes,
          `onb-${starter.id}-${Date.now()}`
        ),
      };
    });
  };

  const handleAddCustomTask = (e?: React.FormEvent) => {
    e?.preventDefault();
    const cleaned = customTitle.trim();
    if (!cleaned) return;
    triggerHaptic('tap');
    playSfx('click');
    const effectiveDuration =
      customTimingMode === 'exact'
        ? computeDurationFromTimeRange(customStartTime, customEndTime)
        : customDuration;
    const timing =
      customTimingMode === 'exact'
        ? { preferredStartTime: customStartTime }
        : customTimingMode === 'deadline'
          ? { dueByTime: customDueByTime }
          : undefined;

    setDraft((prev) => ({
      ...prev,
      tasks: addOnboardingTask(
        prev.tasks,
        cleaned,
        effectiveDuration,
        `onb-custom-${Date.now()}`,
        timing
      ),
    }));
    setCustomTitle('');
    if (customTimingMode === 'exact') {
      setCustomDuration(45);
      setCustomEndTime(computeEndHHMMFromStartAndDuration(customStartTime, 45));
    }
  };

  const startEditingTask = (
    taskId: string,
    currentTitle: string,
    currentDuration: number,
    currentPreferredStart?: string,
    currentDueBy?: string
  ) => {
    triggerHaptic('tap');
    setEditingTaskId(taskId);
    setEditTitleValue(currentTitle);
    setEditDurationValue(currentDuration);
    if (currentPreferredStart) {
      setEditTimingMode('exact');
      setEditStartTime(currentPreferredStart);
    } else if (currentDueBy) {
      setEditTimingMode('deadline');
      setEditDueByTime(currentDueBy);
    } else {
      setEditTimingMode('smart');
      setEditStartTime('14:00');
      setEditDueByTime('18:00');
    }
  };

  const commitEditingTask = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!editingTaskId) return;
    triggerHaptic('select');
    playSfx('click');
    setDraft((prev) => ({
      ...prev,
      tasks: updateOnboardingTask(prev.tasks, editingTaskId, {
        title: editTitleValue,
        estimateMinutes: editDurationValue,
        preferredStartTime: editTimingMode === 'exact' ? editStartTime : null,
        dueByTime: editTimingMode === 'deadline' ? editDueByTime : null,
      }),
    }));
    setEditingTaskId(null);
  };

  const handleDeleteTask = (taskId: string) => {
    triggerHaptic('tap');
    playSfx('click');
    if (editingTaskId === taskId) setEditingTaskId(null);
    setDraft((prev) => ({
      ...prev,
      tasks: removeOnboardingTask(prev.tasks, taskId),
    }));
  };

  const buildFinalDraft = (): OnboardingDraft => ({
    ...draft,
    displayName: draft.displayName.trim() || 'Friend',
  });

  // Promise Land First: NEVER block entry with a forced login wall.
  // Signed-in users automatically persist to cloud; new users enter their live plan immediately
  // and see contextual sign-in prompts when saving, using Charlie Blue, or adding fixed events.
  const handleFinishAction = () => {
    if (signingIn) return;
    triggerHaptic('success');
    playSfx('complete');
    onStartLocally(buildFinalDraft());
  };

  const handleContinueLocally = () => {
    setShowSaveModal(false);
    triggerHaptic('success');
    onStartLocally(buildFinalDraft());
  };

  const handleGoogleSave = async () => {
    triggerHaptic('tap');
    const ok = await onSaveWithGoogle(buildFinalDraft());
    if (ok) setShowSaveModal(false);
  };

  const handleFacebookSave = async () => {
    if (!onSaveWithFacebook) return;
    triggerHaptic('tap');
    const ok = await onSaveWithFacebook(buildFinalDraft());
    if (ok) setShowSaveModal(false);
  };

  const handleEmailSave = async (credentials: {
    displayName?: string;
    email: string;
    password: string;
    mode: 'signup' | 'signin';
  }) => {
    if (!onSaveWithEmailPassword) return;
    const ok = await onSaveWithEmailPassword(buildFinalDraft(), credentials);
    if (ok) setShowSaveModal(false);
  };

  const handleStepBack = () => {
    triggerHaptic('tap');
    const idx = getOnboardingStepIndex(step);
    if (idx > 0) {
      setStep(ONBOARDING_STEPS[idx - 1]);
    }
  };

  const handleStepForward = () => {
    triggerHaptic('tap');
    playSfx('click');
    const idx = getOnboardingStepIndex(step);
    if (idx < ONBOARDING_STEPS.length - 1) {
      setStep(ONBOARDING_STEPS[idx + 1]);
    }
  };

  const stepGuideNote =
    step === 'welcome'
      ? "Hi, I'm Charlie Blue. Let's turn mental noise into one calm visual day."
      : step === 'identity'
        ? "Welcome to our Founding 50! I'm Charlie Blue — what's your name, and how does your mind flow best?"
        : step === 'mirror'
          ? firstName
            ? `Nice to meet you, ${firstName}! What's making your days feel heaviest right now?`
            : "Hey! I'm Charlie Blue. What's making your days feel heaviest right now?"
          : step === 'rhythm'
            ? `${mirrorEchoLine} When are you most active?`
            : step === 'boundaries'
              ? firstName
                ? `Before any work goes in, ${firstName}, let's protect your daily meals and recharge.`
                : "Before any work goes in, let's protect your daily meals and recharge."
              : step === 'focus'
                ? firstName
                  ? `Now, ${firstName} — what's 1 task you want to finish today?`
                  : "Now, what's 1 task you want to finish today?"
                : firstName
                  ? `You did it, ${firstName}! Your calm day is ready — built around how your mind works.`
                  : 'You did it! Your calm day is ready — built around your real life.';

  const stepMood: CharlieMood =
    step === 'welcome' || step === 'identity'
      ? 'greeting'
      : step === 'mirror'
        ? 'greeting'
        : step === 'rhythm'
          ? 'empathy'
          : step === 'boundaries'
            ? 'thinking'
            : step === 'focus'
              ? 'excited'
              : 'celebrating';

  if (step === 'welcome') {
    return (
      <div
        data-testid="onboarding-screen"
        className="relative h-[100dvh] w-full bg-[linear-gradient(155deg,#4837DC_0%,#5B4BE7_48%,#6F5BF5_100%)] text-white flex flex-col overflow-hidden selection:bg-white/20"
      >
        {/* Subtle Luminous Ambient Glow & Calm Orbital Arcs (Pure GPU-safe decorative backdrop) */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="absolute top-[22%] left-1/2 -translate-x-1/2 -translate-y-1/2 w-[540px] h-[540px] rounded-full bg-[radial-gradient(circle,rgba(255,255,255,0.2)_0%,rgba(251,201,74,0.12)_38%,transparent_72%)]" />
          <svg
            viewBox="0 0 800 800"
            fill="none"
            className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[780px] h-[780px] opacity-25"
          >
            <circle cx="400" cy="340" r="210" stroke="#FFFFFF" strokeWidth="1.2" strokeDasharray="4 8" />
            <circle cx="400" cy="340" r="300" stroke="#FBC94A" strokeWidth="1" strokeOpacity="0.55" />
          </svg>
        </div>

        {/* Minimal Safe-Area Top Controls (Only when theme toggle or replay close is available — zero progress bar) */}
        <header className="relative z-10 w-full max-w-2xl mx-auto px-5 sm:px-6 pt-[max(1.25rem,env(safe-area-inset-top))] pb-2 flex items-center justify-end gap-2 shrink-0 min-h-[56px]">
          {onToggleTheme && (
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={
                resolvedTheme === 'dark' ? 'Switch to light theme' : 'Switch to Obsidian dark theme'
              }
              className="w-11 h-11 sm:w-10 sm:h-10 rounded-xl bg-white/12 hover:bg-white/20 border border-white/20 text-white flex items-center justify-center transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FBC94A] focus-visible:ring-offset-2 focus-visible:ring-offset-[#5B4BE7]"
            >
              {resolvedTheme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          )}
          {onCancelReplay && (
            <button
              type="button"
              onClick={onCancelReplay}
              className="min-h-[44px] sm:min-h-[38px] px-3.5 rounded-xl bg-white/12 hover:bg-white/20 border border-white/20 text-xs font-bold text-white transition cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FBC94A] focus-visible:ring-offset-2 focus-visible:ring-offset-[#5B4BE7]"
            >
              Close
            </button>
          )}
        </header>

        {/* Centered Iconic Logo + Keywords + Bottom CTA */}
        <main className="relative z-10 flex-1 min-h-0 w-full max-w-md mx-auto px-6 flex flex-col justify-between">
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
            {/* Center Brand Focal Point */}
            <div className="flex-1 flex flex-col items-center justify-center text-center gap-6 py-4">
              <div className="w-24 h-24 sm:w-[104px] sm:h-[104px] rounded-[30px] bg-white/14 border border-white/25 shadow-[0_24px_56px_rgba(21,22,40,0.28)] flex items-center justify-center">
                <BrandMark size={64} animated />
              </div>

              <div className="space-y-3">
                <h1
                  id="onboarding-home-title"
                  data-testid="onboarding-home-title"
                  className="font-['Plus_Jakarta_Sans'] text-4xl sm:text-[46px] font-extrabold tracking-[-0.03em] text-white leading-none"
                >
                  Prioritize
                </h1>
                <p className="text-base sm:text-lg font-semibold text-white/95 max-w-[26ch] mx-auto leading-snug [text-wrap:balance]">
                  Turn overloaded days into calm action.
                </p>
                <p className="text-xs sm:text-[13px] font-semibold tracking-wide text-[#E5E1FF]">
                  Calm timeline · Protected meals · Charlie Blue
                </p>
              </div>
            </div>

            {/* Pinned Bottom Action Zone */}
            <div className="shrink-0 pt-3 pb-[max(2rem,env(safe-area-inset-bottom))] sm:pb-10 space-y-3">
              <motion.button
                type="button"
                whileTap={{ scale: 0.98 }}
                onClick={handleStepForward}
                data-testid="onboarding-get-started-btn"
                className="w-full min-h-[56px] px-6 rounded-2xl bg-[#FBC94A] hover:bg-[#F5BE32] text-[#151628] text-base font-extrabold inline-flex items-center justify-center gap-2 shadow-[0_14px_34px_rgba(21,22,40,0.24)] border-b-[3px] border-[#D9A31E] transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#5B4BE7]"
              >
                <span>Start Now</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </motion.button>

              {!isSignedIn && (
                <button
                  type="button"
                  data-testid="onboarding-existing-signin-btn"
                  onClick={() => {
                    if (onOpenExistingSignIn) {
                      onOpenExistingSignIn();
                    } else {
                      void onSignInExisting();
                    }
                  }}
                  className="w-full min-h-[44px] rounded-xl text-xs sm:text-[13px] font-bold text-white/95 hover:text-white hover:bg-white/12 transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FBC94A] focus-visible:ring-offset-2 focus-visible:ring-offset-[#5B4BE7]"
                >
                  Already have an account? Sign in
                </button>
              )}
            </div>
          </motion.section>
        </main>
      </div>
    );
  }

  return (
    <div
      data-testid="onboarding-screen"
      className="h-[100dvh] w-full bg-white lg:bg-[#F7F6FF] dark:bg-[#0D0E1B] text-[#1A1B2E] dark:text-[#F4F5FF] flex flex-col overflow-hidden"
    >
      {/* Celebration Confetti Burst on Final Step */}
      {step === 'celebrate' && <OnboardingConfettiBurst />}

      {/* Generous Top Safe-Area Header — Clears iPhone notch / Dynamic Island / status bar */}
      <header className="w-full max-w-[1160px] mx-auto px-5 sm:px-6 pt-[max(1.5rem,env(safe-area-inset-top))] pb-3 flex items-center gap-3 shrink-0">
        {activeStepIdx > 0 ? (
          <button
            type="button"
            onClick={handleStepBack}
            aria-label="Go back to previous step"
            data-testid="onboarding-back-btn"
            className="w-10 h-10 rounded-xl bg-[#F4F3FC] lg:bg-white dark:bg-[#191B33] border border-[#E6E2F8] dark:border-[#2C2F54] text-[#4332C8] dark:text-[#B5ACFF] flex items-center justify-center transition cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
        ) : (
          <div className="w-10 h-10 flex items-center justify-center shrink-0">
            <BrandMark size={28} />
          </div>
        )}

        {/* Thick Growing Purple Progress Bar — Pure momentum psychology, zero step numbers */}
        <div
          role="progressbar"
          aria-valuenow={progressPercent}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Onboarding progress"
          data-testid="onboarding-progress-bar"
          className="flex-1 h-3.5 rounded-full bg-[#ECEAF8] dark:bg-[#222645] overflow-hidden"
        >
          <motion.div
            initial={false}
            animate={{ width: `${progressPercent}%` }}
            transition={{ duration: 0.4, ease: EASE_PREMIUM }}
            className="h-full rounded-full bg-[#5B4BE7] dark:bg-[#6E5FFF] relative"
          >
            <span className="absolute inset-x-2.5 top-[3px] h-[3px] rounded-full bg-white/30" />
          </motion.div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {onToggleTheme && (
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={
                resolvedTheme === 'dark' ? 'Switch to light theme' : 'Switch to Obsidian dark theme'
              }
              className="w-10 h-10 rounded-xl bg-[#F4F3FC] lg:bg-white dark:bg-[#191B33] border border-[#E6E2F8] dark:border-[#2C2F54] text-[#4332C8] dark:text-[#FBC94A] flex items-center justify-center transition cursor-pointer"
            >
              {resolvedTheme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          )}
          {onCancelReplay && (
            <button
              type="button"
              onClick={onCancelReplay}
              className="min-h-[36px] px-2.5 rounded-xl text-xs font-bold text-[#6E708D] dark:text-[#9CA0C4] hover:text-[#1A1B2E] dark:hover:text-white transition cursor-pointer whitespace-nowrap"
            >
              Close
            </button>
          )}
        </div>
      </header>

      {/* Main Flex Stage — Centered One-Thing-At-A-Time Content + Pinned Bottom CTA */}
      <main className="flex-1 min-h-0 w-full max-w-[1160px] mx-auto px-5 sm:px-6 flex flex-col lg:grid lg:grid-cols-12 lg:gap-10 lg:items-center overflow-hidden">
        <div className="flex-1 min-h-0 flex flex-col lg:col-span-7 w-full max-w-[520px] mx-auto lg:mx-0 lg:h-[640px] lg:rounded-[30px] lg:bg-white lg:dark:bg-[#161830] lg:border lg:border-[#E6E2F8] lg:dark:border-[#292C50] lg:px-8 lg:pt-7 lg:pb-6 lg:shadow-[0_18px_48px_rgba(79,64,232,0.08)]">
          <AnimatePresence mode="wait" initial={false}>
            {step === 'identity' ? (
              /* STEP 1: FOUNDING 50 WELCOME + PERSONALIZED NAME + PSYCHOLOGICAL MIND-STYLE QUESTION */
              <motion.section
                key="step-identity"
                data-testid="onboarding-step-identity"
                initial={{ opacity: 0, x: 18 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -18 }}
                transition={{ duration: 0.2, ease: EASE_PREMIUM }}
                className="flex-1 min-h-0 flex flex-col"
              >
                <div className="flex-1 min-h-0 overflow-y-auto py-3 sm:py-4 flex flex-col justify-center gap-4">
                  {/* Founding Cohort (First 50) Welcome Banner */}
                  <div
                    data-testid="onboarding-founding-banner"
                    className="rounded-2xl bg-[#FFF6DA] dark:bg-[#2A2312] border border-[#F3D88B] dark:border-[#5C4716] px-4 py-2.5 flex items-center justify-between gap-2.5"
                  >
                    <div className="min-w-0">
                      <div className="text-[11px] font-extrabold tracking-[0.07em] uppercase text-[#7A4A0B] dark:text-[#FBC94A]">
                        Prioritize Beta · Founding Cohort (First 50)
                      </div>
                      <p className="text-xs font-semibold text-[#5C3A08] dark:text-[#F5DFA0] mt-0.5 leading-snug">
                        Free lifetime Pro unlocked for our first 50 early testers.
                      </p>
                    </div>
                    <Sparkles className="w-4 h-4 text-[#B86E14] dark:text-[#FBC94A] shrink-0" aria-hidden="true" />
                  </div>

                  <CharlieGuideHeader
                    mood="greeting"
                    message={stepGuideNote}
                    testId="onboarding-charlie-bubble"
                  />

                  <div className="space-y-2">
                    <label
                      htmlFor="onboarding-name-input"
                      className="block text-xs font-extrabold text-[#52546E] dark:text-[#A4A8C7] px-0.5"
                    >
                      What should Charlie Blue call you?
                    </label>
                    <input
                      id="onboarding-name-input"
                      data-testid="onboarding-name-input"
                      type="text"
                      autoComplete="given-name"
                      value={draft.displayName}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          displayName: e.target.value.slice(0, 60),
                        }))
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleStepForward();
                        }
                      }}
                      placeholder="Enter your first name..."
                      className="w-full min-h-[50px] rounded-2xl bg-[#F8F7FE] dark:bg-[#191C34] border border-[#E4E0F7] dark:border-[#2E3258] focus:border-[#5B4BE7] px-4 text-base font-extrabold text-[#1A1B2E] dark:text-white placeholder:text-[#8E90AA] outline-none transition"
                    />
                  </div>

                  <div className="space-y-2">
                    <div className="text-xs font-extrabold text-[#52546E] dark:text-[#A4A8C7] px-0.5">
                      How does your mind handle a busy day best?
                    </div>
                    <div
                      role="radiogroup"
                      aria-label="How does your mind handle a busy day best"
                      className="space-y-2"
                    >
                      {PSYCHOLOGY_STYLE_OPTIONS.map((opt) => {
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
                              setPsychologyStyle(opt.id);
                              setDraft((prev) => applyPsychologyStyleToDraft(prev, opt.id));
                            }}
                            className={`w-full px-4 py-3 rounded-2xl border text-left flex items-center justify-between gap-3 transition-[background-color,border-color,box-shadow] duration-75 cursor-pointer ${
                              active
                                ? 'bg-[#5B4BE7] border-[#5B4BE7] text-white shadow-[0_8px_20px_rgba(91,75,231,0.22)]'
                                : 'bg-[#F8F7FE] dark:bg-[#191C34] border-[#E8E5F8] dark:border-[#2B2F52] text-[#1A1B2E] dark:text-[#F4F5FF] hover:border-[#5B4BE7]'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="text-[13.5px] font-extrabold leading-tight">
                                {opt.label}
                              </div>
                              <div
                                className={`text-[11.5px] font-medium mt-0.5 leading-snug ${
                                  active ? 'text-white/85' : 'text-[#646683] dark:text-[#9CA0C4]'
                                }`}
                              >
                                {opt.description}
                              </div>
                            </div>
                            <span
                              className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
                                active
                                  ? 'bg-white/22 text-white'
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
                </div>

                {/* Pinned Bottom Thumb-Zone CTA */}
                <div className="shrink-0 pt-3 pb-[max(1.75rem,env(safe-area-inset-bottom))] lg:pb-0">
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.98 }}
                    onClick={handleStepForward}
                    data-testid="onboarding-continue-btn"
                    className="w-full min-h-[52px] px-6 rounded-2xl bg-[#5B4BE7] hover:bg-[#4938D6] text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-[0_10px_24px_rgba(91,75,231,0.24)] transition cursor-pointer"
                  >
                    <span>{firstName ? `Continue as ${firstName}` : 'Continue'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </motion.button>
                </div>
              </motion.section>
            ) : step === 'mirror' ? (
              /* STEP 2: WHAT FEELS HEAVIEST RIGHT NOW */
              <motion.section
                key="step-mirror"
                data-testid="onboarding-step-mirror"
                initial={{ opacity: 0, x: 18 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -18 }}
                transition={{ duration: 0.2, ease: EASE_PREMIUM }}
                className="flex-1 min-h-0 flex flex-col"
              >
                <div className="flex-1 min-h-0 overflow-y-auto py-4 flex flex-col justify-center gap-6">
                  <CharlieGuideHeader
                    mood="greeting"
                    message={stepGuideNote}
                    testId="onboarding-charlie-bubble"
                  />

                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between text-xs font-bold text-[#6E708D] dark:text-[#9CA0C4] px-0.5">
                      <span>Pick 1–2</span>
                      <span className="tabular-nums text-[#5B4BE7] dark:text-[#FBC94A]">
                        {selectedLoads.length} of {MAX_HEAVY_LOAD_PICKS}
                      </span>
                    </div>

                    <div
                      role="group"
                      aria-label="What is making your days feel heaviest right now"
                      className="grid grid-cols-2 gap-2.5"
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
                            onClick={() => handleToggleLoad(option.id)}
                            data-testid={`onboarding-load-${option.id}`}
                            className={`min-h-[60px] px-3.5 py-3 rounded-2xl border text-left flex items-center justify-between gap-2 transition cursor-pointer ${
                              active
                                ? 'bg-[#5B4BE7] border-[#5B4BE7] text-white shadow-[0_8px_20px_rgba(91,75,231,0.22)]'
                                : 'bg-[#F8F7FE] dark:bg-[#191C34] border-[#E8E5F8] dark:border-[#2B2F52] text-[#1A1B2E] dark:text-[#F4F5FF] hover:border-[#5B4BE7]'
                            }`}
                          >
                            <span className="text-[13px] sm:text-sm font-extrabold leading-snug">
                              {option.label}
                            </span>
                            <span
                              className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 transition ${
                                active
                                  ? 'bg-white/22 text-white'
                                  : 'bg-[#ECEAFE] dark:bg-[#272B4E] text-[#4332C8] dark:text-[#B5ACFF]'
                              }`}
                            >
                              {active ? (
                                <Check className="w-3 h-3" strokeWidth={3} />
                              ) : (
                                <Plus className="w-3 h-3" />
                              )}
                            </span>
                          </motion.button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Pinned Bottom Thumb-Zone CTA */}
                <div className="shrink-0 pt-3 pb-[max(1.75rem,env(safe-area-inset-bottom))] lg:pb-0">
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.98 }}
                    onClick={handleStepForward}
                    data-testid="onboarding-continue-btn"
                    className="w-full min-h-[52px] px-6 rounded-2xl bg-[#5B4BE7] hover:bg-[#4938D6] text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-[0_10px_24px_rgba(91,75,231,0.24)] transition cursor-pointer"
                  >
                    <span>Continue</span>
                    <ArrowRight className="w-4 h-4" />
                  </motion.button>
                </div>
              </motion.section>
            ) : step === 'rhythm' ? (
              /* STEP 2 OF 5: WHEN ARE YOU MOST ACTIVE? (3 simple choices + optional exact times) */
              <motion.section
                key="step-rhythm"
                data-testid="onboarding-step-rhythm"
                initial={{ opacity: 0, x: 18 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -18 }}
                transition={{ duration: 0.2, ease: EASE_PREMIUM }}
                className="flex-1 min-h-0 flex flex-col"
              >
                <div className="flex-1 min-h-0 overflow-y-auto py-4 flex flex-col justify-center gap-5">
                  <CharlieGuideHeader
                    mood="empathy"
                    message={stepGuideNote}
                    testId="onboarding-dynamic-echo"
                  />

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
                  <div className="space-y-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic('tap');
                        setShowCustomTimes((v) => !v);
                      }}
                      data-testid="onboarding-toggle-custom-times"
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-[#5B4BE7] dark:text-[#B5ACFF] hover:underline cursor-pointer"
                    >
                      <span>Customize exact wake &amp; sleep times</span>
                      {showCustomTimes ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>

                    {showCustomTimes && (
                      <div className="grid grid-cols-2 gap-2.5 pt-1">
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

                {/* Pinned Bottom Thumb-Zone CTA */}
                <div className="shrink-0 pt-3 pb-[max(1.75rem,env(safe-area-inset-bottom))] lg:pb-0">
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.98 }}
                    onClick={handleStepForward}
                    data-testid="onboarding-continue-btn"
                    className="w-full min-h-[52px] px-6 rounded-2xl bg-[#5B4BE7] hover:bg-[#4938D6] text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-[0_10px_24px_rgba(91,75,231,0.24)] transition cursor-pointer"
                  >
                    <span>Continue</span>
                    <ArrowRight className="w-4 h-4" />
                  </motion.button>
                </div>
              </motion.section>
            ) : step === 'boundaries' ? (
              /* STEP 3 OF 5: PROTECT YOUR MEALS & RECHARGE (Dedicated spacious step!) */
              <motion.section
                key="step-boundaries"
                data-testid="onboarding-step-boundaries"
                initial={{ opacity: 0, x: 18 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -18 }}
                transition={{ duration: 0.2, ease: EASE_PREMIUM }}
                className="flex-1 min-h-0 flex flex-col"
              >
                <div className="flex-1 min-h-0 overflow-y-auto py-3 flex flex-col gap-5">
                  <CharlieGuideHeader
                    mood="thinking"
                    message={stepGuideNote}
                    testId="onboarding-charlie-bubble"
                  />

                  <div
                    data-testid="onboarding-human-boundaries-list"
                    className="space-y-3"
                  >
                    <div className="flex items-baseline justify-between text-xs font-bold text-[#6E708D] dark:text-[#9CA0C4] px-0.5">
                      <span>Toggle, tune time, or set length</span>
                      <span className="tabular-nums text-[#5B4BE7] dark:text-[#FBC94A]">
                        {activeBoundaryCount} protected
                      </span>
                    </div>

                    <div className="rounded-2xl border border-[#EAE7F8] dark:border-[#2A2E52] bg-[#FAF9FE] dark:bg-[#14162B] divide-y divide-[#ECEAF7] dark:divide-[#242849] overflow-hidden">
                      {fuelAnchors.map((anchor) => {
                        const anchorDur = getAnchorDurationMinutes(anchor);
                        const isCustom = anchor.id.startsWith('custom-recharge-');
                        return (
                          <div
                            key={anchor.id}
                            className="min-h-[52px] px-3 py-2 flex items-center justify-between gap-2"
                          >
                            <button
                              type="button"
                              aria-pressed={anchor.enabled}
                              data-testid={`onboarding-boundary-${anchor.id}`}
                              onClick={() => toggleFuelAnchor(anchor.id)}
                              className="flex-1 min-w-0 min-h-[38px] flex items-center gap-2 text-left cursor-pointer"
                            >
                              <span
                                className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 border transition ${
                                  anchor.enabled
                                    ? 'bg-[#5B4BE7] border-[#5B4BE7] text-white'
                                    : 'bg-white dark:bg-[#1A1D36] border-[#D5D1EC] dark:border-[#363B66] text-transparent'
                                }`}
                              >
                                <Check className="w-3 h-3" strokeWidth={3} />
                              </span>
                              <span
                                className={`inline-flex items-center gap-1.5 text-[13px] font-bold truncate transition ${
                                  anchor.enabled
                                    ? 'text-[#1A1B2E] dark:text-[#F4F5FF]'
                                    : 'text-[#7A7C99] dark:text-[#8488AD]'
                                }`}
                              >
                                <BoundaryIcon anchor={anchor} />
                                <span className="truncate">{anchor.title}</span>
                              </span>
                            </button>

                            {anchor.enabled ? (
                              <div className="flex items-center gap-1.5 shrink-0">
                                <input
                                  type="time"
                                  aria-label={`${anchor.title} time`}
                                  data-testid={`onboarding-boundary-time-${anchor.id}`}
                                  value={anchor.startTime}
                                  onChange={(e) => handleBoundaryTimeChange(anchor.id, e.target.value)}
                                  className="min-h-[34px] rounded-xl bg-white dark:bg-[#1D203C] border border-[#E2DFF5] dark:border-[#313660] px-2 text-[11.5px] font-extrabold text-[#4332C8] dark:text-[#DAD5FF] tabular-nums outline-none focus:border-[#5B4BE7]"
                                />
                                <select
                                  aria-label={`${anchor.title} duration`}
                                  data-testid={`onboarding-boundary-duration-${anchor.id}`}
                                  value={
                                    RECHARGE_DURATION_OPTIONS.some((o) => o.value === anchorDur)
                                      ? anchorDur
                                      : 30
                                  }
                                  onChange={(e) =>
                                    handleBoundaryDurationChange(anchor.id, Number(e.target.value))
                                  }
                                  className="min-h-[34px] rounded-xl bg-white dark:bg-[#1D203C] border border-[#E2DFF5] dark:border-[#313660] px-1.5 text-[11px] font-extrabold text-[#52546E] dark:text-[#C5C8E4] tabular-nums outline-none focus:border-[#5B4BE7] cursor-pointer"
                                >
                                  {RECHARGE_DURATION_OPTIONS.map((opt) => (
                                    <option key={opt.value} value={opt.value}>
                                      {opt.label}
                                    </option>
                                  ))}
                                </select>
                                {isCustom && (
                                  <button
                                    type="button"
                                    aria-label={`Remove ${anchor.title}`}
                                    onClick={() => handleRemoveCustomAnchor(anchor.id)}
                                    className="w-7 h-7 rounded-lg text-[#7A7C99] hover:text-[#DC2626] hover:bg-[#FEE2E2] dark:hover:bg-[#3A1922] flex items-center justify-center transition cursor-pointer"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => toggleFuelAnchor(anchor.id)}
                                className="min-h-[34px] px-3 rounded-xl text-xs font-bold text-[#5B4BE7] dark:text-[#B5ACFF] hover:bg-[#ECEAFE] dark:hover:bg-[#23274A] transition cursor-pointer shrink-0"
                              >
                                Add
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {/* Quick-Add Popular Real-Life Recharges + Custom Composer */}
                    {draft.anchors.length < 10 && (
                      <div className="space-y-2 pt-0.5">
                        <div className="flex items-center justify-between px-0.5">
                          <span className="text-[11.5px] font-bold text-[#6E708D] dark:text-[#9CA0C4]">
                            Add your real recharge habits
                          </span>
                          <button
                            type="button"
                            data-testid="onboarding-toggle-custom-recharge"
                            onClick={() => {
                              triggerHaptic('tap');
                              setShowCustomRechargeForm((v) => !v);
                            }}
                            className="inline-flex items-center gap-1 text-[11.5px] font-extrabold text-[#5B4BE7] dark:text-[#B5ACFF] hover:underline cursor-pointer whitespace-nowrap"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>{showCustomRechargeForm ? 'Hide custom' : 'Add your own'}</span>
                          </button>
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                          {POPULAR_RECHARGE_PRESETS.filter(
                            (preset) =>
                              !fuelAnchors.some(
                                (a) => a.title.toLowerCase() === preset.title.toLowerCase()
                              )
                          ).map((preset) => (
                            <button
                              key={preset.id}
                              type="button"
                              data-testid={`onboarding-quick-recharge-${preset.id}`}
                              onClick={() => handleAddPopularRecharge(preset)}
                              className="min-h-[34px] px-3 rounded-xl bg-[#F5F3FF] dark:bg-[#1B1E3B] hover:bg-[#EAE5FF] dark:hover:bg-[#272B54] border border-[#E2DCFA] dark:border-[#323663] text-[11.5px] font-bold text-[#3C2DB8] dark:text-[#D7D2FF] inline-flex items-center gap-1 transition cursor-pointer whitespace-nowrap"
                            >
                              <Plus className="w-3 h-3" />
                              <span>{preset.label}</span>
                            </button>
                          ))}
                        </div>

                        {showCustomRechargeForm && (
                          <form
                            onSubmit={handleAddCustomRecharge}
                            data-testid="onboarding-custom-recharge-form"
                            className="rounded-2xl bg-[#F5F3FF] dark:bg-[#1B1E3B] border border-[#DDD7FA] dark:border-[#333868] p-2.5 space-y-2"
                          >
                            <input
                              type="text"
                              autoFocus
                              data-testid="onboarding-custom-recharge-title"
                              aria-label="Custom recharge name"
                              value={customRechargeTitle}
                              onChange={(e) => setCustomRechargeTitle(e.target.value)}
                              placeholder="e.g. Getting ready for gym, Dessert, Run…"
                              className="w-full min-h-[38px] rounded-xl bg-white dark:bg-[#13152A] border border-[#DFDAFA] dark:border-[#313660] focus:border-[#5B4BE7] px-3 text-xs font-bold outline-none"
                            />
                            <div className="flex items-center gap-2">
                              <input
                                type="time"
                                aria-label="Custom recharge start time"
                                data-testid="onboarding-custom-recharge-time"
                                value={customRechargeStart}
                                onChange={(e) => setCustomRechargeStart(e.target.value)}
                                className="flex-1 min-h-[36px] rounded-xl bg-white dark:bg-[#13152A] border border-[#DFDAFA] dark:border-[#313660] px-2.5 text-xs font-extrabold tabular-nums outline-none focus:border-[#5B4BE7]"
                              />
                              <select
                                aria-label="Custom recharge duration"
                                data-testid="onboarding-custom-recharge-duration"
                                value={customRechargeDuration}
                                onChange={(e) => setCustomRechargeDuration(Number(e.target.value))}
                                className="min-h-[36px] rounded-xl bg-white dark:bg-[#13152A] border border-[#DFDAFA] dark:border-[#313660] px-2.5 text-xs font-extrabold tabular-nums outline-none cursor-pointer"
                              >
                                {RECHARGE_DURATION_OPTIONS.map((opt) => (
                                  <option key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </option>
                                ))}
                              </select>
                              <button
                                type="submit"
                                data-testid="onboarding-custom-recharge-submit"
                                className="min-h-[36px] px-3.5 rounded-xl bg-[#5B4BE7] hover:bg-[#4938D6] text-white text-xs font-extrabold cursor-pointer transition whitespace-nowrap"
                              >
                                Add
                              </button>
                            </div>
                          </form>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Pinned Bottom Thumb-Zone CTA */}
                <div className="shrink-0 pt-3 pb-[max(1.75rem,env(safe-area-inset-bottom))] lg:pb-0">
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.98 }}
                    onClick={handleStepForward}
                    data-testid="onboarding-continue-btn"
                    className="w-full min-h-[52px] px-6 rounded-2xl bg-[#5B4BE7] hover:bg-[#4938D6] text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-[0_10px_24px_rgba(91,75,231,0.24)] transition cursor-pointer"
                  >
                    <span>Continue</span>
                    <ArrowRight className="w-4 h-4" />
                  </motion.button>
                </div>
              </motion.section>
            ) : step === 'focus' ? (
              /* STEP 4 OF 5: ADD YOUR OWN TASK(S) — Zero ghost tasks, full Edit & Delete */
              <motion.section
                key="step-focus"
                data-testid="onboarding-step-focus"
                initial={{ opacity: 0, x: 18 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -18 }}
                transition={{ duration: 0.2, ease: EASE_PREMIUM }}
                className="flex-1 min-h-0 flex flex-col"
              >
                <div className="flex-1 min-h-0 overflow-y-auto py-3 flex flex-col gap-5">
                  <CharlieGuideHeader
                    mood="excited"
                    message={stepGuideNote}
                    testId="onboarding-charlie-bubble"
                  />

                  {/* Prominent Direct Task Input + Full Timing Control (Smart Fit / Pick Time / Finish By) */}
                  <form onSubmit={handleAddCustomTask} className="space-y-2.5">
                    <div className="flex gap-2">
                      <input
                        id="onboarding-custom-task"
                        data-testid="onboarding-custom-task-input"
                        type="text"
                        value={customTitle}
                        onChange={(e) => setCustomTitle(e.target.value)}
                        placeholder="Write your task or event…"
                        className="flex-1 min-w-0 min-h-[48px] rounded-2xl bg-[#F8F7FE] dark:bg-[#191C34] border border-[#E4E0F7] dark:border-[#2E3258] focus:border-[#5B4BE7] px-4 text-sm font-semibold outline-none transition"
                      />
                      {customTimingMode !== 'exact' && (
                        <select
                          aria-label="Task duration"
                          data-testid="onboarding-custom-duration-select"
                          value={customDuration}
                          onChange={(e) => {
                            const nextDur = Number(e.target.value);
                            setCustomDuration(nextDur);
                            setCustomEndTime(
                              computeEndHHMMFromStartAndDuration(customStartTime, nextDur)
                            );
                          }}
                          className="min-h-[48px] rounded-2xl bg-[#F8F7FE] dark:bg-[#191C34] border border-[#E4E0F7] dark:border-[#2E3258] px-2.5 text-xs font-extrabold tabular-nums outline-none cursor-pointer shrink-0"
                        >
                          {!TASK_DURATION_OPTIONS.some((opt) => opt.value === customDuration) && (
                            <option value={customDuration}>
                              {formatDurationHuman(customDuration)}
                            </option>
                          )}
                          {TASK_DURATION_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      )}
                      <button
                        type="submit"
                        data-testid="onboarding-add-custom-btn"
                        className="min-h-[48px] px-4 rounded-2xl bg-[#5B4BE7] hover:bg-[#4938D6] text-white text-xs font-extrabold shrink-0 cursor-pointer transition whitespace-nowrap"
                      >
                        Add
                      </button>
                    </div>

                    {/* 3-Mode Timing Control: Smart Fit | Pick Time | Finish By */}
                    <div className="space-y-2">
                      <div
                        role="group"
                        aria-label="When to schedule this item"
                        className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#F3F1FC] dark:bg-[#181B33] border border-[#E6E2F8] dark:border-[#2A2E52]"
                      >
                        {(
                          [
                            { id: 'smart', label: 'Smart fit' },
                            { id: 'exact', label: 'Pick time' },
                            { id: 'deadline', label: 'Finish by' },
                          ] as const
                        ).map((mode) => {
                          const active = customTimingMode === mode.id;
                          return (
                            <button
                              key={mode.id}
                              type="button"
                              aria-pressed={active}
                              data-testid={`onboarding-timing-mode-${mode.id}`}
                              onClick={() => {
                                triggerHaptic('select');
                                setCustomTimingMode(mode.id);
                              }}
                              className={`min-h-[34px] rounded-lg text-[11.5px] font-extrabold transition cursor-pointer whitespace-nowrap ${
                                active
                                  ? 'bg-white dark:bg-[#272B54] text-[#4332C8] dark:text-white shadow-2xs'
                                  : 'text-[#646683] dark:text-[#9CA0C4] hover:text-[#1A1B2E] dark:hover:text-white'
                              }`}
                            >
                              {mode.label}
                            </button>
                          );
                        })}
                      </div>

                      {customTimingMode === 'exact' && (
                        <div
                          data-testid="onboarding-exact-time-range"
                          className="grid grid-cols-2 gap-2 rounded-xl bg-[#F8F7FE] dark:bg-[#191C34] border border-[#E4E0F7] dark:border-[#2E3258] p-2.5"
                        >
                          <div>
                            <label
                              htmlFor="onb-task-start"
                              className="block text-[10.5px] font-extrabold text-[#52546E] dark:text-[#A4A8C7] mb-1"
                            >
                              Start time
                            </label>
                            <input
                              id="onb-task-start"
                              data-testid="onboarding-task-start-input"
                              type="time"
                              value={customStartTime}
                              onChange={(e) => {
                                const val = e.target.value;
                                if (!val) return;
                                setCustomStartTime(val);
                                const nextEnd = computeEndHHMMFromStartAndDuration(
                                  val,
                                  customDuration
                                );
                                setCustomEndTime(nextEnd);
                              }}
                              className="w-full min-h-[36px] rounded-xl bg-white dark:bg-[#13152A] border border-[#DFDAFA] dark:border-[#313660] px-2.5 text-xs font-extrabold tabular-nums outline-none focus:border-[#5B4BE7]"
                            />
                          </div>
                          <div>
                            <label
                              htmlFor="onb-task-end"
                              className="block text-[10.5px] font-extrabold text-[#52546E] dark:text-[#A4A8C7] mb-1"
                            >
                              End time (
                              {formatDurationHuman(
                                computeDurationFromTimeRange(customStartTime, customEndTime)
                              )}
                              )
                            </label>
                            <input
                              id="onb-task-end"
                              data-testid="onboarding-task-end-input"
                              type="time"
                              value={customEndTime}
                              onChange={(e) => {
                                const val = e.target.value;
                                if (!val) return;
                                setCustomEndTime(val);
                                setCustomDuration(
                                  computeDurationFromTimeRange(customStartTime, val)
                                );
                              }}
                              className="w-full min-h-[36px] rounded-xl bg-white dark:bg-[#13152A] border border-[#DFDAFA] dark:border-[#313660] px-2.5 text-xs font-extrabold tabular-nums outline-none focus:border-[#5B4BE7]"
                            />
                          </div>
                        </div>
                      )}

                      {customTimingMode === 'deadline' && (
                        <div
                          data-testid="onboarding-deadline-picker"
                          className="flex items-center justify-between gap-3 rounded-xl bg-[#F8F7FE] dark:bg-[#191C34] border border-[#E4E0F7] dark:border-[#2E3258] px-3 py-2"
                        >
                          <label
                            htmlFor="onb-task-dueby"
                            className="text-xs font-extrabold text-[#4332C8] dark:text-[#DAD5FF]"
                          >
                            Complete by
                          </label>
                          <input
                            id="onb-task-dueby"
                            data-testid="onboarding-task-dueby-input"
                            type="time"
                            value={customDueByTime}
                            onChange={(e) => {
                              if (e.target.value) setCustomDueByTime(e.target.value);
                            }}
                            className="min-h-[36px] rounded-xl bg-white dark:bg-[#13152A] border border-[#DFDAFA] dark:border-[#313660] px-2.5 text-xs font-extrabold tabular-nums outline-none focus:border-[#5B4BE7]"
                          />
                        </div>
                      )}
                    </div>
                  </form>

                  {/* User's Own Added Tasks (Editable title, duration up to 4h, & timing + Truly Deletable) */}
                  {draft.tasks.length > 0 && (
                    <div data-testid="onboarding-added-tasks" className="space-y-2">
                      {draft.tasks.map((task) =>
                        editingTaskId === task.id ? (
                          <form
                            key={task.id}
                            onSubmit={commitEditingTask}
                            className="rounded-2xl bg-[#F4F2FF] dark:bg-[#1F2244] border border-[#5B4BE7] p-2.5 space-y-2"
                          >
                            <div className="flex items-center gap-2">
                              <input
                                type="text"
                                autoFocus
                                aria-label="Edit task title"
                                data-testid={`onboarding-edit-input-${task.id}`}
                                value={editTitleValue}
                                onChange={(e) => setEditTitleValue(e.target.value)}
                                className="flex-1 min-w-0 min-h-[36px] rounded-xl bg-white dark:bg-[#121428] border border-[#DDD8F6] dark:border-[#343866] px-2.5 text-xs font-bold outline-none"
                              />
                              <select
                                aria-label="Edit task duration"
                                value={
                                  TASK_DURATION_OPTIONS.some((o) => o.value === editDurationValue)
                                    ? editDurationValue
                                    : 60
                                }
                                onChange={(e) => setEditDurationValue(Number(e.target.value))}
                                className="min-h-[36px] rounded-xl bg-white dark:bg-[#121428] border border-[#DDD8F6] dark:border-[#343866] px-2 text-xs font-bold tabular-nums outline-none"
                              >
                                {TASK_DURATION_OPTIONS.map((opt) => (
                                  <option key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <select
                                  aria-label="Edit task timing mode"
                                  value={editTimingMode}
                                  onChange={(e) =>
                                    setEditTimingMode(e.target.value as TaskTimingMode)
                                  }
                                  className="min-h-[34px] rounded-lg bg-white dark:bg-[#121428] border border-[#DDD8F6] dark:border-[#343866] px-2 text-[11px] font-bold outline-none"
                                >
                                  <option value="smart">Smart fit</option>
                                  <option value="exact">Pick time</option>
                                  <option value="deadline">Finish by</option>
                                </select>
                                {editTimingMode === 'exact' && (
                                  <input
                                    type="time"
                                    aria-label="Edit task start time"
                                    value={editStartTime}
                                    onChange={(e) => {
                                      if (e.target.value) setEditStartTime(e.target.value);
                                    }}
                                    className="min-h-[34px] rounded-lg bg-white dark:bg-[#121428] border border-[#DDD8F6] dark:border-[#343866] px-2 text-[11px] font-extrabold tabular-nums outline-none"
                                  />
                                )}
                                {editTimingMode === 'deadline' && (
                                  <input
                                    type="time"
                                    aria-label="Edit task completion deadline"
                                    value={editDueByTime}
                                    onChange={(e) => {
                                      if (e.target.value) setEditDueByTime(e.target.value);
                                    }}
                                    className="min-h-[34px] rounded-lg bg-white dark:bg-[#121428] border border-[#DDD8F6] dark:border-[#343866] px-2 text-[11px] font-extrabold tabular-nums outline-none"
                                  />
                                )}
                              </div>
                              <button
                                type="submit"
                                data-testid={`onboarding-save-edit-${task.id}`}
                                className="min-h-[34px] px-3 rounded-xl bg-[#5B4BE7] text-white text-xs font-extrabold cursor-pointer shrink-0"
                              >
                                Save
                              </button>
                            </div>
                          </form>
                        ) : (
                          <div
                            key={task.id}
                            data-testid={`onboarding-task-item-${task.id}`}
                            className="rounded-2xl bg-[#5B4BE7] text-white px-4 py-3 flex items-center justify-between gap-2.5 shadow-sm"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="text-sm font-extrabold truncate">{task.title}</div>
                              <div className="text-[11px] font-bold text-[#FFE484] inline-flex items-center gap-1.5 mt-0.5 tabular-nums">
                                <Clock className="w-3 h-3 shrink-0" />
                                <span>
                                  {task.preferredStartTime
                                    ? `${formatMinutesTo12h(
                                        parseHHMMToMinutes(task.preferredStartTime)
                                      )} – ${formatMinutesTo12h(
                                        parseHHMMToMinutes(task.preferredStartTime) +
                                          task.estimateMinutes
                                      )} · ${formatDurationHuman(task.estimateMinutes)}`
                                    : task.dueByTime
                                      ? `Finish by ${formatMinutesTo12h(
                                          parseHHMMToMinutes(task.dueByTime)
                                        )} · ${formatDurationHuman(task.estimateMinutes)}`
                                      : `Smart fit · ${formatDurationHuman(task.estimateMinutes)}`}
                                </span>
                              </div>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() =>
                                  startEditingTask(
                                    task.id,
                                    task.title,
                                    task.estimateMinutes,
                                    task.preferredStartTime,
                                    task.dueByTime
                                  )
                                }
                                aria-label={`Edit ${task.title}`}
                                data-testid={`onboarding-edit-task-${task.id}`}
                                className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteTask(task.id)}
                                aria-label={`Delete ${task.title}`}
                                data-testid={`onboarding-delete-task-${task.id}`}
                                className="w-8 h-8 rounded-xl bg-white/15 hover:bg-[#EF4444] text-white flex items-center justify-center transition cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        )
                      )}
                    </div>
                  )}

                  {/* Just 3 Quiet Optional Quick Ideas (Never auto-added) */}
                  <div className="space-y-2">
                    <span className="block text-xs font-bold text-[#6E708D] dark:text-[#9CA0C4] px-0.5">
                      Or tap a quick idea (optional)
                    </span>
                    <div className="space-y-2">
                      {tailoredStarters.map((starter) => {
                        const active = draft.tasks.some(
                          (t) => t.title.toLowerCase() === starter.title.toLowerCase()
                        );
                        return (
                          <button
                            key={starter.id}
                            type="button"
                            onClick={() => toggleStarterIdea(starter)}
                            data-testid={`onboarding-starter-${starter.id}`}
                            className={`w-full min-h-[46px] px-3.5 py-2.5 rounded-2xl border text-left flex items-center justify-between gap-2 transition cursor-pointer ${
                              active
                                ? 'bg-[#ECE9FF] dark:bg-[#272454] border-[#5B4BE7] text-[#2F219E] dark:text-white'
                                : 'bg-[#FAF9FE] dark:bg-[#191C34] border-[#E8E5F8] dark:border-[#2E3258] text-[#1A1B2E] dark:text-[#F4F5FF] hover:border-[#5B4BE7]'
                            }`}
                          >
                            <span className="text-xs sm:text-[13px] font-bold truncate">
                              {starter.title}
                            </span>
                            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#6E708D] dark:text-[#9CA0C4] shrink-0">
                              <span>{starter.durationMinutes}m</span>
                              {active ? (
                                <Check
                                  className="w-3.5 h-3.5 text-[#5B4BE7] dark:text-[#FBC94A]"
                                  strokeWidth={3}
                                />
                              ) : (
                                <Plus className="w-3.5 h-3.5" />
                              )}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Pinned Bottom Thumb-Zone CTA */}
                <div className="shrink-0 pt-3 pb-[max(1.75rem,env(safe-area-inset-bottom))] lg:pb-0">
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.98 }}
                    onClick={handleStepForward}
                    data-testid="onboarding-see-day-btn"
                    className="w-full min-h-[52px] px-6 rounded-2xl bg-[#5B4BE7] hover:bg-[#4938D6] text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-[0_10px_24px_rgba(91,75,231,0.24)] transition cursor-pointer"
                  >
                    <span>See My Calm Day</span>
                    <ArrowRight className="w-4 h-4" />
                  </motion.button>
                </div>
              </motion.section>
            ) : (
              /* STEP 5 OF 5: CELEBRATION + HONEST EDITABLE DAY SUMMARY + SAVE PROGRESS */
              <motion.section
                key="step-celebrate"
                data-testid="onboarding-step-timeline"
                initial={{ opacity: 0, scale: 0.97 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, x: -18 }}
                transition={{ duration: 0.22, ease: EASE_PREMIUM }}
                className="flex-1 min-h-0 flex flex-col"
              >
                <div className="flex-1 min-h-0 overflow-y-auto py-3 flex flex-col gap-4">
                  <CharlieGuideHeader
                    mood="celebrating"
                    message={stepGuideNote}
                    testId="onboarding-charlie-bubble"
                  />

                  {/* Clean Chronological Preview of ONLY what the user chose */}
                  <div
                    data-testid="onboarding-timeline-preview"
                    className="rounded-2xl bg-[#FAF9FE] dark:bg-[#161932] border border-[#E8E5F8] dark:border-[#2C3056] p-3.5 space-y-2"
                  >
                    <div className="flex items-center justify-between text-[11px] font-bold text-[#9E5B08] dark:text-[#F6C85F] px-0.5">
                      <span className="inline-flex items-center gap-1.5">
                        <Sunrise className="w-3.5 h-3.5" />
                        <span>Wake Up</span>
                      </span>
                      <span className="tabular-nums">{formatMinutesTo12h(draft.wakeMinutes)}</span>
                    </div>

                    <div className="space-y-1.5">
                      {previewTimelineItems.map((item) =>
                        item.kind === 'boundary' ? (
                          <div
                            key={item.id}
                            className="rounded-xl px-3 py-1.5 bg-[#F1EEFF] dark:bg-[#22204A] border border-[#DDD7FA] dark:border-[#36326E] flex items-center justify-between gap-2 text-[#33279B] dark:text-[#DAD5FF]"
                          >
                            <span className="text-xs font-bold truncate">{item.title}</span>
                            <span className="text-[11px] font-bold tabular-nums opacity-85 shrink-0">
                              {formatMinutesTo12h(item.startMinutes)}
                            </span>
                          </div>
                        ) : editingTaskId === item.id ? (
                          <form
                            key={item.id}
                            onSubmit={commitEditingTask}
                            className="rounded-xl bg-white dark:bg-[#13152A] border border-[#5B4BE7] p-2.5 space-y-2"
                          >
                            <input
                              type="text"
                              autoFocus
                              aria-label="Edit task title"
                              value={editTitleValue}
                              onChange={(e) => setEditTitleValue(e.target.value)}
                              className="w-full min-h-[34px] rounded-lg bg-[#F8F7FE] dark:bg-[#1C1F3B] px-2.5 text-xs font-bold outline-none"
                            />
                            <div className="flex items-center justify-between gap-1.5 flex-wrap">
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="time"
                                  aria-label="Edit task start time"
                                  data-testid={`onboarding-preview-edit-time-${item.id}`}
                                  value={editTimingMode === 'exact' ? editStartTime : formatMinutesToHHMM(item.startMinutes)}
                                  onChange={(e) => {
                                    if (!e.target.value) return;
                                    setEditTimingMode('exact');
                                    setEditStartTime(e.target.value);
                                  }}
                                  className="min-h-[32px] rounded-lg bg-[#F8F7FE] dark:bg-[#1C1F3B] border border-[#DFDAFA] dark:border-[#343866] px-2 text-[11px] font-extrabold tabular-nums outline-none"
                                />
                                <select
                                  aria-label="Edit task duration"
                                  value={
                                    TASK_DURATION_OPTIONS.some((o) => o.value === editDurationValue)
                                      ? editDurationValue
                                      : 60
                                  }
                                  onChange={(e) => setEditDurationValue(Number(e.target.value))}
                                  className="min-h-[32px] rounded-lg bg-[#F8F7FE] dark:bg-[#1C1F3B] border border-[#DFDAFA] dark:border-[#343866] px-2 text-[11px] font-extrabold tabular-nums outline-none"
                                >
                                  {TASK_DURATION_OPTIONS.map((opt) => (
                                    <option key={opt.value} value={opt.value}>
                                      {opt.label}
                                    </option>
                                  ))}
                                </select>
                              </div>
                              <button
                                type="submit"
                                className="min-h-[32px] px-3 rounded-lg bg-[#5B4BE7] text-white text-xs font-extrabold cursor-pointer"
                              >
                                Save
                              </button>
                            </div>
                          </form>
                        ) : (
                          <div
                            key={item.id}
                            data-testid={`onboarding-preview-task-${item.id}`}
                            className="rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2 bg-[#5B4BE7] text-white shadow-sm"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="text-[11px] font-bold tabular-nums text-[#FFE484]">
                                {item.isTomorrow ? 'Tomorrow · ' : ''}
                                {formatMinutesTo12h(item.startMinutes)} –{' '}
                                {formatMinutesTo12h(item.endMinutes)}
                                {item.dueByTime
                                  ? ` · Due ${formatMinutesTo12h(parseHHMMToMinutes(item.dueByTime))}`
                                  : ''}
                              </div>
                              <div className="text-sm font-extrabold truncate">{item.title}</div>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() =>
                                  startEditingTask(
                                    item.id,
                                    item.title,
                                    item.estimateMinutes,
                                    item.preferredStartTime ?? formatMinutesToHHMM(item.startMinutes),
                                    item.dueByTime
                                  )
                                }
                                aria-label={`Edit ${item.title}`}
                                className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/15 transition cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteTask(item.id)}
                                aria-label={`Delete ${item.title}`}
                                data-testid={`onboarding-preview-delete-${item.id}`}
                                className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-[#EF4444] transition cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        )
                      )}
                    </div>

                    {draft.tasks.length === 0 && (
                      <button
                        type="button"
                        onClick={() => setStep('focus')}
                        className="w-full py-2 rounded-xl border border-dashed border-[#D6D0F5] dark:border-[#343866] text-xs font-bold text-[#5B4BE7] dark:text-[#B5ACFF] hover:bg-[#F3F0FF] dark:hover:bg-[#1E2144] inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add a focus task (or start clean)</span>
                      </button>
                    )}

                    <div className="flex items-center justify-between text-[11px] font-bold text-[#4332C8] dark:text-[#B5ACFF] px-0.5 pt-0.5">
                      <span className="inline-flex items-center gap-1.5">
                        <Moon className="w-3.5 h-3.5" />
                        <span>Wind Down &amp; Sleep</span>
                      </span>
                      <span className="tabular-nums">
                        {formatMinutesTo12h(draft.sleepMinutes)}
                        {sleepsPastMidnight ? ' · Next day' : ''}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Pinned Bottom Golden Launch CTA + Founding Cohort Pass Note */}
                <div className="shrink-0 pt-3 pb-[max(1.75rem,env(safe-area-inset-bottom))] lg:pb-0 space-y-2">
                  {isSignedIn && authError && (
                    <div
                      role="alert"
                      className="rounded-xl bg-[#FEF2F2] dark:bg-[#2A151B] border border-[#FECACA] dark:border-[#5E2231] px-3.5 py-2.5 text-xs font-semibold text-[#B91C1C] dark:text-[#FCA5A5] space-y-2"
                    >
                      <p>{authError}</p>
                      <button
                        type="button"
                        onClick={() => onStartLocally(buildFinalDraft(), { forceLocal: true })}
                        className="text-[#5B4BE7] dark:text-[#B5ACFF] font-extrabold underline cursor-pointer"
                      >
                        Continue on this device instead
                      </button>
                    </div>
                  )}
                  <motion.button
                    type="button"
                    whileTap={signingIn ? undefined : { scale: 0.98 }}
                    disabled={signingIn}
                    onClick={handleFinishAction}
                    data-testid="onboarding-open-timeline-btn"
                    className="w-full min-h-[54px] px-6 rounded-2xl bg-[#FBC94A] hover:bg-[#F5BE32] disabled:opacity-60 disabled:cursor-wait text-[#151628] border-b-[3px] border-[#D49D1F] text-sm sm:text-base font-extrabold inline-flex items-center justify-center gap-2 shadow-sm transition cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>
                      {signingIn ? 'Opening your calm day…' : 'Open My Calm Day'}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </motion.button>
                  <p className="text-center text-[11px] font-bold text-[#6E708D] dark:text-[#9CA0C4]">
                    {isSignedIn
                      ? 'Prioritize Beta · Founding Cohort (50 Spots) — Pro unlocked for life'
                      : 'Jump right into your live schedule — save your Founding 50 spot anytime'}
                  </p>
                </div>
              </motion.section>
            )}
          </AnimatePresence>
        </div>

        {/* Desktop Live Preview Companion Column */}
        <div className="hidden lg:block lg:col-span-5">
          <OnboardingDesktopPreview
            stepIndex={activeStepIdx}
            draft={draft}
            wakeLabel={formatMinutesTo12h(draft.wakeMinutes)}
            sleepLabel={formatMinutesTo12h(draft.sleepMinutes)}
            openHoursLabel={rhythmMetrics.awakeHoursLabel}
            charlieMood={stepMood}
            charlieNote={stepGuideNote}
          />
        </div>
      </main>

      {/* Post-Onboarding Save Progress Sign-In Pop-up Modal */}
      <OnboardingSaveProgressModal
        open={showSaveModal}
        signingIn={signingIn}
        authError={authError}
        hasEmailAuth={Boolean(onSaveWithEmailPassword)}
        onClose={() => setShowSaveModal(false)}
        onSaveWithGoogle={handleGoogleSave}
        onSaveWithFacebook={onSaveWithFacebook ? handleFacebookSave : undefined}
        onSaveWithEmail={handleEmailSave}
        onForgotPassword={onForgotPassword}
        onContinueWithoutAccount={handleContinueLocally}
      />
    </div>
  );
};
