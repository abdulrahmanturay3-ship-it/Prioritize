import type { FocusSessionRecord, Habit, HabitCategory, HabitLog, RoutineSlot } from './types';
import { addDaysToDateKey, dateKeyToDayStartMs } from './scheduler';

export interface HabitStreakStats {
  habit: Habit;
  completedToday: boolean;
  todayCount: number;
  currentStreak: number;
  bestStreak: number;
  last7Days: Array<{ dateKey: string; done: boolean; scheduled: boolean }>;
  completionRate7d: number;
}

export interface FreeTimeGap {
  id: string;
  startMs: number;
  endMs: number;
  durationMinutes: number;
}

export const HABIT_CATEGORY_META: Record<
  HabitCategory,
  { label: string; bg: string; text: string; accent: string }
> = {
  HEALTH: { label: 'Health', bg: '#E7F8EF', text: '#166534', accent: '#1E7A4F' },
  FITNESS: { label: 'Fitness', bg: '#FFF4E0', text: '#9A3412', accent: '#D97706' },
  FOCUS: { label: 'Focus', bg: '#ECE9FF', text: '#4332C8', accent: '#5B4BE7' },
  CREATIVE: { label: 'Creative', bg: '#FCE7F3', text: '#9D174D', accent: '#DB2777' },
  MINDFUL: { label: 'Calm', bg: '#E0F2FE', text: '#075985', accent: '#0284C7' },
  OTHER: { label: 'Daily', bg: '#F3F4F6', text: '#374151', accent: '#4B5563' },
};

export function createStarterHabits(): Habit[] {
  return [
    {
      id: 'habit-water',
      title: 'Drink 2L water',
      category: 'HEALTH',
      icon: 'droplets',
      targetPerDay: 1,
      daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
      reminderMinutes: 540,
      isActive: true,
      sortOrder: 0,
    },
    {
      id: 'habit-move',
      title: 'Move body 20m',
      category: 'FITNESS',
      icon: 'dumbbell',
      targetPerDay: 1,
      daysOfWeek: [1, 2, 3, 4, 5, 6],
      reminderMinutes: 480,
      isActive: true,
      sortOrder: 1,
    },
    {
      id: 'habit-read',
      title: 'Read or learn 15m',
      category: 'FOCUS',
      icon: 'book',
      targetPerDay: 1,
      daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
      reminderMinutes: 1230,
      isActive: true,
      sortOrder: 2,
    },
    {
      id: 'habit-noscreen',
      title: 'Screen-free wind down',
      category: 'MINDFUL',
      icon: 'moon',
      targetPerDay: 1,
      daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
      reminderMinutes: 1290,
      isActive: true,
      sortOrder: 3,
    },
  ];
}

export function getDayOfWeekFromDateKey(dateKey: string): number {
  return new Date(dateKeyToDayStartMs(dateKey)).getDay();
}

export function isHabitScheduledOnDate(habit: Habit, dateKey: string): boolean {
  if (!habit.isActive) return false;
  const dow = getDayOfWeekFromDateKey(dateKey);
  return habit.daysOfWeek.includes(dow);
}

/**
 * Pure habit streak and 7-day consistency engine.
 * Respects each habit's active days of week (e.g., weekdays-only habits don't break on Sunday).
 */
export function computeHabitStreak(
  habit: Habit,
  logs: HabitLog[],
  todayKey: string
): HabitStreakStats {
  const habitLogMap = new Map<string, number>();
  for (const log of logs) {
    if (log.habitId !== habit.id) continue;
    habitLogMap.set(log.localDate, (habitLogMap.get(log.localDate) ?? 0) + log.completedCount);
  }

  const todayCount = habitLogMap.get(todayKey) ?? 0;
  const completedToday = todayCount >= Math.max(1, habit.targetPerDay);

  // Current streak walking backward from today (if today isn't done yet, allow yesterday to keep streak alive)
  let currentStreak = 0;
  for (let offset = 0; offset < 90; offset += 1) {
    const dk = addDaysToDateKey(todayKey, -offset);
    const scheduled = isHabitScheduledOnDate(habit, dk);
    const done = (habitLogMap.get(dk) ?? 0) >= Math.max(1, habit.targetPerDay);

    if (done) {
      currentStreak += 1;
    } else if (offset === 0) {
      // Today is still in progress; check yesterday before breaking
      continue;
    } else if (!scheduled) {
      // Rest day does not break streak
      continue;
    } else {
      break;
    }
  }

  // Best streak over the last 90 days
  let bestStreak = currentStreak;
  let running = 0;
  for (let offset = 89; offset >= 0; offset -= 1) {
    const dk = addDaysToDateKey(todayKey, -offset);
    const scheduled = isHabitScheduledOnDate(habit, dk);
    const done = (habitLogMap.get(dk) ?? 0) >= Math.max(1, habit.targetPerDay);
    if (done) {
      running += 1;
      if (running > bestStreak) bestStreak = running;
    } else if (scheduled) {
      running = 0;
    }
  }

  const last7Days = [-6, -5, -4, -3, -2, -1, 0].map((offset) => {
    const dateKey = addDaysToDateKey(todayKey, offset);
    const scheduled = isHabitScheduledOnDate(habit, dateKey);
    const done = (habitLogMap.get(dateKey) ?? 0) >= Math.max(1, habit.targetPerDay);
    return { dateKey, done, scheduled };
  });

  const scheduledDays7 = last7Days.filter((d) => d.scheduled || d.done).length;
  const completedDays7 = last7Days.filter((d) => d.done).length;
  const completionRate7d =
    scheduledDays7 === 0 ? 0 : Math.round((completedDays7 / scheduledDays7) * 100);

  return {
    habit,
    completedToday,
    todayCount,
    currentStreak,
    bestStreak,
    last7Days,
    completionRate7d,
  };
}

/**
 * Overall daily execution streak across habits, completed routines, and focus sessions.
 * A day counts as active if the user logged at least 1 completed habit, routine, or focus session.
 */
export function computeOverallExecutionStreak(
  habitLogs: HabitLog[],
  focusSessions: FocusSessionRecord[],
  todayKey: string
): { currentStreak: number; activeDaysLast30: number } {
  const activeDates = new Set<string>();
  for (const log of habitLogs) {
    if (log.completedCount > 0) activeDates.add(log.localDate);
  }
  for (const sess of focusSessions) {
    if (sess.outcome === 'COMPLETED' || sess.actualMinutes >= 5) {
      activeDates.add(sess.localDate);
    }
  }

  let currentStreak = 0;
  for (let offset = 0; offset < 90; offset += 1) {
    const dk = addDaysToDateKey(todayKey, -offset);
    if (activeDates.has(dk)) {
      currentStreak += 1;
    } else if (offset === 0) {
      continue;
    } else {
      break;
    }
  }

  let activeDaysLast30 = 0;
  for (let offset = 0; offset < 30; offset += 1) {
    if (activeDates.has(addDaysToDateKey(todayKey, -offset))) {
      activeDaysLast30 += 1;
    }
  }

  return { currentStreak, activeDaysLast30 };
}

/**
 * Finds meaningful open breathing gaps (>= minGapMinutes) between sorted timeline intervals
 * inside the user's waking window so Today can display clickable "+ Fill gap" cards.
 */
export function computeFreeTimeGaps(
  intervals: Array<{ startMs: number; endMs: number }>,
  dateKey: string,
  wakeMinutes: number,
  sleepMinutes: number,
  minGapMinutes = 25
): FreeTimeGap[] {
  if (intervals.length === 0) return [];
  const dayStart = dateKeyToDayStartMs(dateKey);
  const windowStart = dayStart + wakeMinutes * 60_000;
  const windowEnd = dayStart + Math.max(wakeMinutes + 60, sleepMinutes) * 60_000;

  const sorted = [...intervals]
    .filter((i) => i.endMs > i.startMs)
    .sort((a, b) => a.startMs - b.startMs);

  // Merge overlapping intervals first
  const merged: Array<{ startMs: number; endMs: number }> = [];
  for (const item of sorted) {
    const clampedStart = Math.max(windowStart, item.startMs);
    const clampedEnd = Math.min(windowEnd, item.endMs);
    if (clampedEnd <= clampedStart) continue;
    const prev = merged[merged.length - 1];
    if (prev && clampedStart <= prev.endMs) {
      prev.endMs = Math.max(prev.endMs, clampedEnd);
    } else {
      merged.push({ startMs: clampedStart, endMs: clampedEnd });
    }
  }

  const gaps: FreeTimeGap[] = [];
  for (let i = 0; i < merged.length - 1; i += 1) {
    const gapStart = merged[i].endMs;
    const gapEnd = merged[i + 1].startMs;
    const mins = Math.round((gapEnd - gapStart) / 60_000);
    if (mins >= minGapMinutes) {
      gaps.push({
        id: `gap-${gapStart}-${gapEnd}`,
        startMs: gapStart,
        endMs: gapEnd,
        durationMinutes: mins,
      });
    }
  }
  return gaps;
}

export function getActiveHabitsForDate(habits: Habit[], dateKey: string): Habit[] {
  return habits
    .filter((h) => isHabitScheduledOnDate(h, dateKey))
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

export function buildCompletedRoutineKeySet(
  habitLogs: HabitLog[],
  routines: RoutineSlot[]
): Set<string> {
  const validIds = new Set(routines.map((r) => r.id));
  const set = new Set<string>();
  for (const log of habitLogs) {
    if (log.routineId && log.completedCount > 0 && validIds.has(log.routineId)) {
      set.add(`${log.routineId}:${log.localDate}`);
    }
  }
  return set;
}
