import type {
  FocusSessionRecord,
  Habit,
  HabitLog,
  RoutineCategory,
  RoutineSlot,
  ScheduleBlock,
} from './types';
import {
  DIFFICULTY_LABELS,
  summarizeExecutionLearning,
  type TaskDifficultyTag,
  type TaskFeedbackEntry,
} from './executionLearning';
import { parseHabitScheduleMeta } from './habitEngine';
import { addDaysToDateKey } from './scheduler';

export interface LearnedRoutineSuggestion {
  id: string;
  source: 'HABIT_STREAK' | 'REPEATED_FOCUS' | 'RHYTHM_SHIFT';
  title: string;
  reason: string;
  category: RoutineCategory;
  kind: 'TASK' | 'EVENT';
  startMinutes: number;
  durationMinutes: number;
  daysOfWeek: number[];
  confidenceLabel: string;
}

export interface FrictionBreakdownItem {
  tag: TaskDifficultyTag;
  label: string;
  count: number;
  pct: number;
}

export interface FrictionInsightsSummary {
  totalObservations: number;
  winsHeadline: string;
  whatWorked: string[];
  frictionBreakdown: FrictionBreakdownItem[];
  missedBlocksCount: number;
  topObstacle: string | null;
  nextWeekAdjustment: string;
}

function normalizeKey(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function formatMinutes12h(minutes: number): string {
  const clamped = Math.max(0, Math.min(1439, Math.round(minutes)));
  const h24 = Math.floor(clamped / 60);
  const m = clamped % 60;
  const suffix = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

function mapHabitCategoryToRoutineCategory(category: Habit['category']): RoutineCategory {
  switch (category) {
    case 'FITNESS':
      return 'WORKOUT';
    case 'CREATIVE':
      return 'CREATIVE';
    case 'FOCUS':
      return 'DEEP_WORK';
    case 'MINDFUL':
      return 'WIND_DOWN';
    case 'HEALTH':
      return 'OTHER';
    default:
      return 'OTHER';
  }
}

function roundTo15Min(minutes: number): number {
  return Math.max(360, Math.min(1380, Math.round(minutes / 15) * 15));
}

function extractLocalMinutesFromIso(iso: string): number | null {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.getHours() * 60 + d.getMinutes();
}

/**
 * Pure deterministic pattern learner:
 * Inspects recent habits, focus sessions, and wake timing to suggest locking real
 * repeated behaviors into the user's repeating daily routine with 1 tap.
 */
export function detectLearnedRoutineSuggestions(input: {
  habits: Habit[];
  habitLogs: HabitLog[];
  focusSessions: FocusSessionRecord[];
  existingRoutines: RoutineSlot[];
  wakeMinutes?: number;
  todayKey: string;
}): LearnedRoutineSuggestion[] {
  const { habits, habitLogs, focusSessions, existingRoutines, wakeMinutes = 450, todayKey } = input;
  const existingTitles = new Set(
    existingRoutines.filter((r) => r.isActive).map((r) => normalizeKey(r.title))
  );
  const suggestions: LearnedRoutineSuggestion[] = [];
  const cutoff14 = addDaysToDateKey(todayKey, -13);

  // Rule 1: Consistent Habit (>= 3 completions in last 14 days) not yet a routine
  for (const habit of habits) {
    if (!habit.isActive) continue;
    const normTitle = normalizeKey(habit.title);
    if (!normTitle || existingTitles.has(normTitle)) continue;

    const recentLogs = habitLogs.filter(
      (l) =>
        l.habitId === habit.id &&
        l.completedCount > 0 &&
        l.localDate >= cutoff14 &&
        l.localDate <= todayKey
    );
    const uniqueDays = new Set(recentLogs.map((l) => l.localDate));
    if (uniqueDays.size < 3) continue;

    const meta = parseHabitScheduleMeta(habit);
    let suggestedStart = meta.reminderMinutes;
    if (suggestedStart === null) {
      const logMins = recentLogs
        .map((l) => extractLocalMinutesFromIso(l.completedAt))
        .filter((m): m is number => m !== null);
      suggestedStart =
        logMins.length > 0
          ? roundTo15Min(logMins.reduce((a, b) => a + b, 0) / logMins.length)
          : 540;
    }

    const duration = meta.durationMinutes ?? 30;
    suggestions.push({
      id: `learn-habit-${habit.id}`,
      source: 'HABIT_STREAK',
      title: habit.title,
      reason: `You completed "${habit.title}" ${uniqueDays.size} times in the last 2 weeks. Lock it into your timetable at ${formatMinutes12h(suggestedStart)}?`,
      category: mapHabitCategoryToRoutineCategory(habit.category),
      kind: 'TASK',
      startMinutes: suggestedStart,
      durationMinutes: duration,
      daysOfWeek: habit.daysOfWeek.length > 0 ? habit.daysOfWeek : [0, 1, 2, 3, 4, 5, 6],
      confidenceLabel: `${uniqueDays.size} days logged`,
    });
    existingTitles.add(normTitle);
  }

  // Rule 2: Repeated Focus Session title (>= 2 sessions) not yet a routine
  const byFocusTitle = new Map<string, FocusSessionRecord[]>();
  for (const sess of focusSessions) {
    if (sess.outcome === 'DEFERRED' || sess.actualMinutes < 10) continue;
    const key = normalizeKey(sess.title);
    if (!key || existingTitles.has(key)) continue;
    const list = byFocusTitle.get(key) ?? [];
    list.push(sess);
    byFocusTitle.set(key, list);
  }

  for (const [normKey, list] of byFocusTitle.entries()) {
    if (list.length < 2) continue;
    const sample = list[0];
    const startTimes = list
      .map((s) => {
        const endMin = extractLocalMinutesFromIso(s.completedAt);
        return endMin !== null ? Math.max(0, endMin - s.actualMinutes) : null;
      })
      .filter((m): m is number => m !== null);

    const avgStart =
      startTimes.length > 0
        ? roundTo15Min(startTimes.reduce((a, b) => a + b, 0) / startTimes.length)
        : 600;
    const avgDuration = Math.max(
      15,
      Math.min(
        180,
        Math.round(list.reduce((sum, s) => sum + s.actualMinutes, 0) / list.length / 5) * 5
      )
    );

    suggestions.push({
      id: `learn-focus-${normKey.replace(/\s+/g, '-')}`,
      source: 'REPEATED_FOCUS',
      title: sample.title,
      reason: `You focused on "${sample.title}" ${list.length} times (~${avgDuration}m each). Protect it around ${formatMinutes12h(avgStart)}?`,
      category: 'DEEP_WORK',
      kind: 'TASK',
      startMinutes: avgStart,
      durationMinutes: avgDuration,
      daysOfWeek: [1, 2, 3, 4, 5],
      confidenceLabel: `${list.length} focus sessions`,
    });
    existingTitles.add(normKey);
  }

  // Rule 3: Morning Focus Rhythm Shift (if >= 3 sessions show user consistently starts deep focus later/earlier)
  if (focusSessions.length >= 3 && !existingTitles.has('protected peak focus')) {
    const earliestPerDay = new Map<string, number>();
    for (const sess of focusSessions) {
      if (sess.outcome === 'DEFERRED') continue;
      const endMin = extractLocalMinutesFromIso(sess.completedAt);
      if (endMin === null) continue;
      const startMin = Math.max(0, endMin - sess.actualMinutes);
      const prev = earliestPerDay.get(sess.localDate);
      if (prev === undefined || startMin < prev) {
        earliestPerDay.set(sess.localDate, startMin);
      }
    }
    const dayStarts = Array.from(earliestPerDay.values());
    if (dayStarts.length >= 3) {
      const avgFirstFocus = Math.round(dayStarts.reduce((a, b) => a + b, 0) / dayStarts.length);
      const expectedFirstFocus = wakeMinutes + 90;
      if (Math.abs(avgFirstFocus - expectedFirstFocus) >= 60) {
        const roundedStart = roundTo15Min(avgFirstFocus);
        suggestions.push({
          id: 'learn-rhythm-peak-focus',
          source: 'RHYTHM_SHIFT',
          title: 'Protected Peak Focus',
          reason: `You usually kick off real focus around ${formatMinutes12h(roundedStart)}. Reserve a calm 60m focus block there?`,
          category: 'DEEP_WORK',
          kind: 'TASK',
          startMinutes: roundedStart,
          durationMinutes: 60,
          daysOfWeek: [1, 2, 3, 4, 5],
          confidenceLabel: 'Learned from timing',
        });
      }
    }
  }

  return suggestions.slice(0, 4);
}

/**
 * Pure 30-day friction & coaching insights engine powering Charlie Blue's 30-Day Review.
 */
export function computeFrictionInsights(input: {
  feedbackEntries: ReadonlyArray<TaskFeedbackEntry>;
  focusSessions: ReadonlyArray<FocusSessionRecord>;
  blocks: ReadonlyArray<ScheduleBlock>;
  todayKey: string;
}): FrictionInsightsSummary {
  const { feedbackEntries, focusSessions, blocks, todayKey } = input;
  const cutoff30 = addDaysToDateKey(todayKey, -29);

  const recentFeedback = feedbackEntries.filter(
    (entry) => !entry.recordedAt || entry.recordedAt.slice(0, 10) >= cutoff30
  );
  const recentSessions = focusSessions.filter((s) => s.localDate >= cutoff30);
  const missedBlocksCount = blocks.filter(
    (b) => b.status === 'MISSED' && b.startAt.slice(0, 10) >= cutoff30
  ).length;

  const learning = summarizeExecutionLearning(recentFeedback);

  const nonSmoothCounts = new Map<TaskDifficultyTag, number>();
  let totalFrictionEvents = 0;
  for (const entry of recentFeedback) {
    if (entry.difficulty === 'SMOOTH') continue;
    nonSmoothCounts.set(entry.difficulty, (nonSmoothCounts.get(entry.difficulty) ?? 0) + 1);
    totalFrictionEvents += 1;
  }

  const frictionBreakdown: FrictionBreakdownItem[] = Array.from(nonSmoothCounts.entries())
    .map(([tag, count]) => ({
      tag,
      label: DIFFICULTY_LABELS[tag],
      count,
      pct: totalFrictionEvents > 0 ? Math.round((count / totalFrictionEvents) * 100) : 0,
    }))
    .sort((a, b) => b.count - a.count);

  const whatWorked: string[] = [];
  if (recentFeedback.length > 0 && learning.completionRatePct >= 65) {
    whatWorked.push(
      `You finished ${learning.completionRatePct}% of checked-in tasks cleanly.`
    );
  }
  if (recentFeedback.length > 0 && learning.onTimeStartPct >= 65) {
    whatWorked.push(`You started ${learning.onTimeStartPct}% of sessions on time or early.`);
  }
  const energizedSessions = recentSessions.filter((s) => s.energyAfter === 'ENERGIZED').length;
  if (energizedSessions > 0) {
    whatWorked.push(
      `${energizedSessions} focus ${energizedSessions === 1 ? 'session' : 'sessions'} left you feeling energized afterward.`
    );
  }
  if (whatWorked.length === 0) {
    whatWorked.push(
      'Check in after a few tasks or habits and Charlie Blue will surface your strongest focus patterns here.'
    );
  }

  const totalObservations = recentFeedback.length + recentSessions.length;
  const topObstacle = frictionBreakdown[0]?.label ?? (missedBlocksCount > 0 ? `${missedBlocksCount} missed timeline blocks` : null);

  let winsHeadline = 'Building your 30-day baseline';
  if (totalObservations >= 3) {
    if (learning.completionRatePct >= 80) {
      winsHeadline = 'Strong, steady execution momentum';
    } else if (learning.completionRatePct >= 55) {
      winsHeadline = 'Solid progress with clear room to simplify';
    } else {
      winsHeadline = 'Your days may be slightly overpacked';
    }
  }

  let nextWeekAdjustment = learning.personalizedTip;
  if (recentFeedback.length === 0 && missedBlocksCount >= 2) {
    nextWeekAdjustment =
      'A few blocks slipped past their window. Try trimming 1 task per day and keeping 15m breathing room between sessions.';
  }

  return {
    totalObservations,
    winsHeadline,
    whatWorked,
    frictionBreakdown,
    missedBlocksCount,
    topObstacle,
    nextWeekAdjustment,
  };
}
