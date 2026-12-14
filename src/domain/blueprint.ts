import {
  addDaysToDateKey,
  computeDayCapacity,
  formatDateKeyInTimezone,
  hasTimeOverlap,
  scheduleTasksEDF,
  zonedDateKeyToDayStartMs,
} from './scheduler.ts';
import type {
  DayCapacitySummary,
  EventCategory,
  FixedEvent,
  MorningRitualId,
  OnboardingAnchorDraft,
  OnboardingDraft,
  OnboardingTaskDraft,
  PeakFocus,
  PrimaryGoal,
  Project,
  RoutineCategory,
  RoutineSlot,
  StressLevel,
  Task,
  UserPersona,
  UserSettings,
  WorkspaceState,
} from './types.ts';
import { buildProtectedBusyEventsForDate } from './routineEngine.ts';
import { classifyTimelineItemType, getRoutineFlavor } from './timelineCategories.ts';

const MS_PER_MIN = 60_000;
const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6];

export interface PersonaPreset {
  id: UserPersona;
  label: string;
  tagline: string;
  defaultWakeMinutes: number;
  defaultSleepMinutes: number;
  defaultWorkStart: number;
  defaultWorkEnd: number;
  defaultPeak: PeakFocus;
  defaultFocusHours: number;
  starterAnchors: Array<{
    title: string;
    category: EventCategory;
    startTime: string;
    endTime: string;
  }>;
  starterTaskIdeas: Array<{ title: string; estimateMinutes: number; priority: 'HIGH' | 'MEDIUM' }>;
}

export const PERSONA_PRESETS: Record<UserPersona, PersonaPreset> = {
  WORKER: {
    id: 'WORKER',
    label: '9 to 5 Work',
    tagline: 'Get your main work done around meetings and finish on time.',
    defaultWakeMinutes: 420, // 07:00
    defaultSleepMinutes: 1350, // 22:30
    defaultWorkStart: 540, // 09:00
    defaultWorkEnd: 1020, // 17:00
    defaultPeak: 'MORNING',
    defaultFocusHours: 6,
    starterAnchors: [
      { title: 'Morning meeting', category: 'MEETING', startTime: '10:30', endTime: '11:00' },
      { title: 'Lunch break', category: 'LUNCH', startTime: '12:30', endTime: '13:15' },
    ],
    starterTaskIdeas: [
      { title: 'Finish my main task today', estimateMinutes: 60, priority: 'HIGH' },
      { title: 'Reply to messages and emails', estimateMinutes: 30, priority: 'MEDIUM' },
      { title: 'Write down my plan for tomorrow', estimateMinutes: 30, priority: 'MEDIUM' },
    ],
  },
  FREELANCER: {
    id: 'FREELANCER',
    label: 'Self-Employed',
    tagline: 'Keep client work, bills, and free time neatly balanced.',
    defaultWakeMinutes: 465, // 07:45
    defaultSleepMinutes: 1380, // 23:00
    defaultWorkStart: 570, // 09:30
    defaultWorkEnd: 1050, // 17:30
    defaultPeak: 'MORNING',
    defaultFocusHours: 6,
    starterAnchors: [
      { title: 'Client call', category: 'MEETING', startTime: '11:00', endTime: '11:45' },
      { title: 'Lunch break', category: 'LUNCH', startTime: '13:00', endTime: '13:45' },
    ],
    starterTaskIdeas: [
      { title: 'Work on my main client project', estimateMinutes: 60, priority: 'HIGH' },
      { title: 'Send a quote or update to a client', estimateMinutes: 45, priority: 'HIGH' },
      { title: 'Send bills and follow up', estimateMinutes: 30, priority: 'MEDIUM' },
    ],
  },
  ARTIST: {
    id: 'ARTIST',
    label: 'Artist / Creative',
    tagline: 'Make space to create without forgetting everyday life.',
    defaultWakeMinutes: 510, // 08:30
    defaultSleepMinutes: 1410, // 23:30
    defaultWorkStart: 600, // 10:00
    defaultWorkEnd: 1110, // 18:30
    defaultPeak: 'MIDDAY',
    defaultFocusHours: 6,
    starterAnchors: [
      { title: 'Lunch break', category: 'LUNCH', startTime: '13:30', endTime: '14:15' },
      { title: 'Evening walk or rest', category: 'BREAK', startTime: '17:30', endTime: '18:00' },
    ],
    starterTaskIdeas: [
      { title: 'Make something new', estimateMinutes: 60, priority: 'HIGH' },
      { title: 'Keep working on a project I started', estimateMinutes: 45, priority: 'MEDIUM' },
      { title: 'Reply to messages and bookings', estimateMinutes: 30, priority: 'MEDIUM' },
    ],
  },
  STUDENT: {
    id: 'STUDENT',
    label: 'Student',
    tagline: 'Fit study time around your classes, meals, and rest.',
    defaultWakeMinutes: 480, // 08:00
    defaultSleepMinutes: 1380, // 23:00
    defaultWorkStart: 540, // 09:00
    defaultWorkEnd: 1080, // 18:00
    defaultPeak: 'MIDDAY',
    defaultFocusHours: 5,
    starterAnchors: [
      { title: 'Main class', category: 'CLASS_WORK', startTime: '10:00', endTime: '11:30' },
      { title: 'Lunch break', category: 'LUNCH', startTime: '12:30', endTime: '13:15' },
    ],
    starterTaskIdeas: [
      { title: 'Work on my main homework', estimateMinutes: 60, priority: 'HIGH' },
      { title: 'Read over my class notes', estimateMinutes: 45, priority: 'MEDIUM' },
      { title: 'Practice test questions', estimateMinutes: 45, priority: 'MEDIUM' },
    ],
  },
  FOUNDER: {
    id: 'FOUNDER',
    label: 'Building a Business',
    tagline: 'Focus on what moves your business forward each day.',
    defaultWakeMinutes: 420, // 07:00
    defaultSleepMinutes: 1380, // 23:00
    defaultWorkStart: 510, // 08:30
    defaultWorkEnd: 1080, // 18:00
    defaultPeak: 'MORNING',
    defaultFocusHours: 8,
    starterAnchors: [
      { title: 'Team or customer call', category: 'MEETING', startTime: '11:00', endTime: '12:00' },
      { title: 'Lunch break', category: 'LUNCH', startTime: '13:00', endTime: '13:40' },
    ],
    starterTaskIdeas: [
      { title: 'Finish my top product goal', estimateMinutes: 90, priority: 'HIGH' },
      { title: 'Message 3 customers or users', estimateMinutes: 30, priority: 'HIGH' },
      { title: 'Check my weekly numbers', estimateMinutes: 45, priority: 'MEDIUM' },
    ],
  },
  CUSTOM: {
    id: 'CUSTOM',
    label: 'My Own Mix',
    tagline: 'Set up your own simple day plan at your own pace.',
    defaultWakeMinutes: 450, // 07:30
    defaultSleepMinutes: 1350, // 22:30
    defaultWorkStart: 540, // 09:00
    defaultWorkEnd: 1020, // 17:00
    defaultPeak: 'MORNING',
    defaultFocusHours: 6,
    starterAnchors: [
      { title: 'Lunch break', category: 'LUNCH', startTime: '12:30', endTime: '13:15' },
    ],
    starterTaskIdeas: [
      { title: 'Finish my #1 thing today', estimateMinutes: 60, priority: 'HIGH' },
      { title: 'Clear quick errands and messages', estimateMinutes: 30, priority: 'MEDIUM' },
    ],
  },
};

export const MORNING_RITUAL_CATALOG: Array<{
  id: MorningRitualId;
  label: string;
  durationLabel: string;
  detail: string;
}> = [
  { id: 'water', label: 'Drink water', durationLabel: '2 min', detail: 'Wake up feeling fresh' },
  { id: 'stretch', label: 'Stretch or move', durationLabel: '5 min', detail: 'Loosen up your body' },
  { id: 'coffee', label: 'Coffee or tea', durationLabel: '10 min', detail: 'A calm warm start' },
  { id: 'walk', label: 'Step outside', durationLabel: '10 min', detail: 'Fresh air and daylight' },
  { id: 'review', label: 'Check my plan', durationLabel: '5 min', detail: 'See what comes first' },
];

export const GOAL_CATALOG: Array<{
  id: PrimaryGoal;
  label: string;
  detail: string;
}> = [
  {
    id: 'CALM_CONTROL',
    label: 'Stop feeling rushed',
    detail: 'Follow a calm plan that bends easily when your day changes.',
  },
  {
    id: 'DEEP_FOCUS',
    label: 'Stay focused on one thing',
    detail: 'Set aside quiet time to finish what matters without jumping around.',
  },
  {
    id: 'WORK_LIFE',
    label: 'Save time for rest and life',
    detail: 'Finish work on time so meals, fun, and sleep stay safe.',
  },
  {
    id: 'BUILD_ROUTINE',
    label: 'Build a steady daily habit',
    detail: 'Turn simple morning starts and small wins into an easy routine.',
  },
];

export const STRESS_CATALOG: Array<{
  id: StressLevel;
  label: string;
  detail: string;
  recommendedBuffer: number;
  paceNote: string;
}> = [
  {
    id: 'CALM',
    label: 'Mostly calm',
    detail: 'My days feel steady. Short breaks between things work great.',
    recommendedBuffer: 5,
    paceNote: '5 min short breaks between tasks',
  },
  {
    id: 'BUSY',
    label: 'Pretty busy',
    detail: 'I have a lot going on. A little space between things helps me breathe.',
    recommendedBuffer: 10,
    paceNote: '10 min breaks between tasks',
  },
  {
    id: 'OVERWHELMED',
    label: 'Way too much at once',
    detail: 'Everything piles up fast. Give me extra breathing room so I do not burn out.',
    recommendedBuffer: 15,
    paceNote: '15 min extra breathing room',
  },
];

export function formatMinutesToHHMM(totalMinutes: number): string {
  const norm = ((totalMinutes % 1440) + 1440) % 1440;
  const h = Math.floor(norm / 60);
  const m = norm % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function formatMinutesTo12h(totalMinutes: number): string {
  const norm = ((totalMinutes % 1440) + 1440) % 1440;
  const h24 = Math.floor(norm / 60);
  const m = norm % 60;
  const suffix = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return m === 0 ? `${h12} ${suffix}` : `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function parseHHMMToMinutes(hhmm: string): number {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 540;
  return Math.max(0, Math.min(1439, h * 60 + m));
}

export function computeSleepAndWakeMetrics(wakeMinutes: number, sleepMinutes: number): {
  sleepDurationMinutes: number;
  awakeDurationMinutes: number;
  sleepHoursLabel: string;
  awakeHoursLabel: string;
} {
  // Awake span from wakeMinutes -> sleepMinutes (supports sleeping past midnight)
  const wake = ((wakeMinutes % 1440) + 1440) % 1440;
  const sleep = ((sleepMinutes % 1440) + 1440) % 1440;
  let awake = sleep - wake;
  if (awake <= 0) awake += 1440;
  // Clamp to sensible bounds (at least 6h awake, at most 20h awake)
  const awakeDurationMinutes = Math.max(360, Math.min(1200, awake));
  const sleepDurationMinutes = 1440 - awakeDurationMinutes;

  const fmt = (mins: number) => {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return m === 0 ? `${h}h` : `${h}h ${m}m`;
  };

  return {
    sleepDurationMinutes,
    awakeDurationMinutes,
    sleepHoursLabel: fmt(sleepDurationMinutes),
    awakeHoursLabel: fmt(awakeDurationMinutes),
  };
}

/**
 * Generates clean, non-overlapping daily personal essentials (Wake Up, Breakfast,
 * Workout, Lunch, Dinner, Wind Down & Sleep) tailored to wake/sleep & rhythm.
 */
export function buildPersonalEssentialAnchors(
  wakeMinutes: number,
  sleepMinutes: number,
  peakFocus: PeakFocus
): OnboardingAnchorDraft[] {
  const safeWake = Math.max(300, Math.min(660, wakeMinutes)); // 5:00 AM .. 11:00 AM
  const wakeEnd = Math.min(safeWake + 30, 1410);
  const breakfastStart = wakeEnd;
  const breakfastEnd = Math.min(breakfastStart + 30, 1410);

  // Early birds get a morning workout; midday/evening people get an afternoon workout
  const workoutStart = peakFocus === 'MORNING' ? Math.max(breakfastEnd, 480) : 1050; // 8:00 AM or 5:30 PM
  const workoutEnd = workoutStart + 45;

  const lunchStart = peakFocus === 'EVENING' ? 810 : 750; // 1:30 PM or 12:30 PM
  const lunchEnd = lunchStart + 45;

  const dinnerStart = peakFocus === 'EVENING' ? 1170 : 1110; // 7:30 PM or 6:30 PM
  const dinnerEnd = dinnerStart + 45;

  // Keep Wind Down & Sleep cleanly inside 00:00..23:55 so endTime > startTime always holds
  const effectiveSleep = sleepMinutes < 300 ? 1425 : Math.min(1425, Math.max(1230, sleepMinutes));
  const windDownStart = Math.max(dinnerEnd + 30, effectiveSleep - 30);
  const windDownEnd = Math.min(1435, windDownStart + 30);

  return [
    {
      id: 'essential-wake',
      title: 'Wake up & morning start',
      category: 'BREAK',
      startTime: formatMinutesToHHMM(safeWake),
      endTime: formatMinutesToHHMM(wakeEnd),
      enabled: true,
    },
    {
      id: 'essential-breakfast',
      title: 'Breakfast',
      category: 'LUNCH',
      startTime: formatMinutesToHHMM(breakfastStart),
      endTime: formatMinutesToHHMM(breakfastEnd),
      enabled: true,
    },
    {
      id: 'essential-workout',
      title: 'Workout',
      category: 'BREAK',
      startTime: formatMinutesToHHMM(workoutStart),
      endTime: formatMinutesToHHMM(workoutEnd),
      enabled: true,
    },
    {
      id: 'essential-lunch',
      title: 'Lunch',
      category: 'LUNCH',
      startTime: formatMinutesToHHMM(lunchStart),
      endTime: formatMinutesToHHMM(lunchEnd),
      enabled: true,
    },
    {
      id: 'essential-dinner',
      title: 'Dinner & eating',
      category: 'LUNCH',
      startTime: formatMinutesToHHMM(dinnerStart),
      endTime: formatMinutesToHHMM(dinnerEnd),
      enabled: true,
    },
    {
      id: 'essential-sleep',
      title: 'Wind down & sleep',
      category: 'BREAK',
      startTime: formatMinutesToHHMM(windDownStart),
      endTime: formatMinutesToHHMM(windDownEnd),
      enabled: true,
    },
  ];
}

/**
 * Generates non-overlapping Human Boundaries for onboarding Screen 2:
 * Morning tea & start, Breakfast, Lunch break, Go for a walk, and Supper.
 * All times adapt smoothly to wake/sleep rhythm (including early birds & night owls).
 */
export function buildHumanBoundaryAnchors(
  wakeMinutes: number,
  sleepMinutes: number
): OnboardingAnchorDraft[] {
  const safeWake = Math.max(240, Math.min(780, Math.round(wakeMinutes))); // 4:00 AM .. 1:00 PM
  const effectiveSleep =
    sleepMinutes <= wakeMinutes
      ? 1410
      : Math.max(safeWake + 420, Math.min(1420, Math.round(sleepMinutes)));

  // 1. Morning tea & start (15m after wake, 20m duration)
  const teaStart = Math.min(safeWake + 15, effectiveSleep - 240);
  const teaEnd = teaStart + 20;

  // 2. Breakfast (45m after wake / at least 10m after tea, 30m duration)
  const breakfastStart = Math.max(teaEnd + 10, safeWake + 45);
  const breakfastEnd = breakfastStart + 30;

  // 3. Lunch break (around 12:30 PM, cleanly at least 2h after breakfast, 45m duration)
  const lunchStart = Math.min(
    effectiveSleep - 180,
    Math.max(750, breakfastEnd + 120)
  );
  const lunchEnd = lunchStart + 45;

  // 4. Go for a walk (recharge break around 5:00 PM, 30m duration, 1-tap opt-in)
  const walkStart = Math.min(
    effectiveSleep - 120,
    Math.max(1020, lunchEnd + 150)
  );
  const walkEnd = walkStart + 30;

  // 5. Supper (around 7:00 PM, cleanly after walk and at least 90m before wind down, 45m duration)
  const preferredSupper = Math.min(1140, effectiveSleep - 90);
  const supperStart = Math.min(
    1365,
    Math.max(walkEnd + 30, preferredSupper)
  );
  const supperEnd = Math.min(1435, supperStart + 45);

  return [
    {
      id: 'boundary-morning-tea',
      title: 'Morning tea & start',
      category: 'BREAK',
      startTime: formatMinutesToHHMM(teaStart),
      endTime: formatMinutesToHHMM(teaEnd),
      enabled: true,
    },
    {
      id: 'boundary-breakfast',
      title: 'Breakfast',
      category: 'LUNCH',
      startTime: formatMinutesToHHMM(breakfastStart),
      endTime: formatMinutesToHHMM(breakfastEnd),
      enabled: true,
    },
    {
      id: 'boundary-lunch',
      title: 'Lunch break',
      category: 'LUNCH',
      startTime: formatMinutesToHHMM(lunchStart),
      endTime: formatMinutesToHHMM(lunchEnd),
      enabled: true,
    },
    {
      id: 'boundary-walk',
      title: 'Go for a walk',
      category: 'BREAK',
      startTime: formatMinutesToHHMM(walkStart),
      endTime: formatMinutesToHHMM(walkEnd),
      enabled: false,
    },
    {
      id: 'boundary-supper',
      title: 'Supper',
      category: 'LUNCH',
      startTime: formatMinutesToHHMM(supperStart),
      endTime: formatMinutesToHHMM(supperEnd),
      enabled: true,
    },
  ];
}

/**
 * Updates an onboarding anchor's start time while preserving its original duration
 * and clamping cleanly before midnight.
 */
export function updateAnchorStartTime(
  anchor: OnboardingAnchorDraft,
  nextStartHHMM: string
): OnboardingAnchorDraft {
  const prevStart = parseHHMMToMinutes(anchor.startTime);
  const prevEnd = parseHHMMToMinutes(anchor.endTime);
  const duration = Math.max(15, Math.min(180, prevEnd > prevStart ? prevEnd - prevStart : 30));
  const nextStart = Math.max(0, Math.min(1435 - duration, parseHHMMToMinutes(nextStartHHMM)));
  return {
    ...anchor,
    startTime: formatMinutesToHHMM(nextStart),
    endTime: formatMinutesToHHMM(nextStart + duration),
  };
}

/**
 * Recalculates unedited human boundary anchor times when Wake Up or Wind Down changes,
 * preserving each boundary's enabled toggle and any user-customized times.
 */
export function rebalanceHumanBoundaryAnchorsForWakeSleep(
  anchors: OnboardingAnchorDraft[],
  nextWakeMinutes: number,
  nextSleepMinutes: number,
  manuallyEditedIds: ReadonlySet<string>
): OnboardingAnchorDraft[] {
  const fresh = buildHumanBoundaryAnchors(nextWakeMinutes, nextSleepMinutes);
  const freshById = new Map(fresh.map((a) => [a.id, a]));
  return anchors.map((anchor) => {
    const recomputed = freshById.get(anchor.id);
    if (!recomputed || manuallyEditedIds.has(anchor.id)) return anchor;
    return {
      ...anchor,
      startTime: recomputed.startTime,
      endTime: recomputed.endTime,
    };
  });
}

export function createInitialOnboardingDraft(ianaTimezone = 'UTC'): OnboardingDraft {
  const preset = PERSONA_PRESETS.WORKER;
  const cityPart = ianaTimezone.includes('/')
    ? ianaTimezone.split('/').pop()!.replace(/_/g, ' ')
    : ianaTimezone;

  return {
    displayName: '',
    ianaTimezone,
    locationLabel: cityPart || 'Local Time',
    persona: 'WORKER',
    careerTitle: '',
    primaryGoal: 'CALM_CONTROL',
    usageStyle: 'TIMELINE',
    stressLevel: 'BUSY',
    wakeMinutes: preset.defaultWakeMinutes,
    sleepMinutes: preset.defaultSleepMinutes,
    morningRituals: ['water', 'coffee', 'review'],
    peakFocus: preset.defaultPeak,
    dailyFocusHours: preset.defaultFocusHours,
    bufferMinutes: 10,
    workStartMinutes: preset.defaultWorkStart,
    workEndMinutes: preset.defaultWorkEnd,
    anchors: preset.starterAnchors.map((a, idx) => ({
      id: `anchor-${idx + 1}`,
      ...a,
      enabled: true,
    })),
    tasks: preset.starterTaskIdeas.slice(0, 2).map((t, idx) => ({
      id: `draft-task-${idx + 1}`,
      ...t,
    })),
  };
}

export function applyStressLevelToDraft(
  draft: OnboardingDraft,
  stressLevel: StressLevel
): OnboardingDraft {
  const entry = STRESS_CATALOG.find((s) => s.id === stressLevel) ?? STRESS_CATALOG[1];
  return {
    ...draft,
    stressLevel,
    bufferMinutes: entry.recommendedBuffer,
  };
}

export function applyPersonaDefaultsToDraft(
  draft: OnboardingDraft,
  persona: UserPersona
): OnboardingDraft {
  const preset = PERSONA_PRESETS[persona];
  return {
    ...draft,
    persona,
    wakeMinutes: preset.defaultWakeMinutes,
    sleepMinutes: preset.defaultSleepMinutes,
    workStartMinutes: preset.defaultWorkStart,
    workEndMinutes: preset.defaultWorkEnd,
    peakFocus: preset.defaultPeak,
    dailyFocusHours: preset.defaultFocusHours,
    anchors: preset.starterAnchors.map((a, idx) => ({
      id: `anchor-${persona.toLowerCase()}-${idx + 1}`,
      ...a,
      enabled: true,
    })),
    tasks: preset.starterTaskIdeas.slice(0, 2).map((t, idx) => ({
      id: `draft-task-${persona.toLowerCase()}-${idx + 1}`,
      ...t,
    })),
  };
}

export interface GeneratedBlueprintResult {
  workspace: WorkspaceState;
  capacity: DayCapacitySummary;
  unplacedTaskIds: string[];
  protectedAnchorCount: number;
}

/**
 * Derives sensible default work/focus boundaries from a user's wake and sleep times
 * so changing wake/sleep rhythm (e.g., 11:00 PM Wind Down or Night Owl) keeps workEndMinutes aligned.
 */
export function deriveWorkWindowForWakeSleep(
  wakeMinutes: number,
  sleepMinutes: number
): { workStartMinutes: number; workEndMinutes: number } {
  const effectiveSleep = sleepMinutes <= wakeMinutes ? sleepMinutes + 1440 : sleepMinutes;
  const workStartMinutes = Math.max(300, Math.min(1260, wakeMinutes + 90));
  const desiredEnd = Math.max(workStartMinutes + 180, effectiveSleep - 120);
  const workEndMinutes = Math.max(workStartMinutes + 180, Math.min(1440, desiredEnd));
  return { workStartMinutes, workEndMinutes };
}

export type OnboardingPreviewItem =
  | {
      kind: 'boundary';
      id: string;
      title: string;
      startMinutes: number;
      endMinutes: number;
    }
  | {
      kind: 'task';
      id: string;
      title: string;
      estimateMinutes: number;
      startMinutes: number;
      endMinutes: number;
      isTomorrow?: boolean;
      preferredStartTime?: string;
      dueByTime?: string;
    };

/**
 * Computes the honest chronological preview shown on Step 5 of onboarding.
 * Uses the user's current wall-clock time (`nowMs`) so late-afternoon or evening
 * onboarding previews upcoming times instead of misleadingly showing 9:00 AM.
 */
export function computeOnboardingPreviewTimeline(
  draft: OnboardingDraft,
  nowMs: number
): OnboardingPreviewItem[] {
  const activeBoundaries = draft.anchors
    .filter((a) => a.category !== 'MEETING' && a.enabled && a.title.trim())
    .map((a) => ({
      kind: 'boundary' as const,
      id: a.id,
      title: a.title,
      startMinutes: parseHHMMToMinutes(a.startTime),
      endMinutes: parseHHMMToMinutes(a.endTime),
    }))
    .sort((a, b) => a.startMinutes - b.startMinutes);

  const effectiveSleepEnd =
    draft.sleepMinutes <= draft.wakeMinutes
      ? draft.sleepMinutes + 1440
      : draft.sleepMinutes;

  const nowDate = new Date(nowMs);
  const nowMinutes = nowDate.getHours() * 60 + nowDate.getMinutes();
  const roundedNowMin = Math.ceil(nowMinutes / 15) * 15;
  const morningStartMin = Math.max(draft.wakeMinutes + 90, 9 * 60);

  let cursor = Math.max(morningStartMin, roundedNowMin);

  const placedTasks = draft.tasks.map((task) => {
    if (task.preferredStartTime) {
      const start = parseHHMMToMinutes(task.preferredStartTime);
      const end = start + task.estimateMinutes;
      const isTomorrow = end <= nowMinutes;
      return {
        kind: 'task' as const,
        id: task.id,
        title: task.title,
        estimateMinutes: task.estimateMinutes,
        startMinutes: start,
        endMinutes: end,
        isTomorrow,
        preferredStartTime: task.preferredStartTime,
      };
    }

    let start = cursor;
    for (let guard = 0; guard < 10; guard++) {
      const end = start + task.estimateMinutes;
      const hit = activeBoundaries.find(
        (b) => start < b.endMinutes && end > b.startMinutes
      );
      if (!hit) break;
      start = hit.endMinutes + 15;
    }

    // If the user gave a "Finish by" target time, ensure it finishes on or before dueByTime
    if (task.dueByTime) {
      const dueMin = parseHHMMToMinutes(task.dueByTime);
      if (start + task.estimateMinutes > dueMin) {
        const backPlaced = Math.max(draft.wakeMinutes, dueMin - task.estimateMinutes);
        if (dueMin > nowMinutes && backPlaced + task.estimateMinutes <= dueMin) {
          return {
            kind: 'task' as const,
            id: task.id,
            title: task.title,
            estimateMinutes: task.estimateMinutes,
            startMinutes: backPlaced,
            endMinutes: backPlaced + task.estimateMinutes,
            isTomorrow: false,
            dueByTime: task.dueByTime,
          };
        }
        // Deadline already passed today — show cleanly before that deadline tomorrow
        const tomorrowBackPlaced = Math.max(draft.wakeMinutes, dueMin - task.estimateMinutes);
        return {
          kind: 'task' as const,
          id: task.id,
          title: task.title,
          estimateMinutes: task.estimateMinutes,
          startMinutes: tomorrowBackPlaced,
          endMinutes: tomorrowBackPlaced + task.estimateMinutes,
          isTomorrow: true,
          dueByTime: task.dueByTime,
        };
      }
    }

    if (start + task.estimateMinutes > effectiveSleepEnd) {
      // Past today's wind-down window: show cleanly as tomorrow's morning slot
      let tomorrowStart = morningStartMin;
      for (let guard = 0; guard < 10; guard++) {
        const end = tomorrowStart + task.estimateMinutes;
        const hit = activeBoundaries.find(
          (b) => tomorrowStart < b.endMinutes && end > b.startMinutes
        );
        if (!hit) break;
        tomorrowStart = hit.endMinutes + 15;
      }
      return {
        kind: 'task' as const,
        id: task.id,
        title: task.title,
        estimateMinutes: task.estimateMinutes,
        startMinutes: tomorrowStart,
        endMinutes: tomorrowStart + task.estimateMinutes,
        isTomorrow: true,
        dueByTime: task.dueByTime,
      };
    }

    const end = start + task.estimateMinutes;
    cursor = end + 15;
    return {
      kind: 'task' as const,
      id: task.id,
      title: task.title,
      estimateMinutes: task.estimateMinutes,
      startMinutes: start,
      endMinutes: end,
      isTomorrow: false,
      dueByTime: task.dueByTime,
    };
  });

  return [...activeBoundaries, ...placedTasks].sort(
    (a, b) => a.startMinutes - b.startMinutes
  );
}

/**
 * Pure deterministic Day Blueprint generator from the Personal Rhythm onboarding flow.
 * Produces conflict-free EDF schedule blocks respecting locked anchors, working hours,
 * user timezone, and live clock so brand-new onboarding tasks NEVER land already past-due.
 */
export function buildDayBlueprintFromOnboarding(
  draft: OnboardingDraft,
  nowMs: number,
  userOverrides?: { uid?: string; email?: string },
  options?: { useUserTimezone?: boolean }
): GeneratedBlueprintResult {
  const tz = options?.useUserTimezone ? draft.ianaTimezone || 'UTC' : undefined;
  const todayKey = formatDateKeyInTimezone(nowMs, tz);
  const dayStart = zonedDateKeyToDayStartMs(todayKey, tz);

  // Ensure work window never starts before the user wakes up and honors late-night schedules
  const minWorkStartAfterWake = Math.min(1260, draft.wakeMinutes + 30);
  const safeWorkStart = Math.max(
    300,
    minWorkStartAfterWake,
    Math.min(1260, draft.workStartMinutes)
  );
  const preferredWorkEnd =
    draft.sleepMinutes <= draft.wakeMinutes
      ? Math.max(draft.workEndMinutes, 1320)
      : draft.workEndMinutes;
  const safeWorkEnd = Math.max(safeWorkStart + 180, Math.min(1440, preferredWorkEnd));

  const displayName = draft.displayName.trim() || 'Friend';
  const user: UserSettings = {
    uid: userOverrides?.uid ?? 'local-onboarding-user',
    email: userOverrides?.email ?? 'local@prioritize.day',
    displayName,
    ianaTimezone: draft.ianaTimezone || 'UTC',
    bufferMinutes: Math.max(0, Math.min(30, draft.bufferMinutes)),
    workStartMinutes: safeWorkStart,
    workEndMinutes: safeWorkEnd,
    workDays: [1, 2, 3, 4, 5],
    persona: draft.persona,
    careerTitle: draft.careerTitle?.trim() || undefined,
    primaryGoal: draft.primaryGoal ?? 'CALM_CONTROL',
    usageStyle: draft.usageStyle ?? 'TIMELINE',
    stressLevel: draft.stressLevel ?? 'BUSY',
    wakeMinutes: draft.wakeMinutes,
    sleepMinutes: draft.sleepMinutes,
    peakFocus: draft.peakFocus,
    morningRituals: draft.morningRituals.length > 0 ? draft.morningRituals : ['water'],
    autopilotEnabled: true,
    alarmSound: 'BELL',
    alarmVibrate: true,
    warnBeforeMinutes: 5,
    hasCompletedOnboarding: true,
    onboardingCompletedAt: new Date(nowMs).toISOString(),
    scheduleVersion: 1,
  };
  const createdAtIso = new Date(nowMs).toISOString();

  const inboxId = 'proj-inbox';
  const starterProjects: Project[] = [
    { id: inboxId, name: 'Inbox', colorToken: 'periwinkle', isInbox: true, sortOrder: 0 },
  ];

  const primaryProjectId = inboxId;

  // Separate onboarding anchors into:
  // 1) Day Anchors (Wake Up & Sleep) -> tracked strictly via user.wakeMinutes & user.sleepMinutes (no duration blocks)
  // 2) Daily Routines / Life Perks (Meals, Workout, Entertainment, Breaks) -> repeating daily RoutineSlot (type: 'routine', alarmEnabled: false)
  // 3) Fixed Work/School Meetings & Classes -> locked FixedEvents (type: 'task')
  const fixedEvents: FixedEvent[] = [];
  const builtRoutines: RoutineSlot[] = [];

  for (const anchor of draft.anchors.filter((a) => a.enabled && a.title.trim().length > 0)) {
    const startMin = parseHHMMToMinutes(anchor.startTime);
    const endMin = parseHHMMToMinutes(anchor.endTime);
    const itemType = classifyTimelineItemType({
      title: anchor.title,
      kind: 'EVENT',
      category: anchor.category,
    });

    if (itemType === 'anchor') {
      // Wake Up & Sleep become single-timestamp boundary markers from user.wakeMinutes / sleepMinutes
      continue;
    }

    if (itemType === 'routine') {
      const durationMinutes = Math.max(15, Math.min(180, endMin > startMin ? endMin - startMin : 45));
      const flavor = getRoutineFlavor(anchor.title, anchor.category);
      const routineCategory: RoutineCategory =
        flavor === 'meal'
          ? 'MEAL'
          : flavor === 'workout'
            ? 'WORKOUT'
            : flavor === 'entertainment'
              ? 'WIND_DOWN'
              : 'OTHER';
      builtRoutines.push({
        id: `routine-onb-${anchor.id}`,
        title: anchor.title.trim(),
        kind: 'EVENT',
        itemType: 'routine',
        category: routineCategory,
        startMinutes: startMin,
        durationMinutes,
        daysOfWeek: EVERY_DAY,
        alarmEnabled: false,
        warnBeforeMinutes: 0,
        isActive: true,
        sortOrder: builtRoutines.length,
        createdAt: createdAtIso,
      });
      continue;
    }

    if (endMin <= startMin + 10) continue;
    const startMs = dayStart + startMin * MS_PER_MIN;
    const endMs = dayStart + endMin * MS_PER_MIN;
    const collides = fixedEvents.some((ev) =>
      hasTimeOverlap(startMs, endMs, new Date(ev.startAt).getTime(), new Date(ev.endAt).getTime())
    );
    if (collides) continue;
    fixedEvents.push({
      id: `evt-${anchor.id}`,
      title: anchor.title.trim(),
      itemType: 'task',
      category: anchor.category,
      startAt: new Date(startMs).toISOString(),
      endAt: new Date(endMs).toISOString(),
      originIanaTz: user.ianaTimezone,
      localWallStart: anchor.startTime,
      isLocked: true,
      createdAt: createdAtIso,
    });
  }

  fixedEvents.sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime());

  // Separate onboarding quick starters: lifestyle perks (Workout, Meals, Family, Entertainment)
  // become gentle daily Routines, while work/school/business/goals become Focus Tasks.
  const validDraftTasks: OnboardingTaskDraft[] = [];
  for (const t of draft.tasks.filter((item) => item.title.trim().length > 0)) {
    const inferredType = classifyTimelineItemType({ title: t.title });
    if (inferredType === 'anchor') continue;
    if (inferredType === 'routine') {
      const flavor = getRoutineFlavor(t.title);
      const effectiveSleepMinutes =
        draft.sleepMinutes <= draft.wakeMinutes
          ? draft.sleepMinutes + 1440
          : draft.sleepMinutes;
      const defaultStartMin =
        flavor === 'workout'
          ? Math.max(draft.wakeMinutes + 30, 480)
          : flavor === 'meal'
            ? 750
            : flavor === 'entertainment'
              ? Math.min(effectiveSleepMinutes - 90, 1200)
              : 1080;
      const startMinutes = t.preferredStartTime
        ? parseHHMMToMinutes(t.preferredStartTime)
        : defaultStartMin;
      const routineCategory: RoutineCategory =
        flavor === 'meal'
          ? 'MEAL'
          : flavor === 'workout'
            ? 'WORKOUT'
            : flavor === 'entertainment'
              ? 'WIND_DOWN'
              : 'OTHER';
      builtRoutines.push({
        id: `routine-task-${t.id || builtRoutines.length + 1}`,
        title: t.title.trim(),
        kind: 'EVENT',
        itemType: 'routine',
        category: routineCategory,
        startMinutes,
        durationMinutes: Math.max(15, Math.min(180, t.estimateMinutes)),
        daysOfWeek: EVERY_DAY,
        alarmEnabled: false,
        warnBeforeMinutes: 0,
        isActive: true,
        sortOrder: builtRoutines.length,
        createdAt: createdAtIso,
      });
      continue;
    }
    validDraftTasks.push(t);
  }

  const builtTasks: Task[] = validDraftTasks.map((t, idx) => {
    const targetDate = t.scheduledDateKey || todayKey;
    const targetDayStart = zonedDateKeyToDayStartMs(targetDate, tz);
    const hasHardDueBy = Boolean(t.dueByTime && !t.preferredStartTime);
    const dueByMin = hasHardDueBy && t.dueByTime ? parseHHMMToMinutes(t.dueByTime) : safeWorkEnd;
    const resolvedDueMs = targetDayStart + dueByMin * MS_PER_MIN;
    const rolledDueMs =
      hasHardDueBy && targetDate === todayKey && resolvedDueMs <= nowMs
        ? zonedDateKeyToDayStartMs(addDaysToDateKey(todayKey, 1), tz) + dueByMin * MS_PER_MIN
        : resolvedDueMs;
    const resolvedDueDate =
      hasHardDueBy && targetDate === todayKey && resolvedDueMs <= nowMs
        ? addDaysToDateKey(todayKey, 1)
        : targetDate;

    return {
      id: `task-${t.id || idx + 1}`,
      projectId: primaryProjectId,
      title: t.title.trim(),
      notes: '',
      status: 'READY',
      priority: hasHardDueBy ? 'HIGH' : t.priority,
      estimateMinutes: Math.max(15, Math.min(240, t.estimateMinutes)),
      remainingMinutes: Math.max(15, Math.min(240, t.estimateMinutes)),
      splittable: !t.preferredStartTime && !hasHardDueBy && t.estimateMinutes >= 60,
      minChunkMinutes: 30,
      deadlineKind: hasHardDueBy
        ? 'HARD_INSTANT'
        : idx === 0 || Boolean(t.scheduledDateKey)
          ? 'LOCAL_DATE_EOD'
          : 'NONE',
      dueAt:
        hasHardDueBy || idx === 0 || Boolean(t.scheduledDateKey)
          ? new Date(rolledDueMs).toISOString()
          : null,
      dueLocalDate:
        hasHardDueBy || idx === 0 || Boolean(t.scheduledDateKey) ? resolvedDueDate : null,
      version: 1,
      subtasks: [],
      createdAt: createdAtIso,
    };
  });

  // Honor any exact start time & date picked by the user during onboarding,
  // rolling already-elapsed same-day preferred times cleanly to tomorrow so
  // brand-new onboarding tasks NEVER trigger an immediate "Did you finish?" check-in.
  const pinnedBlocks: WorkspaceState['blocks'] = [];
  const flexibleTasks: Task[] = [];
  builtTasks.forEach((task, idx) => {
    const source = validDraftTasks[idx];
    const targetDate = source?.scheduledDateKey || todayKey;
    if (source?.preferredStartTime) {
      let resolvedDate = targetDate;
      let targetDayStart = zonedDateKeyToDayStartMs(resolvedDate, tz);
      const startMin = parseHHMMToMinutes(source.preferredStartTime);
      let startMs = targetDayStart + startMin * MS_PER_MIN;
      let endMs = startMs + task.estimateMinutes * MS_PER_MIN;
      if (resolvedDate === todayKey && endMs <= nowMs) {
        resolvedDate = addDaysToDateKey(todayKey, 1);
        targetDayStart = zonedDateKeyToDayStartMs(resolvedDate, tz);
        startMs = targetDayStart + startMin * MS_PER_MIN;
        endMs = startMs + task.estimateMinutes * MS_PER_MIN;
      }
      pinnedBlocks.push({
        id: `blk-pinned-${task.id}`,
        taskId: task.id,
        startAt: new Date(startMs).toISOString(),
        endAt: new Date(endMs).toISOString(),
        originIanaTz: user.ianaTimezone,
        localWallStart: source.preferredStartTime,
        status: 'SCHEDULED',
        isLocked: true,
        scheduleVersion: 1,
        createdAt: createdAtIso,
      });
    } else if (targetDate !== todayKey) {
      // Future-dated task without exact clock time: anchor at workStartMinutes on that date
      const targetDayStart = zonedDateKeyToDayStartMs(targetDate, tz);
      const startMs = targetDayStart + safeWorkStart * MS_PER_MIN;
      const endMs = startMs + task.estimateMinutes * MS_PER_MIN;
      pinnedBlocks.push({
        id: `blk-future-${task.id}`,
        taskId: task.id,
        startAt: new Date(startMs).toISOString(),
        endAt: new Date(endMs).toISOString(),
        originIanaTz: user.ianaTimezone,
        localWallStart: formatMinutesToHHMM(safeWorkStart),
        status: 'SCHEDULED',
        isLocked: false,
        scheduleVersion: 1,
        createdAt: createdAtIso,
      });
    } else {
      flexibleTasks.push(task);
    }
  });

  // Anchor scheduling at the later of workStartMinutes or the current live clock
  // (rounded up to the next 15-minute slot) so a user onboarding in the afternoon
  // or late evening NEVER receives brand-new Day-1 tasks already in the past.
  const workStartMs = dayStart + safeWorkStart * MS_PER_MIN;
  const effectiveSleepMin =
    draft.sleepMinutes <= draft.wakeMinutes
      ? Math.min(1800, draft.sleepMinutes + 1440)
      : Math.max(safeWorkEnd, draft.sleepMinutes);
  const awakeEndMs = dayStart + effectiveSleepMin * MS_PER_MIN;
  const roundedNowMs = Math.ceil(nowMs / (15 * MS_PER_MIN)) * (15 * MS_PER_MIN);
  const canPlaceRemainingToday = roundedNowMs <= awakeEndMs - 15 * MS_PER_MIN;
  const planningCursorMs = Math.max(workStartMs, roundedNowMs);
  const edfSettings: UserSettings =
    roundedNowMs > dayStart + safeWorkEnd * MS_PER_MIN - 45 * MS_PER_MIN && canPlaceRemainingToday
      ? { ...user, workEndMinutes: effectiveSleepMin }
      : user;
  const todayPinnedBlocks = pinnedBlocks.filter(
    (b) => formatDateKeyInTimezone(new Date(b.startAt).getTime(), tz) === todayKey
  );
  const protectedBusyForEdf = buildProtectedBusyEventsForDate(
    fixedEvents,
    builtRoutines,
    todayKey,
    user.ianaTimezone,
    Boolean(tz)
  );

  // Align deadline dueAt for today's flexible tasks when onboarding in the evening
  // after default workEndMinutes so EDF can still place them cleanly before Wind Down.
  const edfFlexibleTasks: Task[] =
    edfSettings.workEndMinutes > safeWorkEnd
      ? flexibleTasks.map((t) =>
          t.dueLocalDate === todayKey
            ? {
                ...t,
                dueAt: new Date(dayStart + edfSettings.workEndMinutes * MS_PER_MIN).toISOString(),
              }
            : t
        )
      : flexibleTasks;

  const edf = canPlaceRemainingToday
    ? scheduleTasksEDF({
        dateKey: todayKey,
        nowMs: planningCursorMs,
        settings: edfSettings,
        events: protectedBusyForEdf,
        lockedBlocks: todayPinnedBlocks,
        tasksToSchedule: edfFlexibleTasks,
        timezone: tz,
      })
    : flexibleTasks.length > 0
      ? (() => {
          // Late-night onboarding past today's sleep window: cleanly schedule starter priorities
          // into Tomorrow morning so the user sees an active, structured plan instead of an empty Inbox.
          const tomorrowKey = addDaysToDateKey(todayKey, 1);
          const tomorrowStartMs =
            zonedDateKeyToDayStartMs(tomorrowKey, tz) + safeWorkStart * MS_PER_MIN;
          const tomorrowBusy = buildProtectedBusyEventsForDate(
            fixedEvents,
            builtRoutines,
            tomorrowKey,
            user.ianaTimezone,
            Boolean(tz)
          );
          const tomorrowPinned = pinnedBlocks.filter(
            (b) => formatDateKeyInTimezone(new Date(b.startAt).getTime(), tz) === tomorrowKey
          );
          const tomorrowTasks: Task[] = flexibleTasks.map((t) => ({
            ...t,
            dueLocalDate: tomorrowKey,
            dueAt: new Date(
              zonedDateKeyToDayStartMs(tomorrowKey, tz) + safeWorkEnd * MS_PER_MIN
            ).toISOString(),
          }));
          return scheduleTasksEDF({
            dateKey: tomorrowKey,
            nowMs: tomorrowStartMs,
            settings: user,
            events: tomorrowBusy,
            lockedBlocks: tomorrowPinned,
            tasksToSchedule: tomorrowTasks,
            timezone: tz,
          });
        })()
      : { placedBlocks: [], unplacedTasks: flexibleTasks };

  const allPlacedBlocks = [
    ...pinnedBlocks,
    ...edf.placedBlocks
      .filter((b) => !pinnedBlocks.some((p) => p.id === b.id))
      .map((b) => ({ ...b, createdAt: b.createdAt ?? createdAtIso })),
  ].sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime());

  const placedTaskIds = new Set(allPlacedBlocks.map((b) => b.taskId));
  const finalTasks: Task[] = builtTasks.map((t) => ({
    ...t,
    status: placedTaskIds.has(t.id) ? 'SCHEDULED' : 'INBOX',
  }));

  const protectedSummary =
    protectedBusyForEdf.length > 0
      ? protectedBusyForEdf.map((e) => `${e.title} (${e.localWallStart})`).join(', ')
      : 'No locked events';

  const unscheduledTasks = finalTasks.filter((t) => t.status !== 'SCHEDULED');
  const todayBlocksForCapacity = allPlacedBlocks.filter(
    (b) => formatDateKeyInTimezone(new Date(b.startAt).getTime(), tz) === todayKey
  );
  const capacity = computeDayCapacity(
    todayKey,
    user,
    protectedBusyForEdf,
    todayBlocksForCapacity,
    unscheduledTasks,
    tz
  );

  const unplacedTaskIds = edf.unplacedTasks.map((t) => t.id);

  const workspace: WorkspaceState = {
    user,
    projects: starterProjects,
    tasks: finalTasks,
    events: fixedEvents,
    blocks: allPlacedBlocks,
    routines: builtRoutines,
    habits: [],
    habitLogs: [],
    memoryFacts: [],
    decisionRecords: [
      {
        id: 'dec-blueprint-created',
        triggerType: 'MANUAL_REPLAN',
        affectedBlockIds: edf.placedBlocks.map((b) => b.id),
        protectedEventIds: fixedEvents.map((e) => e.id),
        chosenStrategy: 'MANUAL_SCHEDULE',
        disruptionVector: {
          sameDayBlocksMoved: 0,
          sameDayMinutesShifted: 0,
          cascadeDepth: 0,
          tasksDeferredToNextDay: unplacedTaskIds.length,
          deferredPriorityImpact: 0,
        },
        reasonCodes: ['PERSONAL_BLUEPRINT_CREATED'],
        explanationSnapshot: {
          whatChanged: `Scheduled ${edf.placedBlocks.length} task${edf.placedBlocks.length === 1 ? '' : 's'} for ${displayName}.`,
          why: `Placed inside your ${formatMinutesTo12h(safeWorkStart)} to ${formatMinutesTo12h(safeWorkEnd)} day window.`,
          whatWasProtected: protectedSummary,
          whatCanIDo: 'Start any task timer or tap + to add more tasks.',
        },
        previousSnapshot: null,
        undoneAt: null,
        createdAt: new Date(nowMs).toISOString(),
      },
    ],
  };

  return {
    workspace,
    capacity,
    unplacedTaskIds,
    protectedAnchorCount: fixedEvents.length,
  };
}
