import type {
  EventCategory,
  OnboardingAnchorDraft,
  OnboardingDraft,
  OnboardingTaskDraft,
  PeakFocus,
  PrimaryGoal,
} from './types';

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
  'Your Daily Pace',
  'Your Daily Hours',
  'Meals & Breaks',
  "Today's Top Task",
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
    label: 'Steady daily routine',
    description: 'Keep meals, habits, and work times neatly balanced',
    primaryGoal: 'BUILD_ROUTINE',
    bufferMinutes: 15,
    motto: 'A calm daily routine makes each day easier.',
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
    bufferMinutes: opt.bufferMinutes,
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

export interface RechargePresetOption {
  id: string;
  label: string;
  title: string;
  category: EventCategory;
  durationMinutes: number;
  offsetFromWakeMinutes?: number;
  defaultMinutesOfDay?: number;
}

export const POPULAR_RECHARGE_PRESETS: readonly RechargePresetOption[] = [
  {
    id: 'gym',
    label: 'Gym',
    title: 'Gym session',
    category: 'BREAK',
    durationMinutes: 60,
    defaultMinutesOfDay: 1050, // 5:30 PM
  },
  {
    id: 'coffee',
    label: 'Coffee',
    title: 'Morning coffee',
    category: 'BREAK',
    durationMinutes: 20,
    offsetFromWakeMinutes: 20,
  },
  {
    id: 'morning-walk',
    label: 'Morning walk',
    title: 'Morning walk',
    category: 'BREAK',
    durationMinutes: 30,
    offsetFromWakeMinutes: 35,
  },
  {
    id: 'get-ready',
    label: 'Get ready',
    title: 'Get ready & prep',
    category: 'BREAK',
    durationMinutes: 30,
    offsetFromWakeMinutes: 30,
  },
  {
    id: 'commute',
    label: 'Commute',
    title: 'Commute',
    category: 'OTHER',
    durationMinutes: 30,
    offsetFromWakeMinutes: 85,
  },
  {
    id: 'swim-park',
    label: 'Swim / Park',
    title: 'Swim or park break',
    category: 'BREAK',
    durationMinutes: 45,
    defaultMinutesOfDay: 1020, // 5:00 PM
  },
  {
    id: 'meditate',
    label: 'Prayer / Meditate',
    title: 'Prayer & quiet reset',
    category: 'BREAK',
    durationMinutes: 20,
    offsetFromWakeMinutes: 15,
  },
  {
    id: 'power-nap',
    label: 'Power nap',
    title: 'Afternoon rest & recharge',
    category: 'BREAK',
    durationMinutes: 30,
    defaultMinutesOfDay: 870, // 2:30 PM
  },
] as const;

export const RECHARGE_DURATION_OPTIONS: readonly { value: number; label: string }[] = [
  { value: 15, label: '15m' },
  { value: 20, label: '20m' },
  { value: 30, label: '30m' },
  { value: 45, label: '45m' },
  { value: 60, label: '1h' },
  { value: 90, label: '1.5h' },
  { value: 120, label: '2h' },
] as const;

export const TASK_DURATION_OPTIONS: readonly { value: number; label: string }[] = [
  { value: 15, label: '15m' },
  { value: 30, label: '30m' },
  { value: 45, label: '45m' },
  { value: 60, label: '1h' },
  { value: 90, label: '1.5h' },
  { value: 120, label: '2h' },
  { value: 150, label: '2h 30m' },
  { value: 180, label: '3h' },
  { value: 240, label: '4h' },
] as const;

export type TaskTimingMode = 'smart' | 'exact' | 'deadline';

function minutesToHHMM(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(1439, Math.round(totalMinutes)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function hhmmToMinutes(hhmm: string): number {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 540;
  return Math.max(0, Math.min(1439, Math.round(h) * 60 + Math.round(m)));
}

export function getAnchorDurationMinutes(anchor: Pick<OnboardingAnchorDraft, 'startTime' | 'endTime'>): number {
  const start = hhmmToMinutes(anchor.startTime);
  const end = hhmmToMinutes(anchor.endTime);
  return Math.max(15, Math.min(180, end > start ? end - start : 30));
}

export function computePresetRechargeStartHHMM(
  preset: RechargePresetOption,
  wakeMinutes: number,
  sleepMinutes: number
): string {
  const safeWake = Math.max(240, Math.min(780, Math.round(wakeMinutes)));
  const effectiveSleep = sleepMinutes <= wakeMinutes ? 1410 : Math.min(1410, Math.round(sleepMinutes));
  const targetMin =
    preset.offsetFromWakeMinutes !== undefined
      ? safeWake + preset.offsetFromWakeMinutes
      : preset.defaultMinutesOfDay ?? 1020;
  const clamped = Math.max(
    safeWake + 10,
    Math.min(effectiveSleep - preset.durationMinutes - 15, targetMin)
  );
  return minutesToHHMM(clamped);
}

export function addOnboardingAnchor(
  anchors: readonly OnboardingAnchorDraft[],
  input: {
    id: string;
    title: string;
    startTime: string;
    durationMinutes: number;
    category?: EventCategory;
  }
): OnboardingAnchorDraft[] {
  const cleaned = input.title.trim();
  if (!cleaned) return [...anchors];
  if (anchors.length >= 10) return [...anchors];
  const duration = Math.max(15, Math.min(180, Math.round(input.durationMinutes)));
  const startMin = Math.max(0, Math.min(1435 - duration, hhmmToMinutes(input.startTime)));
  return [
    ...anchors,
    {
      id: input.id,
      title: cleaned.slice(0, 80),
      category: input.category ?? 'BREAK',
      startTime: minutesToHHMM(startMin),
      endTime: minutesToHHMM(startMin + duration),
      enabled: true,
    },
  ];
}

export function updateOnboardingAnchor(
  anchors: readonly OnboardingAnchorDraft[],
  anchorId: string,
  updates: { title?: string; startTime?: string; durationMinutes?: number; enabled?: boolean }
): OnboardingAnchorDraft[] {
  return anchors.map((anchor) => {
    if (anchor.id !== anchorId) return anchor;
    const prevDuration = getAnchorDurationMinutes(anchor);
    const nextDuration =
      updates.durationMinutes !== undefined
        ? Math.max(15, Math.min(180, Math.round(updates.durationMinutes)))
        : prevDuration;
    const rawStart =
      updates.startTime !== undefined ? hhmmToMinutes(updates.startTime) : hhmmToMinutes(anchor.startTime);
    const nextStart = Math.max(0, Math.min(1435 - nextDuration, rawStart));
    const nextTitle =
      updates.title !== undefined ? updates.title.trim().slice(0, 80) || anchor.title : anchor.title;
    return {
      ...anchor,
      title: nextTitle,
      startTime: minutesToHHMM(nextStart),
      endTime: minutesToHHMM(nextStart + nextDuration),
      enabled: updates.enabled !== undefined ? updates.enabled : anchor.enabled,
    };
  });
}

export function removeOnboardingAnchor(
  anchors: readonly OnboardingAnchorDraft[],
  anchorId: string
): OnboardingAnchorDraft[] {
  return anchors.filter((a) => a.id !== anchorId);
}

export function computeDurationFromTimeRange(startHHMM: string, endHHMM: string): number {
  const start = hhmmToMinutes(startHHMM);
  const end = hhmmToMinutes(endHHMM);
  const diff = end > start ? end - start : 60;
  return Math.max(15, Math.min(240, diff));
}

export function computeEndHHMMFromStartAndDuration(startHHMM: string, durationMinutes: number): string {
  const start = hhmmToMinutes(startHHMM);
  const safeDuration = Math.max(15, Math.min(240, Math.round(durationMinutes)));
  return minutesToHHMM(Math.min(1435, start + safeDuration));
}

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
  id: string,
  timing?: { preferredStartTime?: string; dueByTime?: string }
): OnboardingTaskDraft[] {
  const cleaned = title.trim();
  if (!cleaned) return [...tasks];
  if (tasks.length >= 6) return [...tasks];
  const safeDuration = Math.max(15, Math.min(240, Math.round(estimateMinutes)));
  return [
    ...tasks,
    {
      id,
      title: cleaned,
      estimateMinutes: safeDuration,
      priority: tasks.length === 0 ? 'HIGH' : 'MEDIUM',
      ...(timing?.preferredStartTime ? { preferredStartTime: timing.preferredStartTime } : {}),
      ...(timing?.dueByTime && !timing?.preferredStartTime ? { dueByTime: timing.dueByTime } : {}),
    },
  ];
}

export function updateOnboardingTask(
  tasks: readonly OnboardingTaskDraft[],
  taskId: string,
  updates: {
    title?: string;
    estimateMinutes?: number;
    preferredStartTime?: string | null;
    dueByTime?: string | null;
  }
): OnboardingTaskDraft[] {
  return tasks.map((task) => {
    if (task.id !== taskId) return task;
    const nextTitle = updates.title !== undefined ? updates.title.trim() : task.title;
    const nextDuration =
      updates.estimateMinutes !== undefined
        ? Math.max(15, Math.min(240, Math.round(updates.estimateMinutes)))
        : task.estimateMinutes;
    const nextPreferredStart =
      updates.preferredStartTime === undefined
        ? task.preferredStartTime
        : updates.preferredStartTime || undefined;
    const nextDueBy =
      updates.dueByTime === undefined
        ? nextPreferredStart
          ? undefined
          : task.dueByTime
        : updates.dueByTime || undefined;
    return {
      ...task,
      title: nextTitle || task.title,
      estimateMinutes: nextDuration,
      preferredStartTime: nextPreferredStart,
      dueByTime: nextDueBy,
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
