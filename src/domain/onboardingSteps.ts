import type { OnboardingDraft, OnboardingTaskDraft, PeakFocus, PrimaryGoal } from './types';

export type OnboardingStepId =
  | 'welcome'
  | 'identity'
  | 'mirror'
  | 'rhythm'
  | 'boundaries'
  | 'focus'
  | 'celebrate';

export const ONBOARDING_STEPS: readonly OnboardingStepId[] = [
  'welcome',
  'identity',
  'mirror',
  'rhythm',
  'boundaries',
  'focus',
  'celebrate',
] as const;

export const ONBOARDING_STEP_LABELS: readonly string[] = [
  'Welcome to Prioritize',
  'Your Name & Mind Style',
  'What Feels Heaviest',
  'Your Active Rhythm',
  'Meals & Recharge',
  "Today's Priority",
  'Your Calm Day',
] as const;

export type PsychologyStyleId = 'deep_first' | 'gentle_pace' | 'rhythm_guard';

export interface PsychologyStyleOption {
  id: PsychologyStyleId;
  label: string;
  description: string;
  primaryGoal: PrimaryGoal;
  bufferMinutes: number;
  motto: string;
}

/**
 * Lightweight psychological work-style choices so Prioritize silently tunes
 * breathing room, task pacing, and Charlie Blue's coaching behind the scenes.
 */
export const PSYCHOLOGY_STYLE_OPTIONS: readonly PsychologyStyleOption[] = [
  {
    id: 'deep_first',
    label: 'One big thing first',
    description: 'Tackle my most important task while energy is fresh',
    primaryGoal: 'DEEP_FOCUS',
    bufferMinutes: 15,
    motto: 'Protect deep focus first, let the rest flow calmly.',
  },
  {
    id: 'gentle_pace',
    label: 'Gentle steady pace',
    description: 'Build momentum with breathing room so I never burn out',
    primaryGoal: 'CALM_CONTROL',
    bufferMinutes: 20,
    motto: 'Steady progress beats burnout every single day.',
  },
  {
    id: 'rhythm_guard',
    label: 'Clear rhythm & guardrails',
    description: 'Keep meals, habits, and focus windows automatically balanced',
    primaryGoal: 'BUILD_ROUTINE',
    bufferMinutes: 15,
    motto: 'A calm daily rhythm makes consistency effortless.',
  },
] as const;

export function applyPsychologyStyleToDraft(
  draft: OnboardingDraft,
  styleId: PsychologyStyleId
): OnboardingDraft {
  const opt =
    PSYCHOLOGY_STYLE_OPTIONS.find((item) => item.id === styleId) ??
    PSYCHOLOGY_STYLE_OPTIONS[1];
  return {
    ...draft,
    primaryGoal: opt.primaryGoal,
    motto: opt.motto,
  };
}

export function extractFirstName(rawName: string | null | undefined): string {
  const cleaned = (rawName ?? '').trim().replace(/\s+/g, ' ');
  if (!cleaned) return '';
  const first = cleaned.split(' ')[0] ?? '';
  if (first.toLowerCase() === 'friend') return '';
  return first.slice(0, 30);
}

export type EnergyRhythmId = 'morning' | 'daytime' | 'night';

export interface EnergyRhythmOption {
  id: EnergyRhythmId;
  label: string;
  description: string;
  windowLabel: string;
  wakeMinutes: number;
  sleepMinutes: number;
  peakFocus: PeakFocus;
}

/**
 * Three crystal-clear energy rhythm choices replacing dense multi-preset grids.
 * Users can optionally expand exact Wake Up / Wind Down times via progressive disclosure.
 */
export const ENERGY_RHYTHM_OPTIONS: readonly EnergyRhythmOption[] = [
  {
    id: 'morning',
    label: 'Morning person',
    description: 'Sharpest early in the day',
    windowLabel: '6:30 AM – 10:00 PM',
    wakeMinutes: 390, // 06:30
    sleepMinutes: 1320, // 22:00
    peakFocus: 'MORNING',
  },
  {
    id: 'daytime',
    label: 'Regular daytime',
    description: 'Steady rhythm through the day',
    windowLabel: '7:30 AM – 10:30 PM',
    wakeMinutes: 450, // 07:30
    sleepMinutes: 1350, // 22:30
    peakFocus: 'MORNING',
  },
  {
    id: 'night',
    label: 'Night owl',
    description: 'Best focus later in the day',
    windowLabel: '9:00 AM – 12:30 AM',
    wakeMinutes: 540, // 09:00
    sleepMinutes: 30, // 00:30 next day
    peakFocus: 'EVENING',
  },
] as const;

export function getOnboardingStepIndex(step: OnboardingStepId): number {
  const idx = ONBOARDING_STEPS.indexOf(step);
  return idx >= 0 ? idx : 0;
}

export function getOnboardingProgressPercent(step: OnboardingStepId): number {
  const idx = getOnboardingStepIndex(step);
  return Math.round(((idx + 1) / ONBOARDING_STEPS.length) * 100);
}

export function detectMatchingEnergyRhythm(
  wakeMinutes: number,
  sleepMinutes: number
): EnergyRhythmId | null {
  const match = ENERGY_RHYTHM_OPTIONS.find(
    (opt) => opt.wakeMinutes === wakeMinutes && opt.sleepMinutes === sleepMinutes
  );
  return match ? match.id : null;
}

export function addOnboardingTask(
  tasks: readonly OnboardingTaskDraft[],
  title: string,
  estimateMinutes: number,
  id: string
): OnboardingTaskDraft[] {
  const cleaned = title.trim();
  if (!cleaned) return [...tasks];
  if (tasks.length >= 6) return [...tasks];
  const safeDuration = Math.max(15, Math.min(180, Math.round(estimateMinutes)));
  return [
    ...tasks,
    {
      id,
      title: cleaned,
      estimateMinutes: safeDuration,
      priority: tasks.length === 0 ? 'HIGH' : 'MEDIUM',
    },
  ];
}

export function updateOnboardingTask(
  tasks: readonly OnboardingTaskDraft[],
  taskId: string,
  updates: { title?: string; estimateMinutes?: number }
): OnboardingTaskDraft[] {
  return tasks.map((task) => {
    if (task.id !== taskId) return task;
    const nextTitle = updates.title !== undefined ? updates.title.trim() : task.title;
    const nextDuration =
      updates.estimateMinutes !== undefined
        ? Math.max(15, Math.min(180, Math.round(updates.estimateMinutes)))
        : task.estimateMinutes;
    return {
      ...task,
      title: nextTitle || task.title,
      estimateMinutes: nextDuration,
    };
  });
}

export function removeOnboardingTask(
  tasks: readonly OnboardingTaskDraft[],
  taskId: string
): OnboardingTaskDraft[] {
  return tasks
    .filter((task) => task.id !== taskId)
    .map((task, idx) => ({
      ...task,
      priority: idx === 0 ? 'HIGH' : task.priority,
    }));
}
