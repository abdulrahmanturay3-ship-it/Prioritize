import type {
  RoutineCategory,
  RoutineSlot,
  TimelineItemType,
  UserPersona,
} from './types';
import { dateKeyToDayStartMs, formatTimeShort, zonedDateKeyToDayStartMs } from './scheduler';
import { classifyTimelineItemType } from './timelineCategories';

const MS_PER_MIN = 60_000;

export interface RoutineCategoryMeta {
  id: RoutineCategory;
  label: string;
  color: string;
  softBg: string;
  textColor: string;
  defaultKind: 'TASK' | 'EVENT';
}

export const ROUTINE_CATEGORY_META: Record<RoutineCategory, RoutineCategoryMeta> = {
  WORKOUT: {
    id: 'WORKOUT',
    label: 'Workout',
    color: '#10B981',
    softBg: '#E6F7F0',
    textColor: '#0F7653',
    defaultKind: 'EVENT',
  },
  DEEP_WORK: {
    id: 'DEEP_WORK',
    label: 'Build & Focus',
    color: '#5B4BE7',
    softBg: '#ECE9FF',
    textColor: '#4332C8',
    defaultKind: 'TASK',
  },
  BUSINESS: {
    id: 'BUSINESS',
    label: 'Business',
    color: '#F59E0B',
    softBg: '#FFF5DC',
    textColor: '#9E5B08',
    defaultKind: 'TASK',
  },
  CREATIVE: {
    id: 'CREATIVE',
    label: 'Creative & Craft',
    color: '#E05297',
    softBg: '#FCEAF3',
    textColor: '#A62B68',
    defaultKind: 'TASK',
  },
  MEAL: {
    id: 'MEAL',
    label: 'Meal',
    color: '#F97316',
    softBg: '#FFF1E6',
    textColor: '#B44B0A',
    defaultKind: 'EVENT',
  },
  WIND_DOWN: {
    id: 'WIND_DOWN',
    label: 'Wind Down',
    color: '#6366F1',
    softBg: '#EEF0FF',
    textColor: '#4338CA',
    defaultKind: 'EVENT',
  },
  MEETING: {
    id: 'MEETING',
    label: 'Meeting',
    color: '#3B82F6',
    softBg: '#EBF3FF',
    textColor: '#1D4ED8',
    defaultKind: 'EVENT',
  },
  OTHER: {
    id: 'OTHER',
    label: 'Life',
    color: '#8B5CF6',
    softBg: '#F3EEFF',
    textColor: '#5B21B6',
    defaultKind: 'TASK',
  },
};

export interface LifeTimetablePreset {
  id: 'CREATOR_BUILDER' | 'BALANCED_PRO' | 'STUDENT_FLOW';
  name: string;
  tagline: string;
  slots: Array<Omit<RoutineSlot, 'id' | 'sortOrder'>>;
}

const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6];
const WEEKDAYS = [1, 2, 3, 4, 5];

export const LIFE_TIMETABLE_PRESETS: LifeTimetablePreset[] = [
  {
    id: 'CREATOR_BUILDER',
    name: 'Builder & Creator Day',
    tagline: 'Workout, deep focus, meals, growth work, craft practice & evening wind-down.',
    slots: [
      {
        title: 'Morning Workout',
        kind: 'EVENT',
        itemType: 'routine',
        category: 'WORKOUT',
        startMinutes: 480, // 8:00 AM
        durationMinutes: 30,
        daysOfWeek: EVERY_DAY,
        alarmEnabled: false,
        warnBeforeMinutes: 0,
        isActive: true,
      },
      {
        title: 'Build My App',
        kind: 'TASK',
        itemType: 'task',
        category: 'DEEP_WORK',
        startMinutes: 520, // 8:40 AM
        durationMinutes: 180, // 3h
        daysOfWeek: EVERY_DAY,
        alarmEnabled: true,
        warnBeforeMinutes: 5,
        isActive: true,
      },
      {
        title: 'Lunch & Recharge',
        kind: 'EVENT',
        itemType: 'routine',
        category: 'MEAL',
        startMinutes: 720, // 12:00 PM
        durationMinutes: 45,
        daysOfWeek: EVERY_DAY,
        alarmEnabled: false,
        warnBeforeMinutes: 0,
        isActive: true,
      },
      {
        title: 'Business & Hustle',
        kind: 'TASK',
        itemType: 'task',
        category: 'BUSINESS',
        startMinutes: 780, // 1:00 PM
        durationMinutes: 120, // 2h
        daysOfWeek: WEEKDAYS,
        alarmEnabled: true,
        warnBeforeMinutes: 5,
        isActive: true,
      },
      {
        title: 'App Building Sprint',
        kind: 'TASK',
        itemType: 'task',
        category: 'DEEP_WORK',
        startMinutes: 930, // 3:30 PM
        durationMinutes: 90,
        daysOfWeek: EVERY_DAY,
        alarmEnabled: true,
        warnBeforeMinutes: 5,
        isActive: true,
      },
      {
        title: 'Creative Practice & Craft',
        kind: 'TASK',
        itemType: 'task',
        category: 'CREATIVE',
        startMinutes: 1050, // 5:30 PM
        durationMinutes: 90,
        daysOfWeek: EVERY_DAY,
        alarmEnabled: true,
        warnBeforeMinutes: 5,
        isActive: true,
      },
      {
        title: 'Supper & Eat Food',
        kind: 'EVENT',
        itemType: 'routine',
        category: 'MEAL',
        startMinutes: 1170, // 7:30 PM
        durationMinutes: 45,
        daysOfWeek: EVERY_DAY,
        alarmEnabled: false,
        warnBeforeMinutes: 0,
        isActive: true,
      },
      {
        title: 'Evening Entertainment',
        kind: 'EVENT',
        itemType: 'routine',
        category: 'WIND_DOWN',
        startMinutes: 1260, // 9:00 PM
        durationMinutes: 45,
        daysOfWeek: EVERY_DAY,
        alarmEnabled: false,
        warnBeforeMinutes: 0,
        isActive: true,
      },
    ],
  },
  {
    id: 'BALANCED_PRO',
    name: 'Focused Workday',
    tagline: 'Morning movement, deep priority focus, meals, and clean evening cutoff.',
    slots: [
      {
        title: 'Morning Stretch & Walk',
        kind: 'EVENT',
        itemType: 'routine',
        category: 'WORKOUT',
        startMinutes: 450, // 7:30 AM
        durationMinutes: 30,
        daysOfWeek: EVERY_DAY,
        alarmEnabled: false,
        warnBeforeMinutes: 0,
        isActive: true,
      },
      {
        title: 'Top Focus Session',
        kind: 'TASK',
        itemType: 'task',
        category: 'DEEP_WORK',
        startMinutes: 540, // 9:00 AM
        durationMinutes: 120,
        daysOfWeek: WEEKDAYS,
        alarmEnabled: true,
        warnBeforeMinutes: 5,
        isActive: true,
      },
      {
        title: 'Lunch Break',
        kind: 'EVENT',
        itemType: 'routine',
        category: 'MEAL',
        startMinutes: 750, // 12:30 PM
        durationMinutes: 45,
        daysOfWeek: EVERY_DAY,
        alarmEnabled: false,
        warnBeforeMinutes: 0,
        isActive: true,
      },
      {
        title: 'Messages & Team Sync',
        kind: 'TASK',
        itemType: 'task',
        category: 'BUSINESS',
        startMinutes: 840, // 2:00 PM
        durationMinutes: 90,
        daysOfWeek: WEEKDAYS,
        alarmEnabled: true,
        warnBeforeMinutes: 5,
        isActive: true,
      },
      {
        title: 'Dinner & Unwind',
        kind: 'EVENT',
        itemType: 'routine',
        category: 'MEAL',
        startMinutes: 1110, // 6:30 PM
        durationMinutes: 60,
        daysOfWeek: EVERY_DAY,
        alarmEnabled: false,
        warnBeforeMinutes: 0,
        isActive: true,
      },
      {
        title: 'Evening Entertainment',
        kind: 'EVENT',
        itemType: 'routine',
        category: 'WIND_DOWN',
        startMinutes: 1260, // 9:00 PM
        durationMinutes: 45,
        daysOfWeek: EVERY_DAY,
        alarmEnabled: false,
        warnBeforeMinutes: 0,
        isActive: true,
      },
    ],
  },
  {
    id: 'STUDENT_FLOW',
    name: 'Study & Life Rhythm',
    tagline: 'Classes, study sprints, gym time, meals, and restful evenings.',
    slots: [
      {
        title: 'Morning Workout',
        kind: 'EVENT',
        itemType: 'routine',
        category: 'WORKOUT',
        startMinutes: 480, // 8:00 AM
        durationMinutes: 30,
        daysOfWeek: EVERY_DAY,
        alarmEnabled: false,
        warnBeforeMinutes: 0,
        isActive: true,
      },
      {
        title: 'Main Study Sprint',
        kind: 'TASK',
        itemType: 'task',
        category: 'DEEP_WORK',
        startMinutes: 570, // 9:30 AM
        durationMinutes: 120,
        daysOfWeek: WEEKDAYS,
        alarmEnabled: true,
        warnBeforeMinutes: 5,
        isActive: true,
      },
      {
        title: 'Lunch Break',
        kind: 'EVENT',
        itemType: 'routine',
        category: 'MEAL',
        startMinutes: 750, // 12:30 PM
        durationMinutes: 45,
        daysOfWeek: EVERY_DAY,
        alarmEnabled: false,
        warnBeforeMinutes: 0,
        isActive: true,
      },
      {
        title: 'Homework & Practice',
        kind: 'TASK',
        itemType: 'task',
        category: 'DEEP_WORK',
        startMinutes: 870, // 2:30 PM
        durationMinutes: 90,
        daysOfWeek: EVERY_DAY,
        alarmEnabled: true,
        warnBeforeMinutes: 5,
        isActive: true,
      },
      {
        title: 'Personal Craft or Hobby',
        kind: 'TASK',
        itemType: 'task',
        category: 'CREATIVE',
        startMinutes: 1050, // 5:30 PM
        durationMinutes: 60,
        daysOfWeek: EVERY_DAY,
        alarmEnabled: true,
        warnBeforeMinutes: 5,
        isActive: true,
      },
      {
        title: 'Supper',
        kind: 'EVENT',
        itemType: 'routine',
        category: 'MEAL',
        startMinutes: 1140, // 7:00 PM
        durationMinutes: 45,
        daysOfWeek: EVERY_DAY,
        alarmEnabled: false,
        warnBeforeMinutes: 0,
        isActive: true,
      },
    ],
  },
];

export function buildPresetRoutineSlots(presetId: LifeTimetablePreset['id']): RoutineSlot[] {
  const preset =
    LIFE_TIMETABLE_PRESETS.find((p) => p.id === presetId) ?? LIFE_TIMETABLE_PRESETS[0];
  return preset.slots.map((slot, idx) => ({
    ...slot,
    id: `routine-${preset.id.toLowerCase()}-${idx + 1}`,
    sortOrder: idx,
  }));
}

export function buildStarterRoutinesForPersona(persona?: UserPersona): RoutineSlot[] {
  if (persona === 'ARTIST' || persona === 'FOUNDER' || persona === 'FREELANCER' || persona === 'CUSTOM') {
    return buildPresetRoutineSlots('CREATOR_BUILDER');
  }
  if (persona === 'STUDENT') {
    return buildPresetRoutineSlots('STUDENT_FLOW');
  }
  return buildPresetRoutineSlots('BALANCED_PRO');
}

export const SHORT_DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
export const FULL_DAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

export function formatRepeatDaysLabel(daysOfWeek: number[]): string {
  const unique = Array.from(new Set(daysOfWeek.filter((d) => d >= 0 && d <= 6))).sort(
    (a, b) => a - b
  );
  if (unique.length === 7) return 'Every day';
  if (unique.length === 5 && unique.every((d, i) => d === i + 1)) return 'Weekdays';
  if (unique.length === 2 && unique[0] === 0 && unique[1] === 6) return 'Weekends';
  if (unique.length === 0) return 'Paused';
  return unique.map((d) => SHORT_DAY_NAMES[d]).join(', ');
}

export function resolveRoutineTimingForWeekday(
  slot: Pick<RoutineSlot, 'startMinutes' | 'durationMinutes' | 'dayOverrides'>,
  dayOfWeek: number
): { startMinutes: number; durationMinutes: number; isCustomDayTime: boolean } {
  const override = slot.dayOverrides?.[dayOfWeek];
  if (!override || !Number.isFinite(override.startMinutes)) {
    return {
      startMinutes: slot.startMinutes,
      durationMinutes: slot.durationMinutes,
      isCustomDayTime: false,
    };
  }
  const startMinutes = Math.max(0, Math.min(1435, Math.round(override.startMinutes)));
  const durationMinutes =
    typeof override.durationMinutes === 'number' && Number.isFinite(override.durationMinutes)
      ? Math.max(5, Math.min(480, Math.round(override.durationMinutes)))
      : slot.durationMinutes;
  const isCustomDayTime =
    startMinutes !== slot.startMinutes || durationMinutes !== slot.durationMinutes;
  return { startMinutes, durationMinutes, isCustomDayTime };
}

export function setRoutineDayOverride(
  slot: RoutineSlot,
  dayOfWeek: number,
  override: { startMinutes: number; durationMinutes?: number } | null
): Pick<RoutineSlot, 'dayOverrides'> {
  const next: Record<number, { startMinutes: number; durationMinutes?: number }> = {
    ...(slot.dayOverrides ?? {}),
  };
  if (
    !override ||
    (override.startMinutes === slot.startMinutes &&
      (override.durationMinutes === undefined || override.durationMinutes === slot.durationMinutes))
  ) {
    delete next[dayOfWeek];
  } else {
    next[dayOfWeek] = {
      startMinutes: Math.max(0, Math.min(1435, Math.round(override.startMinutes))),
      ...(override.durationMinutes !== undefined
        ? { durationMinutes: Math.max(5, Math.min(480, Math.round(override.durationMinutes))) }
        : {}),
    };
  }
  return {
    dayOverrides: Object.keys(next).length > 0 ? next : undefined,
  };
}

export function removeWeekdayFromRoutine(
  slot: RoutineSlot,
  dayOfWeek: number
): Pick<RoutineSlot, 'daysOfWeek' | 'dayOverrides' | 'isActive'> {
  const nextDays = slot.daysOfWeek.filter((d) => d !== dayOfWeek);
  const nextOverrides = { ...(slot.dayOverrides ?? {}) };
  delete nextOverrides[dayOfWeek];
  return {
    daysOfWeek: nextDays,
    dayOverrides: Object.keys(nextOverrides).length > 0 ? nextOverrides : undefined,
    isActive: nextDays.length > 0 ? slot.isActive : false,
  };
}

export function excludeRoutineDate(
  slot: RoutineSlot,
  dateKey: string
): Pick<RoutineSlot, 'excludedDates'> {
  const existing = slot.excludedDates ?? [];
  if (existing.includes(dateKey)) {
    return { excludedDates: existing };
  }
  return {
    excludedDates: [...existing, dateKey].sort(),
  };
}

export function getActiveRoutinesForDate(
  routines: RoutineSlot[],
  dateKey: string
): RoutineSlot[] {
  const dayStart = dateKeyToDayStartMs(dateKey);
  const dow = new Date(dayStart).getDay();
  return routines
    .filter(
      (r) =>
        r.isActive &&
        r.daysOfWeek.includes(dow) &&
        !(r.excludedDates && r.excludedDates.includes(dateKey))
    )
    .map((r) => {
      const resolved = resolveRoutineTimingForWeekday(r, dow);
      if (
        resolved.startMinutes === r.startMinutes &&
        resolved.durationMinutes === r.durationMinutes
      ) {
        return r;
      }
      return {
        ...r,
        startMinutes: resolved.startMinutes,
        durationMinutes: resolved.durationMinutes,
      };
    })
    .sort((a, b) => a.startMinutes - b.startMinutes || a.sortOrder - b.sortOrder);
}

export interface TimelineBarItemInput {
  id: string;
  title: string;
  startMs: number;
  endMs: number;
  category: RoutineCategory;
  isCompleted: boolean;
  isActive: boolean;
}

export interface DayTimelineBarSegment {
  id: string;
  title: string;
  leftPct: number;
  widthPct: number;
  color: string;
  isCompleted: boolean;
  isActive: boolean;
  timeRangeLabel: string;
}

export interface DayTimelineBarSummary {
  segments: DayTimelineBarSegment[];
  nowMarkerPct: number | null;
  spanStartLabel: string;
  spanEndLabel: string;
  scheduledMinutes: number;
  spanMinutes: number;
  fillPct: number;
}

export function computeDayTimelineBar(
  items: TimelineBarItemInput[],
  dateKey: string,
  wakeMinutes: number,
  sleepMinutes: number,
  nowMs: number,
  isToday: boolean
): DayTimelineBarSummary {
  const dayStartMs = dateKeyToDayStartMs(dateKey);
  const safeWake = Math.max(240, Math.min(720, wakeMinutes || 450)); // default 7:30 AM
  // If user sleeps after midnight (e.g. 1 AM = 60m), treat awake span through midnight (1440)
  const rawSleep = sleepMinutes && sleepMinutes > safeWake ? sleepMinutes : 1380;
  const safeSleep = Math.max(safeWake + 360, Math.min(1440, rawSleep));

  let spanStartMs = dayStartMs + safeWake * MS_PER_MIN;
  let spanEndMs = dayStartMs + safeSleep * MS_PER_MIN;

  for (const item of items) {
    if (item.startMs < spanStartMs && item.startMs >= dayStartMs) {
      spanStartMs = Math.max(dayStartMs, item.startMs - 15 * MS_PER_MIN);
    }
    if (item.endMs > spanEndMs && item.endMs <= dayStartMs + 1440 * MS_PER_MIN) {
      spanEndMs = Math.min(dayStartMs + 1440 * MS_PER_MIN, item.endMs + 15 * MS_PER_MIN);
    }
  }

  const totalSpanMs = Math.max(60 * MS_PER_MIN, spanEndMs - spanStartMs);

  let scheduledMinutes = 0;
  const segments: DayTimelineBarSegment[] = items
    .filter((i) => i.endMs > i.startMs)
    .map((item) => {
      const clampedStart = Math.max(spanStartMs, item.startMs);
      const clampedEnd = Math.min(spanEndMs, item.endMs);
      const durMs = Math.max(0, clampedEnd - clampedStart);
      scheduledMinutes += Math.round((item.endMs - item.startMs) / MS_PER_MIN);
      const leftPct = ((clampedStart - spanStartMs) / totalSpanMs) * 100;
      const widthPct = Math.max(2.2, (durMs / totalSpanMs) * 100);
      return {
        id: item.id,
        title: item.title,
        leftPct: Math.min(97.5, Math.max(0, leftPct)),
        widthPct: Math.min(100 - leftPct, widthPct),
        color: ROUTINE_CATEGORY_META[item.category]?.color ?? '#5B4BE7',
        isCompleted: item.isCompleted,
        isActive: item.isActive,
        timeRangeLabel: `${formatTimeShort(item.startMs)} - ${formatTimeShort(item.endMs)}`,
      };
    });

  let nowMarkerPct: number | null = null;
  if (isToday && nowMs >= spanStartMs && nowMs <= spanEndMs) {
    nowMarkerPct = ((nowMs - spanStartMs) / totalSpanMs) * 100;
  }

  const spanMinutes = Math.round(totalSpanMs / MS_PER_MIN);
  const fillPct = Math.min(100, Math.round((scheduledMinutes / Math.max(1, spanMinutes)) * 100));

  return {
    segments,
    nowMarkerPct,
    spanStartLabel: formatTimeShort(spanStartMs),
    spanEndLabel: formatTimeShort(spanEndMs),
    scheduledMinutes,
    spanMinutes,
    fillPct,
  };
}

export interface Day24HourLoopProgress {
  elapsedMinutes: number;
  remainingMinutes: number;
  pctOfDay: number;
  clockLabel: string;
}

/**
 * Pure 24-hour continuous day loop calculator (00:00 -> 24:00).
 * Always advances with the live clock regardless of whether the user taps Start.
 */
export function compute24HourLoopProgress(
  nowMs: number,
  dateKey: string
): Day24HourLoopProgress {
  const dayStartMs = dateKeyToDayStartMs(dateKey);
  const rawElapsedMinutes = (nowMs - dayStartMs) / MS_PER_MIN;
  const elapsedMinutes = Math.max(0, Math.min(1440, Math.floor(rawElapsedMinutes)));
  const remainingMinutes = Math.max(0, 1440 - elapsedMinutes);
  const pctOfDay = Math.max(0, Math.min(100, Math.round((elapsedMinutes / 1440) * 100)));
  return {
    elapsedMinutes,
    remainingMinutes,
    pctOfDay,
    clockLabel: formatTimeShort(nowMs),
  };
}

export interface ExecutionSlot {
  id: string;
  key: string; // stable unique key per day e.g. blockId or routineId:dateKey
  title: string;
  kind: 'BLOCK' | 'EVENT' | 'ROUTINE';
  itemType?: TimelineItemType;
  category: RoutineCategory;
  startMs: number;
  endMs: number;
  alarmEnabled: boolean;
  warnBeforeMinutes: number;
  isCompleted: boolean;
  isMissed?: boolean;
  blockId?: string;
  taskId?: string;
  routineId?: string;
}

export interface AutopilotEvaluation {
  currentSlot: ExecutionSlot | null;
  nextSlot: ExecutionSlot | null;
  minutesUntilNext: number | null;
  minutesLeftInCurrent: number | null;
  startPingSlot: ExecutionSlot | null;
  endAlarmSlot: ExecutionSlot | null;
  headsUpWarningSlot: ExecutionSlot | null;
}

function resolveSlotType(slot: ExecutionSlot): TimelineItemType {
  return (
    slot.itemType ??
    classifyTimelineItemType({
      title: slot.title,
      kind: slot.kind,
      category: slot.category,
    })
  );
}

/**
 * Pure continuous 24-hour execution evaluator. Runs every second/tick with strict
 * 3-category separation:
 * - `anchor`  (Wake Up / Sleep): fires a gentle dismissible Reminder Ping ONLY at its single time.
 * - `routine` (Meals / Workout / Entertainment): NEVER fires harsh alarms or Focus Timer popups.
 * - `task`    (Work / School / Business / Goals): full start ping, heads-up warning, and end check-in.
 */
export function evaluateAutopilotTick(
  slots: ExecutionSlot[],
  nowMs: number,
  options: {
    autopilotEnabled: boolean;
    activeFocusBlockId?: string | null;
    dismissedStartKeys: ReadonlySet<string>;
    dismissedEndKeys?: ReadonlySet<string>;
    warnedEndKeys: ReadonlySet<string>;
    snoozedUntilMs?: ReadonlyMap<string, number>;
  }
): AutopilotEvaluation {
  const sorted = [...slots].sort((a, b) => a.startMs - b.startMs);
  const isBanked = (s: ExecutionSlot) => s.isCompleted || Boolean(s.isMissed);
  const isTask = (s: ExecutionSlot) => resolveSlotType(s) === 'task';

  const currentSlot =
    sorted.find((s) => isTask(s) && !isBanked(s) && nowMs >= s.startMs && nowMs < s.endMs) ?? null;

  const nextSlot =
    sorted.find(
      (s) => isTask(s) && !isBanked(s) && s.startMs > nowMs && s.id !== currentSlot?.id
    ) ?? null;

  const minutesUntilNext = nextSlot
    ? Math.max(1, Math.ceil((nextSlot.startMs - nowMs) / MS_PER_MIN))
    : null;

  const minutesLeftInCurrent = currentSlot
    ? Math.max(1, Math.ceil((currentSlot.endMs - nowMs) / MS_PER_MIN))
    : null;

  let startPingSlot: ExecutionSlot | null = null;
  let endAlarmSlot: ExecutionSlot | null = null;
  let headsUpWarningSlot: ExecutionSlot | null = null;

  if (options.autopilotEnabled) {
    // 1. Start Ping: gentle Reminder Ping for Day Anchors, standard Start Ping for Focus Tasks.
    //    Daily Routines / Life Perks NEVER fire harsh start alarms.
    for (const slot of sorted) {
      if (isBanked(slot) || !slot.alarmEnabled) continue;
      const slotType = resolveSlotType(slot);
      if (slotType === 'routine') continue;
      if (slot.blockId && options.activeFocusBlockId === slot.blockId) continue;
      if (options.dismissedStartKeys.has(slot.key)) continue;

      const snoozeTarget = options.snoozedUntilMs?.get(slot.key);
      const effectiveStartMs = snoozeTarget ?? slot.startMs;

      if (slotType === 'anchor') {
        if (nowMs >= effectiveStartMs && nowMs < effectiveStartMs + 2 * MS_PER_MIN) {
          startPingSlot = slot;
          break;
        }
      } else if (
        nowMs >= effectiveStartMs &&
        nowMs < effectiveStartMs + 2 * MS_PER_MIN &&
        nowMs < slot.endMs
      ) {
        startPingSlot = slot;
        break;
      }
    }

    // 2. End-of-Slot Banking Alarm: Focus Tasks ONLY (never Anchors or Lifestyle Routines)
    //    Strictly fires ONLY when the task's scheduled end time is actually due, never before.
    if (!startPingSlot) {
      for (const slot of sorted) {
        if (isBanked(slot) || !slot.alarmEnabled) continue;
        if (resolveSlotType(slot) !== 'task') continue;
        if (slot.endMs <= slot.startMs) continue;
        if (slot.blockId && options.activeFocusBlockId === slot.blockId) continue;
        if (options.dismissedEndKeys?.has(slot.key)) continue;

        const snoozeEndTarget = options.snoozedUntilMs?.get(`end:${slot.key}`);
        const effectiveEndMs = Math.max(slot.endMs, snoozeEndTarget ?? slot.endMs);

        if (nowMs >= effectiveEndMs && nowMs < effectiveEndMs + 2 * MS_PER_MIN) {
          endAlarmSlot = slot;
          break;
        }
      }
    }

    // 3. Heads-Up Warning: Focus Tasks ONLY
    if (
      currentSlot &&
      resolveSlotType(currentSlot) === 'task' &&
      currentSlot.alarmEnabled &&
      currentSlot.warnBeforeMinutes > 0 &&
      !options.warnedEndKeys.has(currentSlot.key)
    ) {
      const remainingMs = currentSlot.endMs - nowMs;
      const warnWindowMs = currentSlot.warnBeforeMinutes * MS_PER_MIN;
      if (
        remainingMs > 0 &&
        remainingMs <= warnWindowMs &&
        currentSlot.endMs - currentSlot.startMs > warnWindowMs
      ) {
        headsUpWarningSlot = currentSlot;
      }
    }
  }

  return {
    currentSlot,
    nextSlot,
    minutesUntilNext,
    minutesLeftInCurrent,
    startPingSlot,
    endAlarmSlot,
    headsUpWarningSlot,
  };
}

/**
 * Merges fixed calendar events with the user's active repeating daily routines
 * (Wake up, Workout, Breakfast, Lunch, Dinner, Wind down, etc.) for a given date
 * so EDF auto-scheduling NEVER places new tasks on top of daily essentials.
 */
export function buildProtectedBusyEventsForDate(
  events: import('./types').FixedEvent[],
  routines: RoutineSlot[] | undefined,
  dateKey: string,
  ianaTimezone = 'UTC',
  useUserTimezone = false
): import('./types').FixedEvent[] {
  const activeRoutines = getActiveRoutinesForDate(routines ?? [], dateKey);
  if (activeRoutines.length === 0) return events;

  const dayStartMs = useUserTimezone
    ? zonedDateKeyToDayStartMs(dateKey, ianaTimezone)
    : dateKeyToDayStartMs(dateKey);
  const existingTitlesOnDate = new Set<string>();
  for (const ev of events) {
    if (ev.startAt.slice(0, 10) === dateKey || Math.abs(new Date(ev.startAt).getTime() - dayStartMs) < 24 * 60 * MS_PER_MIN) {
      existingTitlesOnDate.add(ev.title.trim().toLowerCase());
    }
  }

  const protectedRoutineEvents: import('./types').FixedEvent[] = [];
  for (const slot of activeRoutines) {
    if (existingTitlesOnDate.has(slot.title.trim().toLowerCase())) continue;
    const startMs = dayStartMs + slot.startMinutes * MS_PER_MIN;
    const endMs = startMs + slot.durationMinutes * MS_PER_MIN;
    const hh = String(Math.floor(slot.startMinutes / 60)).padStart(2, '0');
    const mm = String(slot.startMinutes % 60).padStart(2, '0');
    protectedRoutineEvents.push({
      id: `routine-busy:${slot.id}:${dateKey}`,
      title: slot.title,
      category:
        slot.category === 'MEAL'
          ? 'LUNCH'
          : slot.category === 'MEETING'
            ? 'MEETING'
            : slot.category === 'WIND_DOWN'
              ? 'BREAK'
              : 'OTHER',
      startAt: new Date(startMs).toISOString(),
      endAt: new Date(endMs).toISOString(),
      originIanaTz: ianaTimezone,
      localWallStart: `${hh}:${mm}`,
      isLocked: true,
    });
  }

  return [...events, ...protectedRoutineEvents];
}

/**
 * Checks if a proposed [startMs, endMs) time window conflicts with any protected
 * daily essential event or repeating routine on the given date.
 */
export function findConflictingRoutineOrEvent(
  startMs: number,
  endMs: number,
  events: import('./types').FixedEvent[],
  routines: RoutineSlot[] | undefined,
  dateKey: string,
  ianaTimezone?: string,
  useUserTimezone = false
): { title: string; startMs: number; endMs: number } | null {
  const protectedEvents = buildProtectedBusyEventsForDate(
    events,
    routines,
    dateKey,
    ianaTimezone ?? 'UTC',
    useUserTimezone
  );
  for (const ev of protectedEvents) {
    const evStart = new Date(ev.startAt).getTime();
    const evEnd = new Date(ev.endAt).getTime();
    if (startMs < evEnd && endMs > evStart) {
      return { title: ev.title, startMs: evStart, endMs: evEnd };
    }
  }
  return null;
}

