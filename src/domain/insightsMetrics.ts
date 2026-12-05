import type { DayCapacitySummary, WorkspaceState } from './types';
import { addDaysToDateKey, dateKeyToDayStartMs, formatLocalDateKey } from './scheduler';
import { getActiveRoutinesForDate } from './routineEngine';
import {
  computeHabitStreak,
  computeOverallExecutionStreak,
  type HabitStreakStats,
} from './habitEngine';

export interface DonutSegment {
  id: 'completed' | 'remaining' | 'protected' | 'breathing';
  label: string;
  minutes: number;
  percent: number;
  color: string;
}

export interface WeeklyRhythmPoint {
  dateKey: string;
  weekday: string;
  dayNum: number;
  focusHours: number;
  protectedHours: number;
  itemCount: number;
  isToday: boolean;
}

export interface HistoricalDayBar {
  dateKey: string;
  weekday: string;
  dayNum: number;
  plannedMinutes: number;
  completedMinutes: number;
  habitsDone: number;
  habitsScheduled: number;
  isToday: boolean;
}

export interface HeatmapDayCell {
  dateKey: string;
  dayNum: number;
  weekday: string;
  completedCount: number;
  focusMinutes: number;
  intensity: 0 | 1 | 2 | 3 | 4;
  isToday: boolean;
}

export interface ProjectAllocationRow {
  projectId: string;
  name: string;
  completedTasks: number;
  totalTasks: number;
  remainingMinutes: number;
  completionPercent: number;
  accentColor: string;
}

export interface TimeAccuracyInsight {
  hasEnoughData: boolean;
  sessionsCount: number;
  avgDeltaMinutes: number;
  avgDeltaPercent: number;
  bestEnergyWindow: 'Morning' | 'Afternoon' | 'Evening' | null;
  headline: string;
  advice: string;
}

export interface DashboardAnalytics {
  focusReclaimedMinutes: number;
  plannedTodayMinutes: number;
  completedBlocksToday: number;
  totalBlocksToday: number;
  completionRatePercent: number;
  completedTasksTotal: number;
  totalTasksCount: number;
  protectedEventsToday: number;
  protectedMinutesToday: number;
  decisionCount: number;
  activeBufferMinutes: number;
  stabilityLabel: string;
  // Real historical execution metrics
  currentStreakDays: number;
  activeDaysLast30: number;
  totalFocusMinutesLast7: number;
  habitsCompletedToday: number;
  habitsScheduledToday: number;
  donutSegments: DonutSegment[];
  weeklyRhythm: WeeklyRhythmPoint[];
  last7DaysHistory: HistoricalDayBar[];
  last30DaysHeatmap: HeatmapDayCell[];
  habitStats: HabitStreakStats[];
  timeAccuracy: TimeAccuracyInsight;
  projectRows: ProjectAllocationRow[];
}

const PROJECT_ACCENTS = ['#5B4BE7', '#7C5FF8', '#F5B526', '#1E7A4F', '#E05297'];

/**
 * Pure analytics engine powering the Analytics tab.
 * Every metric is derived truthfully from live WorkspaceState (blocks, routines,
 * habits, habitLogs, focusSessions) with zero fabricated numbers.
 */
export function computeDashboardAnalytics(
  workspace: WorkspaceState,
  capacity: DayCapacitySummary,
  todayKey: string
): DashboardAnalytics {
  const routines = workspace.routines ?? [];
  const habits = (workspace.habits ?? []).filter((h) => h.isActive);
  const habitLogs = workspace.habitLogs ?? [];
  const focusSessions = workspace.focusSessions ?? [];

  const todayBlocks = workspace.blocks.filter(
    (b) =>
      formatLocalDateKey(new Date(b.startAt).getTime()) === todayKey &&
      b.status !== 'CANCELLED'
  );

  let focusReclaimedMinutes = 0;
  let plannedTodayMinutes = 0;
  let completedBlocksToday = 0;

  for (const blk of todayBlocks) {
    const mins = Math.max(
      0,
      Math.round((new Date(blk.endAt).getTime() - new Date(blk.startAt).getTime()) / 60_000)
    );
    plannedTodayMinutes += mins;
    if (blk.status === 'COMPLETED') {
      focusReclaimedMinutes += mins;
      completedBlocksToday += 1;
    }
  }

  // Also include today's logged focus sessions that aren't already counted in completed blocks
  const todaySessionMinutes = focusSessions
    .filter((s) => s.localDate === todayKey)
    .reduce((sum, s) => sum + s.actualMinutes, 0);
  if (todaySessionMinutes > focusReclaimedMinutes) {
    focusReclaimedMinutes = todaySessionMinutes;
  }

  const nonArchivedTasks = workspace.tasks.filter((t) => t.status !== 'ARCHIVED');
  const completedTasksTotal = nonArchivedTasks.filter((t) => t.status === 'COMPLETED').length;
  const totalTasksCount = nonArchivedTasks.length;
  const completionRatePercent =
    totalTasksCount === 0
      ? 0
      : Math.round((completedTasksTotal / totalTasksCount) * 100);

  const todayEvents = workspace.events.filter(
    (ev) => formatLocalDateKey(new Date(ev.startAt).getTime()) === todayKey
  );
  const protectedMinutesToday = capacity.fixedEventMinutes;

  // Time Breakdown Donut
  const remainingFocusMinutes = Math.max(0, plannedTodayMinutes - focusReclaimedMinutes);
  const breathingMinutes = Math.max(
    0,
    capacity.bufferMinutesReserved + capacity.remainingFreeMinutes
  );

  const rawSegments: Array<Omit<DonutSegment, 'percent'>> = [
    { id: 'completed', label: 'Done Today', minutes: focusReclaimedMinutes, color: '#5B4BE7' },
    { id: 'remaining', label: 'Planned Tasks', minutes: remainingFocusMinutes, color: '#8F7BFF' },
    { id: 'protected', label: 'Busy Times', minutes: protectedMinutesToday, color: '#FBC94A' },
    { id: 'breathing', label: 'Free & Breaks', minutes: breathingMinutes, color: '#E2DDFF' },
  ];

  const totalDonutMinutes = rawSegments.reduce((sum, s) => sum + s.minutes, 0);
  const donutSegments: DonutSegment[] = rawSegments.map((seg) => ({
    ...seg,
    percent:
      totalDonutMinutes === 0 ? 0 : Math.round((seg.minutes / totalDonutMinutes) * 100),
  }));

  // Habit stats & streaks
  const habitStats: HabitStreakStats[] = habits
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((h) => computeHabitStreak(h, habitLogs, todayKey));

  const todayDow = new Date(dateKeyToDayStartMs(todayKey)).getDay();
  const scheduledTodayHabits = habitStats.filter((hs) => hs.habit.daysOfWeek.includes(todayDow));
  const habitsScheduledToday = scheduledTodayHabits.length;
  const habitsCompletedToday = scheduledTodayHabits.filter((hs) => hs.completedToday).length;

  const overallStreak = computeOverallExecutionStreak(habitLogs, focusSessions, todayKey);

  // Index logs & sessions by localDate for fast 7d & 30d history
  const logsByDate = new Map<string, number>();
  for (const log of habitLogs) {
    if (log.completedCount > 0) {
      logsByDate.set(log.localDate, (logsByDate.get(log.localDate) ?? 0) + 1);
    }
  }
  const sessionsByDate = new Map<string, { actual: number; planned: number; count: number }>();
  for (const sess of focusSessions) {
    const cur = sessionsByDate.get(sess.localDate) ?? { actual: 0, planned: 0, count: 0 };
    cur.actual += sess.actualMinutes;
    cur.planned += sess.plannedMinutes;
    cur.count += 1;
    sessionsByDate.set(sess.localDate, cur);
  }

  // Last 7 days: Planned vs Completed history
  const last7DaysHistory: HistoricalDayBar[] = [-6, -5, -4, -3, -2, -1, 0].map((offset) => {
    const dateKey = addDaysToDateKey(todayKey, offset);
    const d = new Date(dateKeyToDayStartMs(dateKey));
    const weekday = d.toLocaleDateString(undefined, { weekday: 'short' });
    const dayNum = d.getDate();
    const isToday = offset === 0;
    const dow = d.getDay();

    const dayBlocks = workspace.blocks.filter(
      (b) =>
        formatLocalDateKey(new Date(b.startAt).getTime()) === dateKey &&
        b.status !== 'CANCELLED'
    );
    const blockPlanned = dayBlocks.reduce(
      (sum, b) =>
        sum +
        Math.max(0, Math.round((new Date(b.endAt).getTime() - new Date(b.startAt).getTime()) / 60_000)),
      0
    );
    const blockDone = dayBlocks
      .filter((b) => b.status === 'COMPLETED')
      .reduce(
        (sum, b) =>
          sum +
          Math.max(0, Math.round((new Date(b.endAt).getTime() - new Date(b.startAt).getTime()) / 60_000)),
        0
      );

    const sessInfo = sessionsByDate.get(dateKey);
    const routineTaskMins = getActiveRoutinesForDate(routines, dateKey)
      .filter((r) => r.kind === 'TASK')
      .reduce((sum, r) => sum + r.durationMinutes, 0);

    const plannedMinutes = Math.max(blockPlanned, sessInfo?.planned ?? 0, isToday ? routineTaskMins : 0);
    const completedMinutes = Math.max(blockDone, sessInfo?.actual ?? 0);

    const habitsScheduled = habits.filter((h) => h.daysOfWeek.includes(dow)).length;
    const habitsDone = habitLogs.filter(
      (l) => l.localDate === dateKey && l.habitId !== null && l.completedCount > 0
    ).length;

    return {
      dateKey,
      weekday,
      dayNum,
      plannedMinutes,
      completedMinutes,
      habitsDone,
      habitsScheduled,
      isToday,
    };
  });

  const totalFocusMinutesLast7 = last7DaysHistory.reduce((sum, d) => sum + d.completedMinutes, 0);

  // Last 30 days consistency heatmap
  const last30DaysHeatmap: HeatmapDayCell[] = Array.from({ length: 30 }, (_, idx) => {
    const offset = idx - 29;
    const dateKey = addDaysToDateKey(todayKey, offset);
    const d = new Date(dateKeyToDayStartMs(dateKey));
    const logCount = logsByDate.get(dateKey) ?? 0;
    const sess = sessionsByDate.get(dateKey);
    const blockDoneCount = workspace.blocks.filter(
      (b) =>
        b.status === 'COMPLETED' &&
        formatLocalDateKey(new Date(b.startAt).getTime()) === dateKey
    ).length;

    const completedCount = logCount + Math.max(blockDoneCount, sess?.count ?? 0);
    const focusMinutes = sess?.actual ?? 0;

    let intensity: 0 | 1 | 2 | 3 | 4 = 0;
    if (completedCount >= 5 || focusMinutes >= 150) intensity = 4;
    else if (completedCount >= 3 || focusMinutes >= 90) intensity = 3;
    else if (completedCount >= 2 || focusMinutes >= 45) intensity = 2;
    else if (completedCount >= 1 || focusMinutes > 0) intensity = 1;

    return {
      dateKey,
      dayNum: d.getDate(),
      weekday: d.toLocaleDateString(undefined, { weekday: 'short' }),
      completedCount,
      focusMinutes,
      intensity,
      isToday: offset === 0,
    };
  });

  // Next 7 Days forward timetable load
  const weeklyRhythm: WeeklyRhythmPoint[] = [0, 1, 2, 3, 4, 5, 6].map((offset) => {
    const dateKey = addDaysToDateKey(todayKey, offset);
    const d = new Date(dateKeyToDayStartMs(dateKey));
    const weekday = d.toLocaleDateString(undefined, { weekday: 'short' });
    const dayNum = d.getDate();
    const isToday = offset === 0;

    const dayBlocks = workspace.blocks.filter(
      (b) =>
        formatLocalDateKey(new Date(b.startAt).getTime()) === dateKey &&
        b.status !== 'CANCELLED'
    );
    const dayEvents = workspace.events.filter(
      (e) => formatLocalDateKey(new Date(e.startAt).getTime()) === dateKey
    );
    const dayRoutines = getActiveRoutinesForDate(routines, dateKey);

    const existingTitles = new Set([
      ...dayEvents.map((e) => e.title.trim().toLowerCase()),
      ...dayBlocks
        .map((b) => workspace.tasks.find((t) => t.id === b.taskId)?.title.trim().toLowerCase())
        .filter((x): x is string => Boolean(x)),
    ]);

    const extraRoutines = dayRoutines.filter(
      (r) => !existingTitles.has(r.title.trim().toLowerCase())
    );

    const actualBlockMins = dayBlocks.reduce(
      (acc, b) =>
        acc +
        Math.max(
          0,
          Math.round((new Date(b.endAt).getTime() - new Date(b.startAt).getTime()) / 60_000)
        ),
      0
    );
    const actualEventMins = dayEvents.reduce(
      (acc, e) =>
        acc +
        Math.max(
          0,
          Math.round((new Date(e.endAt).getTime() - new Date(e.startAt).getTime()) / 60_000)
        ),
      0
    );

    const routineFocusMins = extraRoutines
      .filter((r) => r.kind === 'TASK')
      .reduce((acc, r) => acc + r.durationMinutes, 0);
    const routineEventMins = extraRoutines
      .filter((r) => r.kind === 'EVENT')
      .reduce((acc, r) => acc + r.durationMinutes, 0);

    const focusHours = Number(((actualBlockMins + routineFocusMins) / 60).toFixed(1));
    const protectedHours = Number(((actualEventMins + routineEventMins) / 60).toFixed(1));
    const itemCount = dayBlocks.length + dayEvents.length + extraRoutines.length;

    return {
      dateKey,
      weekday,
      dayNum,
      focusHours,
      protectedHours,
      itemCount,
      isToday,
    };
  });

  // Truthful Time-Blindness & Peak Energy Calibration from real focusSessions
  let timeAccuracy: TimeAccuracyInsight;
  if (focusSessions.length === 0) {
    timeAccuracy = {
      hasEnoughData: false,
      sessionsCount: 0,
      avgDeltaMinutes: 0,
      avgDeltaPercent: 0,
      bestEnergyWindow: null,
      headline: 'Ready to learn your real pace',
      advice:
        'Finish your first timed focus session on Today. Prioritize will track planned vs. actual minutes honestly from there.',
    };
  } else {
    const totalPlanned = focusSessions.reduce((s, x) => s + x.plannedMinutes, 0);
    const totalActual = focusSessions.reduce((s, x) => s + x.actualMinutes, 0);
    const avgDeltaMinutes = Math.round((totalActual - totalPlanned) / focusSessions.length);
    const avgDeltaPercent =
      totalPlanned > 0 ? Math.round(((totalActual - totalPlanned) / totalPlanned) * 100) : 0;

    const buckets: Record<'Morning' | 'Afternoon' | 'Evening', { score: number; count: number }> = {
      Morning: { score: 0, count: 0 },
      Afternoon: { score: 0, count: 0 },
      Evening: { score: 0, count: 0 },
    };
    for (const s of focusSessions) {
      const hr = new Date(s.completedAt).getHours();
      const bucket = hr < 12 ? 'Morning' : hr < 17 ? 'Afternoon' : 'Evening';
      const pts = s.energyAfter === 'ENERGIZED' ? 3 : s.energyAfter === 'STEADY' ? 2 : 1;
      buckets[bucket].score += pts;
      buckets[bucket].count += 1;
    }
    const ranked = (['Morning', 'Afternoon', 'Evening'] as const)
      .map((k) => ({
        window: k,
        avg: buckets[k].count > 0 ? buckets[k].score / buckets[k].count : 0,
        count: buckets[k].count,
      }))
      .sort((a, b) => b.avg - a.avg || b.count - a.count);

    const bestEnergyWindow = ranked[0].count > 0 ? ranked[0].window : null;

    const headline =
      avgDeltaMinutes >= 8
        ? `Tasks average +${avgDeltaMinutes}m longer than planned`
        : avgDeltaMinutes <= -8
          ? `You finish ~${Math.abs(avgDeltaMinutes)}m ahead of schedule`
          : 'Your time estimates are well calibrated';

    const advice =
      avgDeltaMinutes >= 8
        ? `Consider adding a +${Math.min(20, Math.max(10, avgDeltaMinutes))}m cushion to deep work blocks so transitions stay calm.`
        : bestEnergyWindow
          ? `Your strongest finish energy happens in the ${bestEnergyWindow.toLowerCase()}. Protect that window for your top goal.`
          : 'Keep logging sessions after timers finish to sharpen your daily forecast.';

    timeAccuracy = {
      hasEnoughData: true,
      sessionsCount: focusSessions.length,
      avgDeltaMinutes,
      avgDeltaPercent,
      bestEnergyWindow,
      headline,
      advice,
    };
  }

  // Per-project allocation rows
  const projectRows: ProjectAllocationRow[] = workspace.projects
    .filter((p) => !p.isInbox)
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((proj, idx) => {
      const pTasks = nonArchivedTasks.filter((t) => t.projectId === proj.id);
      const completed = pTasks.filter((t) => t.status === 'COMPLETED').length;
      const remainingMinutes = pTasks
        .filter((t) => t.status !== 'COMPLETED')
        .reduce((sum, t) => sum + t.remainingMinutes, 0);
      return {
        projectId: proj.id,
        name: proj.name,
        completedTasks: completed,
        totalTasks: pTasks.length,
        remainingMinutes,
        completionPercent:
          pTasks.length === 0 ? 0 : Math.round((completed / pTasks.length) * 100),
        accentColor: PROJECT_ACCENTS[idx % PROJECT_ACCENTS.length],
      };
    });

  const stabilityLabel = capacity.isOverloaded
    ? 'Overloaded'
    : workspace.user.bufferMinutes >= 15
      ? 'High Calm'
      : workspace.user.bufferMinutes >= 10
        ? 'Balanced'
        : 'Tight Pace';

  return {
    focusReclaimedMinutes,
    plannedTodayMinutes,
    completedBlocksToday,
    totalBlocksToday: todayBlocks.length,
    completionRatePercent,
    completedTasksTotal,
    totalTasksCount,
    protectedEventsToday: todayEvents.length,
    protectedMinutesToday,
    decisionCount: workspace.decisionRecords.length,
    activeBufferMinutes: workspace.user.bufferMinutes,
    stabilityLabel,
    currentStreakDays: overallStreak.currentStreak,
    activeDaysLast30: overallStreak.activeDaysLast30,
    totalFocusMinutesLast7,
    habitsCompletedToday,
    habitsScheduledToday,
    donutSegments,
    weeklyRhythm,
    last7DaysHistory,
    last30DaysHeatmap,
    habitStats,
    timeAccuracy,
    projectRows,
  };
}
