import React, { useMemo, useState } from 'react';
import { AnimatePresence, Reorder, motion } from 'motion/react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Bell,
  Briefcase,
  CalendarDays,
  Check,
  Clock,
  Coffee,
  Dumbbell,
  GraduationCap,
  GripVertical,
  Heart,
  Home,
  Laptop,
  Moon,
  Palette,
  Plus,
  Rocket,
  ShieldCheck,
  Sparkles,
  Sun,
  Trash2,
  Utensils,
} from 'lucide-react';
import { BrandMark } from '../BrandMark';
import { SleepDayNightSlider } from '../SleepDayNightSlider';
import { BottomSheet } from '../primitives/BottomSheet';
import { TimePicker12h } from '../primitives/TimePicker12h';
import {
  PERSONA_PRESETS,
  buildPersonalEssentialAnchors,
  createInitialOnboardingDraft,
  formatMinutesTo12h,
  formatMinutesToHHMM,
  parseHHMMToMinutes,
} from '../../domain/blueprint';
import {
  applyMiddleAnchorsOrder,
  moveMiddleAnchorById,
  partitionAnchors,
} from '../../domain/timelineHelpers';
import {
  HOBBY_CATALOG,
  buildEmpatheticStarterMessage,
  loadPersonalIdentityProfile,
  savePersonalIdentityProfile,
} from '../../domain/userProfile';
import { formatDurationHuman, formatLocalDateKey } from '../../domain/scheduler';
import type { OnboardingDraft, PeakFocus, UserPersona } from '../../domain/types';

import welcomeIllustration from '../../assets/images/onboarding_welcome_hero_1796097770228.webp';
import rhythmIllustration from '../../assets/images/onboarding_rhythm_horizon_1796097772576.webp';
import anchorsIllustration from '../../assets/images/onboarding_anchors_life_1796097772706.webp';
import winsIllustration from '../../assets/images/onboarding_wins_focus_1796097774206.webp';

interface OnboardingScreenProps {
  initialTimezone: string;
  initialDisplayName?: string;
  isSignedIn: boolean;
  signingIn?: boolean;
  authError?: string | null;
  onSaveWithGoogle: (draft: OnboardingDraft) => Promise<boolean>;
  onStartLocally: (draft: OnboardingDraft) => void;
  onSignInExisting: () => Promise<void>;
  onLoadSampleDay: () => Promise<void>;
  onCancelReplay?: () => void;
}

type StepId = 'welcome' | 'about' | 'essentials' | 'tasks';

const STEP_ORDER: StepId[] = ['welcome', 'about', 'essentials', 'tasks'];

const STEP_ILLUSTRATIONS: Record<StepId, { src: string; alt: string }> = {
  welcome: {
    src: welcomeIllustration,
    alt: 'Calm sunlit workspace overlooking rolling lavender hills at sunrise',
  },
  about: {
    src: rhythmIllustration,
    alt: 'Soft sunrise horizon illustrating your personal energy rhythm',
  },
  essentials: {
    src: anchorsIllustration,
    alt: 'Warm everyday anchors for meals, workouts, and evening rest',
  },
  tasks: {
    src: winsIllustration,
    alt: 'Quiet sunlit desk with open planner and warm lamp for focused tasks',
  },
};

const FIELD_OPTIONS: Array<{
  id: UserPersona;
  label: string;
  hint: string;
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'WORKER', label: '9 to 5 Work', hint: 'Meetings & daily work', Icon: Briefcase },
  { id: 'STUDENT', label: 'Student', hint: 'Classes & study blocks', Icon: GraduationCap },
  { id: 'FREELANCER', label: 'Freelancer', hint: 'Client projects & flow', Icon: Laptop },
  { id: 'FOUNDER', label: 'Founder', hint: 'Products & team goals', Icon: Rocket },
  { id: 'ARTIST', label: 'Creative', hint: 'Studio & maker time', Icon: Palette },
  { id: 'CUSTOM', label: 'Personal', hint: 'Home, errands & life', Icon: Home },
];

const PERSONALITY_OPTIONS: Array<{
  id: PeakFocus;
  label: string;
  hint: string;
  wakeMinutes: number;
  sleepMinutes: number;
}> = [
  {
    id: 'MORNING',
    label: 'Early Bird',
    hint: 'Sharpest in the morning',
    wakeMinutes: 420,
    sleepMinutes: 1350,
  },
  {
    id: 'MIDDAY',
    label: 'Steady Daytime',
    hint: 'Best from 9 AM to 5 PM',
    wakeMinutes: 450,
    sleepMinutes: 1380,
  },
  {
    id: 'EVENING',
    label: 'Night Owl',
    hint: 'Stronger afternoon & evening',
    wakeMinutes: 510,
    sleepMinutes: 1425,
  },
];

const DURATION_CHOICES = [15, 30, 60, 120];

function getAnchorIcon(id: string) {
  if (id.includes('wake')) return Sun;
  if (id.includes('breakfast')) return Coffee;
  if (id.includes('workout')) return Dumbbell;
  if (id.includes('lunch') || id.includes('dinner')) return Utensils;
  return Moon;
}

function getShortAnchorLabel(id: string, fallback: string): string {
  if (id.includes('wake')) return 'Wake up';
  if (id.includes('breakfast')) return 'Breakfast';
  if (id.includes('workout')) return 'Workout';
  if (id.includes('lunch')) return 'Lunch';
  if (id.includes('dinner')) return 'Supper';
  if (id.includes('sleep')) return 'Bedtime';
  return fallback;
}

function addDaysToKey(dateKey: string, delta: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d + delta);
  return formatLocalDateKey(dt.getTime());
}

function buildInitialDraft(initialTimezone: string, initialDisplayName?: string): OnboardingDraft {
  const base = createInitialOnboardingDraft(initialTimezone);
  const wakeMinutes = 420; // 7:00 AM
  const sleepMinutes = 1380; // 11:00 PM
  return {
    ...base,
    displayName: initialDisplayName?.trim() || '',
    persona: 'WORKER',
    peakFocus: 'MORNING',
    wakeMinutes,
    sleepMinutes,
    workStartMinutes: 480, // 8:00 AM
    workEndMinutes: 1260, // 9:00 PM
    anchors: buildPersonalEssentialAnchors(wakeMinutes, sleepMinutes, 'MORNING'),
    // User-first: start clean so the user adds what is already on their mind (or taps suggestions)
    tasks: [],
  };
}

export const OnboardingScreen: React.FC<OnboardingScreenProps> = ({
  initialTimezone,
  initialDisplayName,
  isSignedIn,
  signingIn = false,
  authError,
  onSaveWithGoogle,
  onStartLocally,
  onSignInExisting,
  onCancelReplay,
}) => {
  const todayKey = useMemo(() => formatLocalDateKey(Date.now()), []);
  const tomorrowKey = useMemo(() => addDaysToKey(todayKey, 1), [todayKey]);

  const [stepIndex, setStepIndex] = useState(0);
  const [draft, setDraft] = useState<OnboardingDraft>(() =>
    buildInitialDraft(initialTimezone, initialDisplayName)
  );
  const [selectedHobbies, setSelectedHobbies] = useState<string[]>(() => {
    const existing = loadPersonalIdentityProfile();
    return existing.hobbies;
  });

  // Track which anchor IDs had their times manually customized by the user so moving wake/sleep never overwrites them
  const [customAnchorIds, setCustomAnchorIds] = useState<Set<string>>(() => new Set());

  // User-first starter task composer state (with Date + Time + Duration)
  const [customTitle, setCustomTitle] = useState('');
  const [customDateKey, setCustomDateKey] = useState(todayKey);
  const [customStartTime, setCustomStartTime] = useState('09:00');
  const [customDuration, setCustomDuration] = useState(60);

  // Deferred "Sign in to save changes" modal (appears ONLY after user interacts & taps Save)
  const [saveGateOpen, setSaveGateOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const step = STEP_ORDER[stepIndex];
  const heroArt = STEP_ILLUSTRATIONS[step];
  const activePreset = PERSONA_PRESETS[draft.persona] ?? PERSONA_PRESETS.WORKER;

  const rebuildAnchorsPreservingCustom = (
    prevAnchors: OnboardingDraft['anchors'],
    wakeMinutes: number,
    sleepMinutes: number,
    peakFocus: PeakFocus
  ) => {
    const freshMap = new Map(
      buildPersonalEssentialAnchors(wakeMinutes, sleepMinutes, peakFocus).map((a) => [a.id, a])
    );
    // Preserve the user's chosen order across prevAnchors
    return prevAnchors.map((existing) => {
      const fresh = freshMap.get(existing.id);
      if (!fresh || customAnchorIds.has(existing.id)) {
        return { ...existing };
      }
      return { ...fresh, enabled: existing.enabled };
    });
  };

  const handleSelectField = (persona: UserPersona) => {
    setDraft((prev) => ({
      ...prev,
      persona,
    }));
  };

  const handleSelectPersonality = (peakFocus: PeakFocus) => {
    const opt = PERSONALITY_OPTIONS.find((p) => p.id === peakFocus) ?? PERSONALITY_OPTIONS[0];
    setDraft((prev) => ({
      ...prev,
      peakFocus,
      wakeMinutes: opt.wakeMinutes,
      sleepMinutes: opt.sleepMinutes,
      workStartMinutes: Math.max(480, opt.wakeMinutes + 60),
      anchors: rebuildAnchorsPreservingCustom(
        prev.anchors,
        opt.wakeMinutes,
        opt.sleepMinutes,
        peakFocus
      ),
    }));
  };

  const handleChangeWake = (wakeMinutes: number) => {
    setDraft((prev) => ({
      ...prev,
      wakeMinutes,
      workStartMinutes: Math.max(480, Math.min(720, wakeMinutes + 60)),
      anchors: rebuildAnchorsPreservingCustom(
        prev.anchors,
        wakeMinutes,
        prev.sleepMinutes,
        prev.peakFocus
      ),
    }));
  };

  const handleChangeSleep = (sleepMinutes: number) => {
    setDraft((prev) => ({
      ...prev,
      sleepMinutes,
      anchors: rebuildAnchorsPreservingCustom(
        prev.anchors,
        prev.wakeMinutes,
        sleepMinutes,
        prev.peakFocus
      ),
    }));
  };

  const handleToggleAnchor = (anchorId: string) => {
    setDraft((prev) => ({
      ...prev,
      anchors: prev.anchors.map((a) => (a.id === anchorId ? { ...a, enabled: !a.enabled } : a)),
    }));
  };

  const handleChangeAnchorStartTime = (anchorId: string, newStartHHMM: string) => {
    if (!/^\d{2}:\d{2}$/.test(newStartHHMM)) return;
    setCustomAnchorIds((prev) => {
      const next = new Set(prev);
      next.add(anchorId);
      return next;
    });
    const startMin = parseHHMMToMinutes(newStartHHMM);
    setDraft((prev) => ({
      ...prev,
      wakeMinutes: anchorId.includes('wake') ? startMin : prev.wakeMinutes,
      sleepMinutes: anchorId.includes('sleep') ? startMin : prev.sleepMinutes,
      anchors: prev.anchors.map((a) => {
        if (a.id !== anchorId) return a;
        const oldDuration = Math.max(
          20,
          Math.min(120, parseHHMMToMinutes(a.endTime) - parseHHMMToMinutes(a.startTime) || 30)
        );
        const endMin = Math.min(1435, startMin + oldDuration);
        return {
          ...a,
          enabled: true,
          startTime: newStartHHMM,
          endTime: formatMinutesToHHMM(endMin),
        };
      }),
    }));
  };

  const handleReorderMiddleAnchors = (newMiddleOrder: OnboardingDraft['anchors']) => {
    setCustomAnchorIds((prev) => {
      const next = new Set(prev);
      for (const a of newMiddleOrder) next.add(a.id);
      return next;
    });
    setDraft((prev) => ({
      ...prev,
      anchors: applyMiddleAnchorsOrder(prev.anchors, newMiddleOrder, { swapTimeSlots: true }),
    }));
  };

  const handleMoveAnchor = (anchorId: string, direction: 'up' | 'down') => {
    setCustomAnchorIds((prev) => {
      const next = new Set(prev);
      for (const a of draft.anchors) {
        if (!a.id.includes('wake') && !a.id.includes('sleep')) next.add(a.id);
      }
      return next;
    });
    setDraft((prev) => ({
      ...prev,
      anchors: moveMiddleAnchorById(prev.anchors, anchorId, direction, { swapTimeSlots: true }),
    }));
  };

  const handleToggleHobby = (hobby: string) => {
    setSelectedHobbies((prev) =>
      prev.includes(hobby) ? prev.filter((h) => h !== hobby) : [...prev, hobby].slice(0, 6)
    );
  };

  const handleAddCustomTask = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = customTitle.trim();
    if (!clean) return;
    setDraft((prev) => ({
      ...prev,
      tasks: [
        ...prev.tasks,
        {
          id: `custom-${Date.now()}`,
          title: clean,
          estimateMinutes: customDuration,
          priority: prev.tasks.length === 0 ? 'HIGH' : 'MEDIUM',
          scheduledDateKey: customDateKey,
          preferredStartTime: customStartTime || undefined,
        },
      ],
    }));
    setCustomTitle('');
  };

  const handleToggleIdea = (idea: {
    title: string;
    estimateMinutes: number;
    priority: 'HIGH' | 'MEDIUM';
  }) => {
    setDraft((prev) => {
      const exists = prev.tasks.some(
        (t) => t.title.toLowerCase() === idea.title.toLowerCase()
      );
      if (exists) {
        return {
          ...prev,
          tasks: prev.tasks.filter((t) => t.title.toLowerCase() !== idea.title.toLowerCase()),
        };
      }
      if (prev.tasks.length >= 6) return prev;
      return {
        ...prev,
        tasks: [
          ...prev.tasks,
          {
            id: `idea-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            title: idea.title,
            estimateMinutes: idea.estimateMinutes,
            priority: idea.priority,
            scheduledDateKey: todayKey,
          },
        ],
      };
    });
  };

  const handleUpdateTaskField = (
    taskId: string,
    updates: Partial<{
      estimateMinutes: number;
      scheduledDateKey: string;
      preferredStartTime: string | undefined;
    }>
  ) => {
    setDraft((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => (t.id === taskId ? { ...t, ...updates } : t)),
    }));
  };

  const handleRemoveTask = (taskId: string) => {
    setDraft((prev) => ({
      ...prev,
      tasks: prev.tasks.filter((t) => t.id !== taskId),
    }));
  };

  const persistPersonalIdentity = () => {
    const existing = loadPersonalIdentityProfile(draft.persona);
    savePersonalIdentityProfile({
      ...existing,
      careerRole: draft.careerTitle?.trim() || existing.careerRole || activePreset.label,
      hobbies: selectedHobbies.length > 0 ? selectedHobbies : existing.hobbies,
    });
  };

  const buildFinalDraft = (): OnboardingDraft => {
    persistPersonalIdentity();
    const pendingTitle = customTitle.trim();
    const tasksWithPending =
      pendingTitle.length > 0
        ? [
            ...draft.tasks,
            {
              id: `custom-pending-${Date.now()}`,
              title: pendingTitle,
              estimateMinutes: customDuration,
              priority: draft.tasks.length === 0 ? ('HIGH' as const) : ('MEDIUM' as const),
              scheduledDateKey: customDateKey,
              preferredStartTime: customStartTime || undefined,
            },
          ]
        : draft.tasks;

    return {
      ...draft,
      displayName: draft.displayName.trim() || 'Friend',
      careerTitle: draft.careerTitle?.trim() || activePreset.label,
      hobbies: selectedHobbies,
      workStartMinutes: Math.max(480, Math.min(600, draft.workStartMinutes)),
      workEndMinutes: 1260, // 9:00 PM
      bufferMinutes: 10,
      anchors: draft.anchors.filter((a) => a.enabled),
      tasks: tasksWithPending,
    };
  };

  const handlePrimaryFinishClick = () => {
    if (isSignedIn) {
      void handleFinishGoogle();
    } else {
      // Deferred Login Gate: only prompt to sign in AFTER user interacted & is ready to save
      setSaveGateOpen(true);
    }
  };

  const handleFinishLocal = () => {
    setSaveGateOpen(false);
    onStartLocally(buildFinalDraft());
  };

  const handleFinishGoogle = async () => {
    setSubmitting(true);
    try {
      const ok = await onSaveWithGoogle(buildFinalDraft());
      if (ok) {
        setSaveGateOpen(false);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const empatheticMessage = useMemo(
    () =>
      buildEmpatheticStarterMessage({
        displayName: draft.displayName,
        personaLabel: activePreset.label,
        careerRole: draft.careerTitle,
        peakFocus: draft.peakFocus,
        hobbies: selectedHobbies,
      }),
    [draft.displayName, activePreset.label, draft.careerTitle, draft.peakFocus, selectedHobbies]
  );

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-[#F7F6FF] overflow-hidden">
      {/* Scrollable Body with Full-Bleed Edge-to-Edge Vertical Gradient Fade Illustration */}
      <div className="flex-1 min-h-0 overflow-y-auto">
        <div
          className={`relative w-full overflow-hidden bg-[#ECE9FF] shrink-0 transition-all duration-300 ${
            step === 'welcome'
              ? 'h-[210px] sm:h-[250px]'
              : 'h-[112px] sm:h-[136px]'
          }`}
        >
          <AnimatePresence mode="wait">
            <motion.img
              key={step}
              src={heroArt.src}
              alt={heroArt.alt}
              initial={{ opacity: 0, scale: 1.04 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.35, ease: 'easeOut' }}
              className="w-full h-full object-cover object-center select-none"
              draggable={false}
            />
          </AnimatePresence>

          {/* Full-screen vertical gradient fade seamlessly dissolving artwork into #F7F6FF canvas */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'linear-gradient(to bottom, rgba(247,246,255,0.08) 0%, rgba(247,246,255,0.34) 48%, rgba(247,246,255,0.88) 78%, #F7F6FF 100%)',
            }}
          />

          {/* Floating Top Header Controls (No early sign-in wall) */}
          <div className="absolute top-0 inset-x-0 px-4 pt-[max(1rem,env(safe-area-inset-top))] flex items-center justify-between gap-2 z-10">
            {stepIndex > 0 ? (
              <button
                type="button"
                onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
                aria-label="Previous step"
                className="w-10 h-10 rounded-full bg-white/88 backdrop-blur-md border border-white/80 text-[#1A1B2E] flex items-center justify-center shadow-xs hover:bg-white transition cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            ) : (
              <div className="inline-flex items-center gap-2 rounded-full bg-white/88 backdrop-blur-md border border-white/80 px-3 py-1.5 shadow-xs">
                <BrandMark size={20} />
                <span className="text-xs font-extrabold text-[#1A1B2E] tracking-tight">
                  Prioritize
                </span>
              </div>
            )}

            {/* Step Progress Dots */}
            {stepIndex > 0 && (
              <div className="flex items-center gap-1.5" aria-label={`Step ${stepIndex + 1} of 4`}>
                {STEP_ORDER.map((id, idx) => (
                  <span
                    key={id}
                    className={`h-1.5 rounded-full transition-all duration-300 ${
                      idx === stepIndex
                        ? 'w-6 bg-[#5B4BE7]'
                        : idx < stepIndex
                          ? 'w-2.5 bg-[#5B4BE7]/60'
                          : 'w-2 bg-[#5B4BE7]/20'
                    }`}
                  />
                ))}
              </div>
            )}

            {onCancelReplay ? (
              <button
                type="button"
                onClick={onCancelReplay}
                className="min-h-[36px] px-3.5 rounded-full bg-white/88 backdrop-blur-md border border-white/80 text-xs font-extrabold text-[#4332C8] shadow-xs hover:bg-white transition cursor-pointer"
              >
                Close
              </button>
            ) : stepIndex > 0 ? (
              <button
                type="button"
                onClick={handlePrimaryFinishClick}
                className="min-h-[36px] px-3.5 rounded-full bg-white/88 backdrop-blur-md border border-white/80 text-xs font-extrabold text-[#52546E] shadow-xs hover:bg-white transition cursor-pointer"
              >
                Skip
              </button>
            ) : (
              <div className="w-10" aria-hidden="true" />
            )}
          </div>
        </div>

        {/* Content Body Flowing Directly Out of the Faded Artwork */}
        <div className="relative z-10 -mt-9 px-5 pb-6 max-w-xl mx-auto">
          {authError && (
            <div
              role="alert"
              className="mb-4 rounded-2xl bg-[#FDECEC] border border-[#F8BABA] px-3.5 py-2.5 text-xs font-bold text-[#9C2B2B]"
            >
              {authError}
            </div>
          )}

          <AnimatePresence mode="wait">
            {/* STEP 1: WELCOME */}
            {step === 'welcome' && (
              <motion.div
                key="step-welcome"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.22 }}
                className="space-y-4"
              >
                <div className="space-y-2">
                  <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#1A1B2E] leading-[1.12] text-balance">
                    Turn your day into one calm timeline
                  </h1>
                  <p className="text-sm sm:text-base text-[#52546E] leading-relaxed">
                    Protect your meals and sleep, slot your tasks around them, and start each block on time with a focus timer.
                  </p>
                </div>

                <div className="space-y-2.5">
                  <div className="rounded-2xl bg-white border border-[#E8E6F5] p-3.5 flex items-start gap-3">
                    <span className="w-9 h-9 rounded-xl bg-[#ECE9FF] text-[#4332C8] flex items-center justify-center shrink-0">
                      <CalendarDays className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-extrabold text-[#1A1B2E]">
                        Built around your real rhythm
                      </div>
                      <p className="text-xs text-[#6A6C89] mt-0.5 leading-relaxed">
                        Set your wake and sleep hours, keep or skip meals, and never double-book yourself.
                      </p>
                    </div>
                  </div>

                  <div className="rounded-2xl bg-white border border-[#E8E6F5] p-3.5 flex items-start gap-3">
                    <span className="w-9 h-9 rounded-xl bg-[#FFF4D6] text-[#9E5B08] flex items-center justify-center shrink-0">
                      <Bell className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-extrabold text-[#1A1B2E]">
                        Reminders &amp; one-tap focus timer
                      </div>
                      <p className="text-xs text-[#6A6C89] mt-0.5 leading-relaxed">
                        Get nudged when a block starts, stay locked in, and rebalance smoothly if plans slip.
                      </p>
                    </div>
                  </div>
                </div>
              </motion.div>
            )}

            {/* STEP 2: ABOUT YOU (NAME, FIELD, PERSONALITY & HOBBIES) */}
            {step === 'about' && (
              <motion.div
                key="step-about"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.22 }}
                className="space-y-5"
              >
                <div className="space-y-1.5">
                  <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#1A1B2E] leading-tight text-balance">
                    Let&apos;s get to know you
                  </h1>
                  <p className="text-sm text-[#52546E]">
                    Personalize your workspace so your dashboard and timeline feel like yours.
                  </p>
                </div>

                {/* First name */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="onboarding-name"
                    className="block text-xs font-extrabold text-[#1A1B2E]"
                  >
                    What should Prioritize call you?
                  </label>
                  <input
                    id="onboarding-name"
                    type="text"
                    value={draft.displayName}
                    onChange={(e) => setDraft((p) => ({ ...p, displayName: e.target.value }))}
                    placeholder="Your first name (e.g., Alex)"
                    className="w-full min-h-[48px] rounded-2xl bg-white border border-[#E5E2F5] focus:border-[#5B4BE7] px-4 text-sm font-semibold text-[#1A1B2E] outline-none transition"
                  />
                </div>

                {/* Career / Field */}
                <div className="space-y-2">
                  <div className="text-xs font-extrabold text-[#1A1B2E]">
                    What best describes your career or focus?
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {FIELD_OPTIONS.map(({ id, label, hint, Icon }) => {
                      const active = draft.persona === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => handleSelectField(id)}
                          aria-pressed={active}
                          className={`rounded-2xl p-3 text-left border-2 transition cursor-pointer ${
                            active
                              ? 'bg-[#F4F1FF] border-[#5B4BE7] shadow-2xs'
                              : 'bg-white border-transparent hover:border-[#DCD6FA]'
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <span
                              className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                                active
                                  ? 'bg-[#5B4BE7] text-white'
                                  : 'bg-[#F3F1FC] text-[#5B4BE7]'
                              }`}
                            >
                              <Icon className="w-3.5 h-3.5" />
                            </span>
                            <span className="text-xs font-extrabold text-[#1A1B2E] truncate">
                              {label}
                            </span>
                          </div>
                          <p className="text-[11px] text-[#6A6C89] mt-1.5 leading-snug">
                            {hint}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Energy Personality */}
                <div className="space-y-2">
                  <div className="text-xs font-extrabold text-[#1A1B2E]">
                    When is your energy naturally highest?
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {PERSONALITY_OPTIONS.map((opt) => {
                      const active = draft.peakFocus === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => handleSelectPersonality(opt.id)}
                          aria-pressed={active}
                          className={`rounded-2xl px-2.5 py-3 text-center border-2 transition cursor-pointer ${
                            active
                              ? 'bg-[#FFF5D9] border-[#FBC94A] text-[#1A1B2E]'
                              : 'bg-white border-transparent text-[#52546E] hover:border-[#E2DCF8]'
                          }`}
                        >
                          <div className="text-xs font-extrabold leading-tight">{opt.label}</div>
                          <div className="text-[10px] text-[#6A6C89] mt-1 leading-tight">
                            {opt.hint}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Hobbies & Personal Interests */}
                <div className="space-y-2">
                  <div className="text-xs font-extrabold text-[#1A1B2E] inline-flex items-center gap-1.5">
                    <Heart className="w-3.5 h-3.5 text-[#E04F6D]" />
                    <span>Pick a couple hobbies or likes (optional)</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {HOBBY_CATALOG.slice(0, 8).map((hobby) => {
                      const active = selectedHobbies.includes(hobby);
                      return (
                        <button
                          key={hobby}
                          type="button"
                          onClick={() => handleToggleHobby(hobby)}
                          aria-pressed={active}
                          className={`min-h-[34px] px-3 rounded-xl text-xs font-extrabold border transition cursor-pointer ${
                            active
                              ? 'bg-[#5B4BE7] border-[#5B4BE7] text-white'
                              : 'bg-white border-[#E6E2F8] text-[#52546E] hover:border-[#C5BDF5]'
                          }`}
                        >
                          {hobby}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </motion.div>
            )}

            {/* STEP 3: INTERACTIVE DAY & NIGHT SLIDER + CUSTOMIZABLE MEALS/ESSENTIALS */}
            {step === 'essentials' && (
              <motion.div
                key="step-essentials"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.22 }}
                className="space-y-4"
              >
                <div className="space-y-1">
                  <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#1A1B2E] leading-tight text-balance">
                    Your day &amp; night rhythm
                  </h1>
                  <p className="text-sm text-[#52546E]">
                    Drag the Sun and Moon to set your wake and sleep window, then customize or skip
                    any meal or routine below.
                  </p>
                </div>

                {/* Interactive 24-Hour Day & Night Circular Slider */}
                <SleepDayNightSlider
                  wakeMinutes={draft.wakeMinutes}
                  sleepMinutes={draft.sleepMinutes}
                  onChangeWake={handleChangeWake}
                  onChangeSleep={handleChangeSleep}
                />

                {/* Customizable & Reorderable Meals & Core Habits (12-Hour Local Time) */}
                {(() => {
                  const { leading, middle, trailing } = partitionAnchors(draft.anchors);

                  const renderBoundaryAnchor = (
                    anchor: OnboardingDraft['anchors'][number],
                    pinLabel: string
                  ) => {
                    const AnchorIcon = getAnchorIcon(anchor.id);
                    const shortLabel = getShortAnchorLabel(anchor.id, anchor.title);
                    const displayTime = formatMinutesTo12h(parseHHMMToMinutes(anchor.startTime));
                    return (
                      <div
                        key={anchor.id}
                        data-testid={`anchor-row-${anchor.id}`}
                        className={`rounded-2xl px-3 py-2.5 border-2 flex items-center justify-between gap-2 transition ${
                          anchor.enabled
                            ? 'bg-[#F8F6FF] border-[#DFD8FA] shadow-2xs'
                            : 'bg-[#F3F2FA] border-transparent opacity-65'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => handleToggleAnchor(anchor.id)}
                          aria-pressed={anchor.enabled}
                          aria-label={`${anchor.enabled ? 'Skip' : 'Include'} ${shortLabel}`}
                          className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <span
                            className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 transition ${
                              anchor.enabled
                                ? 'bg-[#5B4BE7] text-white'
                                : 'bg-white border border-[#CFC9F4] text-transparent'
                            }`}
                          >
                            <Check className="w-3.5 h-3.5" strokeWidth={3} />
                          </span>
                          <AnchorIcon className="w-4 h-4 text-[#5B4BE7] shrink-0" />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="text-xs font-extrabold text-[#1A1B2E] truncate">
                                {shortLabel}
                              </span>
                              <span className="text-[10px] font-bold text-[#6E63D9] shrink-0 whitespace-nowrap">
                                {pinLabel}
                              </span>
                            </div>
                            <div className="text-[11px] font-semibold text-[#6A6C89] tabular-nums truncate">
                              {anchor.enabled ? displayTime : 'Skipped'}
                            </div>
                          </div>
                        </button>

                        {anchor.enabled && (
                          <TimePicker12h
                            value={anchor.startTime}
                            onChange={(nextHHMM) =>
                              handleChangeAnchorStartTime(anchor.id, nextHHMM)
                            }
                            ariaLabelPrefix={shortLabel}
                            compact
                          />
                        )}
                      </div>
                    );
                  };

                  return (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="text-xs font-extrabold text-[#1A1B2E]">
                          Meals &amp; daily moments
                        </div>
                        <span className="text-[11px] font-semibold text-[#6A6C89]">
                          Drag or tap arrows to reorder · Local 12h time
                        </span>
                      </div>

                      <div className="space-y-2" data-testid="onboarding-anchors-list">
                        {leading.map((anchor) => renderBoundaryAnchor(anchor, 'Start'))}

                        <Reorder.Group
                          axis="y"
                          values={middle}
                          onReorder={handleReorderMiddleAnchors}
                          className="space-y-2"
                        >
                          {middle.map((anchor, mIdx) => {
                            const AnchorIcon = getAnchorIcon(anchor.id);
                            const shortLabel = getShortAnchorLabel(anchor.id, anchor.title);
                            const displayTime = formatMinutesTo12h(
                              parseHHMMToMinutes(anchor.startTime)
                            );
                            return (
                              <Reorder.Item
                                key={anchor.id}
                                value={anchor}
                                data-testid={`anchor-row-${anchor.id}`}
                                className={`rounded-2xl px-2.5 py-2.5 border-2 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 transition list-none ${
                                  anchor.enabled
                                    ? 'bg-white border-[#E5E0FA] shadow-2xs'
                                    : 'bg-[#F3F2FA] border-transparent opacity-65'
                                }`}
                              >
                                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                                  <span
                                    aria-hidden="true"
                                    className="text-[#9E9AC8] cursor-grab active:cursor-grabbing shrink-0 touch-none px-0.5"
                                    title="Drag to reorder"
                                  >
                                    <GripVertical className="w-4 h-4" />
                                  </span>

                                  <div className="flex flex-col gap-0.5 shrink-0">
                                    <button
                                      type="button"
                                      disabled={mIdx === 0}
                                      onClick={() => handleMoveAnchor(anchor.id, 'up')}
                                      aria-label={`Move ${shortLabel} earlier`}
                                      className="w-5 h-5 rounded-md bg-[#F4F1FF] hover:bg-[#E4DFFA] disabled:opacity-30 text-[#4332C8] flex items-center justify-center transition cursor-pointer"
                                    >
                                      <ArrowUp className="w-3 h-3" />
                                    </button>
                                    <button
                                      type="button"
                                      disabled={mIdx === middle.length - 1}
                                      onClick={() => handleMoveAnchor(anchor.id, 'down')}
                                      aria-label={`Move ${shortLabel} later`}
                                      className="w-5 h-5 rounded-md bg-[#F4F1FF] hover:bg-[#E4DFFA] disabled:opacity-30 text-[#4332C8] flex items-center justify-center transition cursor-pointer"
                                    >
                                      <ArrowDown className="w-3 h-3" />
                                    </button>
                                  </div>

                                  <button
                                    type="button"
                                    onClick={() => handleToggleAnchor(anchor.id)}
                                    aria-pressed={anchor.enabled}
                                    aria-label={`${anchor.enabled ? 'Skip' : 'Include'} ${shortLabel}`}
                                    className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer pl-0.5"
                                  >
                                    <span
                                      className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 transition ${
                                        anchor.enabled
                                          ? 'bg-[#5B4BE7] text-white'
                                          : 'bg-white border border-[#CFC9F4] text-transparent'
                                      }`}
                                    >
                                      <Check className="w-3 h-3" strokeWidth={3} />
                                    </span>
                                    <AnchorIcon className="w-3.5 h-3.5 text-[#5B4BE7] shrink-0" />
                                    <div className="min-w-0">
                                      <div className="text-xs font-extrabold text-[#1A1B2E] truncate">
                                        {shortLabel}
                                      </div>
                                      <div className="text-[11px] font-semibold text-[#6A6C89] tabular-nums">
                                        {anchor.enabled ? displayTime : 'Skipped'}
                                      </div>
                                    </div>
                                  </button>
                                </div>

                                {anchor.enabled && (
                                  <TimePicker12h
                                    value={anchor.startTime}
                                    onChange={(nextHHMM) =>
                                      handleChangeAnchorStartTime(anchor.id, nextHHMM)
                                    }
                                    ariaLabelPrefix={shortLabel}
                                    compact
                                  />
                                )}
                              </Reorder.Item>
                            );
                          })}
                        </Reorder.Group>

                        {trailing.map((anchor) => renderBoundaryAnchor(anchor, 'End'))}
                      </div>
                    </div>
                  );
                })()}
              </motion.div>
            )}

            {/* STEP 4: USER-FIRST STARTER TASK WITH DATE, TIME & DURATION + PERSONALIZED RECOMMENDATIONS */}
            {step === 'tasks' && (
              <motion.div
                key="step-tasks"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.22 }}
                className="space-y-4"
              >
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#5B4BE7]">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Personalized for {activePreset.label}</span>
                  </div>
                  <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#1A1B2E] leading-tight text-balance">
                    What is on your mind first?
                  </h1>
                  <p className="text-sm text-[#52546E] leading-relaxed">{empatheticMessage}</p>
                </div>

                {/* User-First Task Composer (Title + Date + Start Time + Duration) */}
                <form
                  onSubmit={handleAddCustomTask}
                  className="rounded-[24px] bg-white border border-[#E4DFF8] p-4 space-y-3 shadow-2xs"
                >
                  <div className="space-y-1.5">
                    <label
                      htmlFor="starter-task-input"
                      className="block text-xs font-extrabold text-[#1A1B2E]"
                    >
                      Add your own task
                    </label>
                    <input
                      id="starter-task-input"
                      type="text"
                      value={customTitle}
                      onChange={(e) => setCustomTitle(e.target.value)}
                      placeholder="e.g., Finish client deck, Study chapter 4..."
                      className="w-full min-h-[44px] rounded-xl bg-[#F7F6FF] border border-[#E5E2F5] focus:border-[#5B4BE7] focus:bg-white px-3.5 text-sm font-semibold text-[#1A1B2E] outline-none transition"
                    />
                  </div>

                  {/* Date & Start Time Row */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <span className="block text-[11px] font-bold text-[#6A6C89]">Date</span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setCustomDateKey(todayKey)}
                          className={`min-h-[34px] px-2.5 rounded-lg text-[11px] font-extrabold transition cursor-pointer ${
                            customDateKey === todayKey
                              ? 'bg-[#5B4BE7] text-white'
                              : 'bg-[#F4F3FB] text-[#52546E]'
                          }`}
                        >
                          Today
                        </button>
                        <button
                          type="button"
                          onClick={() => setCustomDateKey(tomorrowKey)}
                          className={`min-h-[34px] px-2.5 rounded-lg text-[11px] font-extrabold transition cursor-pointer ${
                            customDateKey === tomorrowKey
                              ? 'bg-[#5B4BE7] text-white'
                              : 'bg-[#F4F3FB] text-[#52546E]'
                          }`}
                        >
                          Tomorrow
                        </button>
                      </div>
                      <input
                        type="date"
                        aria-label="Starter task date"
                        value={customDateKey}
                        onChange={(e) => e.target.value && setCustomDateKey(e.target.value)}
                        className="w-full min-h-[34px] rounded-lg bg-[#F7F6FF] border border-[#E6E2F8] px-2.5 text-[11px] font-bold text-[#1A1B2E] tabular-nums outline-none"
                      />
                    </div>

                    <div className="space-y-1">
                      <span className="block text-[11px] font-bold text-[#6A6C89]">
                        Start time (12h)
                      </span>
                      <TimePicker12h
                        value={customStartTime}
                        onChange={(nextHHMM) => setCustomStartTime(nextHHMM)}
                        ariaLabelPrefix="Starter task start time"
                      />
                      <span className="block text-[10px] font-semibold text-[#7A7C98]">
                        {customStartTime
                          ? `Alarm set for ${formatMinutesTo12h(parseHHMMToMinutes(customStartTime))}`
                          : 'Flexible slot'}
                      </span>
                    </div>
                  </div>

                  {/* Duration + Add CTA */}
                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <div className="flex items-center gap-1 flex-wrap">
                      {DURATION_CHOICES.map((mins) => {
                        const active = customDuration === mins;
                        return (
                          <button
                            key={mins}
                            type="button"
                            onClick={() => setCustomDuration(mins)}
                            className={`min-h-[32px] px-2.5 rounded-lg text-[11px] font-extrabold tabular-nums transition cursor-pointer ${
                              active
                                ? 'bg-[#FFF3D1] border border-[#FBC94A] text-[#9E5B08]'
                                : 'bg-[#F4F3FB] text-[#52546E] hover:bg-[#EAE7FB]'
                            }`}
                          >
                            {formatDurationHuman(mins)}
                          </button>
                        );
                      })}
                    </div>

                    <button
                      type="submit"
                      disabled={!customTitle.trim()}
                      className="min-h-[36px] px-3.5 rounded-xl bg-[#5B4BE7] hover:bg-[#4938D6] disabled:opacity-45 text-white text-xs font-extrabold inline-flex items-center gap-1 shrink-0 transition cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Task</span>
                    </button>
                  </div>
                </form>

                {/* User's Added Tasks List */}
                {draft.tasks.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-xs font-extrabold text-[#1A1B2E]">
                      In your plan ({draft.tasks.length})
                    </div>
                    {draft.tasks.map((task, idx) => (
                      <div
                        key={task.id}
                        className="rounded-2xl bg-white border border-[#E4DFF8] p-3 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="w-6 h-6 rounded-lg bg-[#FBC94A] text-[#1A1B2E] text-xs font-extrabold flex items-center justify-center shrink-0">
                              {idx + 1}
                            </span>
                            <div className="min-w-0">
                              <div className="text-sm font-extrabold text-[#1A1B2E] truncate">
                                {task.title}
                              </div>
                              <div className="text-[11px] font-semibold text-[#5B4BE7] tabular-nums">
                                {task.scheduledDateKey === tomorrowKey
                                  ? 'Tomorrow'
                                  : task.scheduledDateKey && task.scheduledDateKey !== todayKey
                                    ? task.scheduledDateKey
                                    : 'Today'}{' '}
                                ·{' '}
                                {task.preferredStartTime
                                  ? formatMinutesTo12h(parseHHMMToMinutes(task.preferredStartTime))
                                  : 'Auto-placed'}{' '}
                                · {formatDurationHuman(task.estimateMinutes)}
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemoveTask(task.id)}
                            aria-label={`Remove ${task.title}`}
                            className="w-8 h-8 rounded-full text-[#8B8DA8] hover:text-[#C63636] hover:bg-[#FDECEC] flex items-center justify-center shrink-0 transition cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {/* Inline Quick Edit of Start Time & Duration */}
                        <div className="flex items-center justify-between gap-2 pt-0.5 flex-wrap">
                          <div className="flex items-center gap-1">
                            {DURATION_CHOICES.map((mins) => (
                              <button
                                key={mins}
                                type="button"
                                onClick={() =>
                                  handleUpdateTaskField(task.id, { estimateMinutes: mins })
                                }
                                className={`min-h-[28px] px-2 rounded-lg text-[11px] font-bold tabular-nums transition cursor-pointer ${
                                  task.estimateMinutes === mins
                                    ? 'bg-[#5B4BE7] text-white'
                                    : 'bg-[#F4F3FB] text-[#52546E]'
                                }`}
                              >
                                {formatDurationHuman(mins)}
                              </button>
                            ))}
                          </div>
                          <TimePicker12h
                            value={task.preferredStartTime || '09:00'}
                            onChange={(nextHHMM) =>
                              handleUpdateTaskField(task.id, {
                                preferredStartTime: nextHHMM,
                              })
                            }
                            ariaLabelPrefix={`Start time for ${task.title}`}
                            compact
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Optional Personalized Recommendations */}
                <div className="space-y-2">
                  <div className="text-xs font-extrabold text-[#6A6C89]">
                    Need inspiration? Optional ideas for {activePreset.label}
                  </div>
                  <div className="space-y-1.5">
                    {activePreset.starterTaskIdeas.map((idea) => {
                      const picked = draft.tasks.some(
                        (t) => t.title.toLowerCase() === idea.title.toLowerCase()
                      );
                      return (
                        <button
                          key={idea.title}
                          type="button"
                          onClick={() => handleToggleIdea(idea)}
                          className={`w-full min-h-[46px] px-3.5 py-2.5 rounded-2xl border flex items-center justify-between gap-3 text-left transition cursor-pointer ${
                            picked
                              ? 'bg-[#F4F1FF] border-[#5B4BE7]'
                              : 'bg-white border-[#ECE9FA] hover:border-[#CFC8FA]'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-extrabold text-[#1A1B2E] truncate">
                              {idea.title}
                            </div>
                            <div className="text-[11px] font-semibold text-[#6A6C89]">
                              {formatDurationHuman(idea.estimateMinutes)}
                            </div>
                          </div>
                          <span
                            className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${
                              picked
                                ? 'bg-[#5B4BE7] text-white'
                                : 'bg-[#F2F0FB] text-[#6A6C89]'
                            }`}
                          >
                            {picked ? (
                              <Check className="w-3.5 h-3.5" strokeWidth={3} />
                            ) : (
                              <Plus className="w-3.5 h-3.5" />
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Sticky Bottom Thumb-Zone Primary Action Bar */}
      <div className="shrink-0 px-5 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] bg-linear-to-t from-[#F7F6FF] via-[#F7F6FF] to-[#F7F6FF]/85">
        <div className="max-w-xl mx-auto space-y-2">
          {stepIndex < STEP_ORDER.length - 1 ? (
            <button
              type="button"
              onClick={() => setStepIndex((i) => Math.min(STEP_ORDER.length - 1, i + 1))}
              className="w-full min-h-[52px] rounded-2xl bg-[#5B4BE7] hover:bg-[#4B3CD6] active:scale-[0.98] text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-lg shadow-[#5B4BE7]/25 transition cursor-pointer"
            >
              <span>{step === 'welcome' ? 'Get Started' : 'Continue'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              disabled={submitting || signingIn}
              onClick={handlePrimaryFinishClick}
              className="w-full min-h-[52px] rounded-2xl bg-[#5B4BE7] hover:bg-[#4B3CD6] active:scale-[0.98] disabled:opacity-60 text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-lg shadow-[#5B4BE7]/25 transition cursor-pointer"
            >
              <span>{submitting ? 'Saving Your Day...' : 'Save My Day Plan'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}

          {step === 'welcome' && !isSignedIn && !onCancelReplay && (
            <button
              type="button"
              disabled={signingIn}
              onClick={() => void onSignInExisting()}
              className="w-full py-1 text-center text-xs font-bold text-[#5B4BE7] hover:underline cursor-pointer"
            >
              {signingIn ? 'Signing in...' : 'Already have an account? Sign in with Google'}
            </button>
          )}
        </div>
      </div>

      {/* Deferred Login Gate: Shown ONLY when it is time to save the user's custom plan */}
      <BottomSheet
        open={saveGateOpen}
        onClose={() => setSaveGateOpen(false)}
        title="Sign in to save your plan"
        subtitle="Sign in with Google to save your timeline, alarms, and progress."
      >
        <div className="space-y-3">
          {authError && (
            <div
              role="alert"
              className="rounded-2xl bg-[#FDECEC] border border-[#F8BABA] px-3.5 py-2.5 text-xs font-bold text-[#9C2B2B]"
            >
              {authError}
            </div>
          )}

          <div className="rounded-2xl bg-[#F6F4FF] border border-[#E4DFFA] p-3.5 flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-[#5B4BE7] shrink-0 mt-0.5" />
            <div className="text-xs text-[#52546E] leading-relaxed">
              Your schedule, reminders, and daily rhythm stay private and synced across your
              devices whenever you sign in.
            </div>
          </div>

          <button
            type="button"
            disabled={submitting || signingIn}
            onClick={() => void handleFinishGoogle()}
            className="w-full min-h-[50px] rounded-2xl bg-[#5B4BE7] hover:bg-[#4938D6] disabled:opacity-60 text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-md shadow-[#5B4BE7]/25 transition cursor-pointer"
          >
            <span>{submitting || signingIn ? 'Signing in & Saving...' : 'Continue with Google'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>

          <button
            type="button"
            disabled={submitting || signingIn}
            onClick={handleFinishLocal}
            className="w-full min-h-[44px] rounded-2xl bg-[#F4F3FB] hover:bg-[#EAE7F8] text-[#52546E] text-xs font-extrabold transition cursor-pointer"
          >
            Continue on this device only
          </button>
        </div>
      </BottomSheet>
    </div>
  );
};
