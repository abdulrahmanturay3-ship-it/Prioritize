import { dateKeyToDayStartMs } from './scheduler';
import type {
  EventCategory,
  RoutineCategory,
  TimelineItemType,
  UserSettings,
} from './types';

const MS_PER_MIN = 60_000;

export type AnchorRole = 'wake' | 'sleep';
export type RoutineFlavor = 'meal' | 'workout' | 'entertainment' | 'care';

const ANCHOR_TITLE_RE =
  /\b(wake\s*up|waking\s*up|wake\b|morning\s+wake|bedtime|go\s+to\s+sleep|sleep|wind\s*down\s*&\s*sleep|lights\s*out)\b/i;

const WAKE_TITLE_RE = /\b(wake\s*up|waking\s*up|wake\b|morning\s+wake)\b/i;

const ROUTINE_MEAL_RE =
  /\b(breakfast|brunch|lunch|dinner|supper|meal|eat\s+food|snack|coffee\s+break|hydration)\b/i;

const ROUTINE_WORKOUT_RE =
  /\b(workout|work\s*out|gym|exercise|stretch|morning\s+walk|evening\s+walk|go\s+for\s+a\s+walk|daily\s+walk|jog|run\b|yoga|pilates|cardio|lift|training\s+session|mobility)\b/i;

const ROUTINE_ENTERTAINMENT_RE =
  /\b(entertainment|movie|movies|netflix|gaming|video\s+games|tv\s+show|anime|chill|relax|leisure|unwind|wind\s*down|free\s+time|read\s+for\s+fun|music\s+break|hang\s*out)\b/i;

const ROUTINE_CARE_RE =
  /\b(family\s+time|recharge|break\b|rest\b|nap\b|shower|skincare|meditat|journal|personal\s+care|morning\s+tea|tea\s*&\s*start|coffee\s*&\s*start)\b/i;

export interface TimelineClassificationInput {
  title: string;
  kind?: 'BLOCK' | 'EVENT' | 'REPEAT' | 'ROUTINE' | 'TASK';
  category?: RoutineCategory | EventCategory;
  explicitType?: TimelineItemType;
}

/**
 * Classifies any timeline entry into one of 3 canonical Prioritize categories:
 * - `'anchor'`  : Wake Up & Sleep boundary markers (single timestamp, no duration)
 * - `'routine'` : Daily life routines / perks (Breakfast, Lunch, Supper, Workout, Entertainment)
 * - `'task'`    : Actionable focus work (Work, School, Business, Personal Goals)
 */
export function classifyTimelineItemType(
  input: TimelineClassificationInput
): TimelineItemType {
  if (input.explicitType) return input.explicitType;

  const title = input.title.trim();

  // 1. Day Anchors: Wake Up & Sleep boundaries
  if (ANCHOR_TITLE_RE.test(title)) {
    return 'anchor';
  }

  // 2. Lifestyle Routines / Life Perks
  if (
    ROUTINE_MEAL_RE.test(title) ||
    ROUTINE_WORKOUT_RE.test(title) ||
    ROUTINE_ENTERTAINMENT_RE.test(title) ||
    ROUTINE_CARE_RE.test(title)
  ) {
    return 'routine';
  }

  if (
    input.category === 'MEAL' ||
    input.category === 'WORKOUT' ||
    input.category === 'WIND_DOWN' ||
    input.category === 'LUNCH' ||
    input.category === 'BREAK'
  ) {
    return 'routine';
  }

  // Repeating slots explicitly tagged as EVENT (non-meeting) default to lifestyle routines
  if (
    (input.kind === 'REPEAT' || input.kind === 'ROUTINE') &&
    input.category !== 'DEEP_WORK' &&
    input.category !== 'BUSINESS' &&
    input.category !== 'CREATIVE' &&
    input.category !== 'MEETING'
  ) {
    return 'routine';
  }

  // 3. Focus Tasks (Work, School, Business, Meetings, Personal Goals)
  return 'task';
}

export function getAnchorRole(title: string, anchorRole?: AnchorRole): AnchorRole {
  if (anchorRole) return anchorRole;
  return WAKE_TITLE_RE.test(title) ? 'wake' : 'sleep';
}

export function getRoutineFlavor(
  title: string,
  category?: RoutineCategory | EventCategory
): RoutineFlavor {
  if (category === 'MEAL' || category === 'LUNCH' || ROUTINE_MEAL_RE.test(title)) {
    return 'meal';
  }
  if (category === 'WORKOUT' || ROUTINE_WORKOUT_RE.test(title)) {
    return 'workout';
  }
  if (ROUTINE_ENTERTAINMENT_RE.test(title)) {
    return 'entertainment';
  }
  return 'care';
}

export function getRoutineFlavorLabel(flavor: RoutineFlavor): string {
  switch (flavor) {
    case 'meal':
      return 'Meal';
    case 'workout':
      return 'Movement';
    case 'entertainment':
      return 'Life Perk';
    default:
      return 'Daily Care';
  }
}

export interface DayBoundaryAnchor {
  id: string;
  key: string;
  itemType: 'anchor';
  anchorRole: AnchorRole;
  title: string;
  timeMs: number;
  minutesFromMidnight: number;
  isNextDay?: boolean;
}

function normalizeMinutesOfDay(value: number): number {
  const rounded = Math.round(value);
  return ((rounded % 1440) + 1440) % 1440;
}

/**
 * Generates the sleek start-of-day (Wake Up) and end-of-day (Wind Down & Sleep)
 * point-in-time boundary markers from the user's wake & sleep times.
 * Supports full 24-hour schedules, including night-owl bedtimes after midnight
 * (e.g. 12:30 AM, 1:00 AM, 2:00 AM, 5:00 AM) without clamping to 6:00 PM.
 */
export function buildDayBoundaryAnchors(
  user: Pick<UserSettings, 'wakeMinutes' | 'sleepMinutes'>,
  dateKey: string
): DayBoundaryAnchor[] {
  const dayStartMs = dateKeyToDayStartMs(dateKey);
  const wakeMin =
    typeof user.wakeMinutes === 'number' && Number.isFinite(user.wakeMinutes)
      ? normalizeMinutesOfDay(user.wakeMinutes)
      : 420; // 7:00 AM default
  const sleepMin =
    typeof user.sleepMinutes === 'number' && Number.isFinite(user.sleepMinutes)
      ? normalizeMinutesOfDay(user.sleepMinutes)
      : 1380; // 11:00 PM default

  // If bedtime is at or before wake time on a 24h clock (e.g. wake 8 AM, sleep 1 AM),
  // place the Wind Down & Sleep marker at the end of this waking day (after midnight).
  const isNextDay = sleepMin <= wakeMin;
  const sleepOffsetMinutes = isNextDay ? sleepMin + 1440 : sleepMin;

  return [
    {
      id: `anchor-wake:${dateKey}`,
      key: `anchor:wake:${dateKey}`,
      itemType: 'anchor',
      anchorRole: 'wake',
      title: 'Wake Up',
      timeMs: dayStartMs + wakeMin * MS_PER_MIN,
      minutesFromMidnight: wakeMin,
      isNextDay: false,
    },
    {
      id: `anchor-sleep:${dateKey}`,
      key: `anchor:sleep:${dateKey}`,
      itemType: 'anchor',
      anchorRole: 'sleep',
      title: 'Wind Down & Sleep',
      timeMs: dayStartMs + sleepOffsetMinutes * MS_PER_MIN,
      minutesFromMidnight: sleepMin,
      isNextDay,
    },
  ];
}

/** Only Focus Tasks count toward daily "Tasks Completed" metrics. */
export function shouldCountTowardDailyTasks(itemType: TimelineItemType): boolean {
  return itemType === 'task';
}

/** Only Focus Tasks can launch the Focus Timer, Time-Up Alarm, or task completion modal. */
export function shouldAllowFocusTimer(itemType: TimelineItemType): boolean {
  return itemType === 'task';
}

/** Only Focus Tasks enter the "Did you do X?" check-in queue or missed/rebalance tracking. */
export function shouldTrackMissedOrCheckIn(itemType: TimelineItemType): boolean {
  return itemType === 'task';
}

/** Day Anchors fire a gentle, dismissible Reminder Ping only (never Focus Timer or end alarm). */
export function shouldFireGentleAnchorPing(itemType: TimelineItemType): boolean {
  return itemType === 'anchor';
}
