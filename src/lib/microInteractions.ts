import type { PeakFocus, PrimaryGoal, StressLevel } from '../domain/types';

export const SPRING_SNAPPY = {
  type: 'spring' as const,
  stiffness: 480,
  damping: 32,
  mass: 0.85,
};

export const SPRING_GENTLE = {
  type: 'spring' as const,
  stiffness: 320,
  damping: 28,
  mass: 0.95,
};

export const SPRING_BOUNCE = {
  type: 'spring' as const,
  stiffness: 520,
  damping: 22,
  mass: 0.75,
};

export const EASE_PREMIUM = [0.22, 1, 0.36, 1] as const;

export type HapticKind = 'tap' | 'select' | 'success' | 'swipe' | 'dizzy';

const HAPTIC_PATTERNS: Record<HapticKind, number | number[]> = {
  tap: 8,
  select: 12,
  swipe: 14,
  success: [10, 40, 16],
  dizzy: [12, 30, 12, 30, 16],
};

/**
 * Triggers a crisp, subtle haptic tap when supported AND only after user activation
 * so browsers never log vibrate intervention warnings.
 */
export function triggerHaptic(kind: HapticKind = 'tap'): boolean {
  if (typeof navigator === 'undefined') return false;
  const nav = navigator as Navigator & {
    userActivation?: { hasBeenActive?: boolean };
  };
  if (typeof nav.vibrate !== 'function') return false;
  if (nav.userActivation && !nav.userActivation.hasBeenActive) return false;
  try {
    return Boolean(nav.vibrate(HAPTIC_PATTERNS[kind]));
  } catch {
    return false;
  }
}

export type SwipeIntent = 'COMPLETE' | 'FOCUS' | 'CANCEL';

/**
 * Classifies horizontal swipe gestures on timeline rows into deliberate
 * right-swipe (Done), left-swipe (Start Focus), or safe snap-back cancel.
 */
export function evaluateSwipeIntent(
  offsetX: number,
  velocityX: number,
  options?: { canComplete?: boolean; canFocus?: boolean }
): SwipeIntent {
  const canComplete = options?.canComplete !== false;
  const canFocus = options?.canFocus !== false;

  if (canComplete && (offsetX >= 68 || (offsetX >= 42 && velocityX >= 340))) {
    return 'COMPLETE';
  }
  if (canFocus && (offsetX <= -68 || (offsetX <= -42 && velocityX <= -340))) {
    return 'FOCUS';
  }
  return 'CANCEL';
}

export type PainPointId = 'overloaded' | 'drift' | 'derail' | 'discipline';

export interface OnboardingPainPoint {
  id: PainPointId;
  label: string;
  hint: string;
  primaryGoal: PrimaryGoal;
  stressLevel: StressLevel;
  mirrorHeadline: string;
  mirrorBody: string;
  previewBadge: string;
}

export const ONBOARDING_PAIN_POINTS: readonly OnboardingPainPoint[] = [
  {
    id: 'overloaded',
    label: 'My to-do list outgrows my day',
    hint: 'Too many tasks, not enough calm space',
    primaryGoal: 'CALM_CONTROL',
    stressLevel: 'OVERWHELMED',
    mirrorHeadline: "You don't need more willpower.",
    mirrorBody:
      'You need one honest timeline that fits inside your real waking hours without guilt.',
    previewBadge: 'Fits your real capacity',
  },
  {
    id: 'drift',
    label: 'I forget to start on time',
    hint: 'Hours slip away before I dive in',
    primaryGoal: 'DEEP_FOCUS',
    stressLevel: 'BUSY',
    mirrorHeadline: 'Starting is the hardest 10 seconds.',
    mirrorBody:
      'Prioritize nudges you right on time with a gentle chime, a 10-minute grace window, and one-tap focus.',
    previewBadge: 'Gentle start cues',
  },
  {
    id: 'derail',
    label: 'One delay ruins my whole schedule',
    hint: 'When plans shift, the rest of the day unravels',
    primaryGoal: 'WORK_LIFE',
    stressLevel: 'OVERWHELMED',
    mirrorHeadline: 'Real life bends — your plan should too.',
    mirrorBody:
      'When something runs long, Prioritize shifts the rest of your day smoothly with zero red-X shame.',
    previewBadge: 'Guilt-free rebalancing',
  },
  {
    id: 'discipline',
    label: 'I want daily craft & discipline',
    hint: 'Protect practice, fitness, and personal goals',
    primaryGoal: 'BUILD_ROUTINE',
    stressLevel: 'CALM',
    mirrorHeadline: 'Consistency beats occasional sprints.',
    mirrorBody:
      'We lock in your meals, sleep, and daily craft blocks first so momentum compounds every single day.',
    previewBadge: 'Daily rhythm locked',
  },
] as const;

export function getPainPointById(id: PainPointId): OnboardingPainPoint {
  return (
    ONBOARDING_PAIN_POINTS.find((item) => item.id === id) ?? ONBOARDING_PAIN_POINTS[0]
  );
}

export function buildOnboardingAssemblySteps(params: {
  displayName?: string;
  wakeLabel: string;
  sleepLabel: string;
  enabledAnchorCount: number;
  peakFocus: PeakFocus;
  taskCount: number;
}): string[] {
  const firstName = params.displayName?.trim().split(/\s+/)[0] || 'you';
  const peakLabel =
    params.peakFocus === 'MORNING'
      ? 'morning energy'
      : params.peakFocus === 'EVENING'
        ? 'afternoon & evening flow'
        : 'steady daytime focus';

  return [
    `Protecting ${params.wakeLabel} – ${params.sleepLabel} & ${params.enabledAnchorCount} daily moments`,
    `Tuning your timeline around ${peakLabel}`,
    params.taskCount > 0
      ? `Placing ${params.taskCount} ${params.taskCount === 1 ? 'task' : 'tasks'} with gentle reminders for ${firstName}`
      : `Preparing a calm, open timeline for ${firstName}`,
  ];
}
