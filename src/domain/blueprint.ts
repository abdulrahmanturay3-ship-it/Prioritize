import {
  computeDayCapacity,
  dateKeyToDayStartMs,
  formatLocalDateKey,
  formatTimeShort,
  hasTimeOverlap,
  scheduleTasksEDF,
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
  StressLevel,
  Task,
  UserPersona,
  UserSettings,
  WorkspaceState,
} from './types.ts';

const MS_PER_MIN = 60_000;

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
  return Math.max(0, Math.min(1435, h * 60 + m));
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
 * Pure deterministic Day Blueprint generator from the 9-step Personal Rhythm interview.
 * Produces conflict-free EDF schedule blocks respecting locked anchors, working hours, and buffers.
 */
export function buildDayBlueprintFromOnboarding(
  draft: OnboardingDraft,
  nowMs: number,
  userOverrides?: { uid?: string; email?: string }
): GeneratedBlueprintResult {
  const todayKey = formatLocalDateKey(nowMs);
  const dayStart = dateKeyToDayStartMs(todayKey);
  const preset = PERSONA_PRESETS[draft.persona] ?? PERSONA_PRESETS.WORKER;

  // Ensure work window sits cleanly inside valid bounds
  const safeWorkStart = Math.max(300, Math.min(1260, draft.workStartMinutes));
  const safeWorkEnd = Math.max(safeWorkStart + 180, Math.min(1410, draft.workEndMinutes));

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
    scheduleVersion: 1,
  };

  const inboxId = 'proj-inbox';
  const starterProjects: Project[] = [
    { id: inboxId, name: 'Inbox', colorToken: 'periwinkle', isInbox: true, sortOrder: 0 },
  ];

  const primaryProjectId = inboxId;

  // Convert enabled non-overlapping anchors into locked FixedEvents
  const fixedEvents: FixedEvent[] = [];
  for (const anchor of draft.anchors.filter((a) => a.enabled && a.title.trim().length > 0)) {
    const startMin = parseHHMMToMinutes(anchor.startTime);
    const endMin = parseHHMMToMinutes(anchor.endTime);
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
      category: anchor.category,
      startAt: new Date(startMs).toISOString(),
      endAt: new Date(endMs).toISOString(),
      originIanaTz: user.ianaTimezone,
      localWallStart: anchor.startTime,
      isLocked: true,
    });
  }

  fixedEvents.sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime());

  // Build tasks strictly from user priorities (do not inject unwanted dummy tasks when empty)
  const validDraftTasks: OnboardingTaskDraft[] = draft.tasks.filter(
    (t) => t.title.trim().length > 0
  );

  const builtTasks: Task[] = validDraftTasks.map((t, idx) => {
    const targetDate = t.scheduledDateKey || todayKey;
    const targetDayStart = dateKeyToDayStartMs(targetDate);
    return {
      id: `task-${t.id || idx + 1}`,
      projectId: primaryProjectId,
      title: t.title.trim(),
      notes: '',
      status: 'READY',
      priority: t.priority,
      estimateMinutes: Math.max(15, Math.min(240, t.estimateMinutes)),
      remainingMinutes: Math.max(15, Math.min(240, t.estimateMinutes)),
      splittable: !t.preferredStartTime && t.estimateMinutes >= 60,
      minChunkMinutes: 30,
      deadlineKind: idx === 0 || Boolean(t.scheduledDateKey) ? 'LOCAL_DATE_EOD' : 'NONE',
      dueAt:
        idx === 0 || Boolean(t.scheduledDateKey)
          ? new Date(targetDayStart + safeWorkEnd * MS_PER_MIN).toISOString()
          : null,
      dueLocalDate: idx === 0 || Boolean(t.scheduledDateKey) ? targetDate : null,
      version: 1,
      subtasks: [],
    };
  });

  // Honor any exact start time & date picked by the user during onboarding
  const pinnedBlocks: WorkspaceState['blocks'] = [];
  const flexibleTasks: Task[] = [];
  builtTasks.forEach((task, idx) => {
    const source = validDraftTasks[idx];
    const targetDate = source?.scheduledDateKey || todayKey;
    if (source?.preferredStartTime) {
      const targetDayStart = dateKeyToDayStartMs(targetDate);
      const startMin = parseHHMMToMinutes(source.preferredStartTime);
      const startMs = targetDayStart + startMin * MS_PER_MIN;
      const endMs = startMs + task.estimateMinutes * MS_PER_MIN;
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
      });
    } else if (targetDate !== todayKey) {
      // Future-dated task without exact clock time: anchor at workStartMinutes on that date
      const targetDayStart = dateKeyToDayStartMs(targetDate);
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
      });
    } else {
      flexibleTasks.push(task);
    }
  });

  // Anchor scheduling at the beginning of the user's working day so their tasks appear cleanly on today's timeline.
  const planningCursorMs = dayStart + safeWorkStart * MS_PER_MIN;
  const todayPinnedBlocks = pinnedBlocks.filter(
    (b) => formatLocalDateKey(new Date(b.startAt).getTime()) === todayKey
  );

  const edf = scheduleTasksEDF({
    dateKey: todayKey,
    nowMs: planningCursorMs,
    settings: user,
    events: fixedEvents,
    lockedBlocks: todayPinnedBlocks,
    tasksToSchedule: flexibleTasks,
  });

  const allPlacedBlocks = [
    ...pinnedBlocks,
    ...edf.placedBlocks.filter((b) => !pinnedBlocks.some((p) => p.id === b.id)),
  ].sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime());

  const placedTaskIds = new Set(allPlacedBlocks.map((b) => b.taskId));
  const finalTasks: Task[] = builtTasks.map((t) => ({
    ...t,
    status: placedTaskIds.has(t.id) ? 'SCHEDULED' : 'INBOX',
  }));

  const protectedSummary =
    fixedEvents.length > 0
      ? fixedEvents.map((e) => `${e.title} (${e.localWallStart})`).join(', ')
      : 'No locked events';

  const unscheduledTasks = finalTasks.filter((t) => t.status !== 'SCHEDULED');
  const todayBlocksForCapacity = allPlacedBlocks.filter(
    (b) => formatLocalDateKey(new Date(b.startAt).getTime()) === todayKey
  );
  const capacity = computeDayCapacity(
    todayKey,
    user,
    fixedEvents,
    todayBlocksForCapacity,
    unscheduledTasks
  );

  const unplacedTaskIds = edf.unplacedTasks.map((t) => t.id);

  const workspace: WorkspaceState = {
    user,
    projects: starterProjects,
    tasks: finalTasks,
    events: fixedEvents,
    blocks: allPlacedBlocks,
    routines: [],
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
