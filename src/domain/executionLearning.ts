export type StartTimingChoice = 'ON_TIME' | 'LATE' | 'EARLY';

export type TaskDifficultyTag =
  | 'SMOOTH'
  | 'DISTRACTED'
  | 'TOO_LONG'
  | 'LOW_ENERGY'
  | 'WAITING';

export interface TaskFeedbackEntry {
  id: string;
  taskId: string | null;
  taskTitle: string;
  plannedMinutes: number;
  actualMinutes: number;
  completedStatus: 'COMPLETED' | 'PARTIAL' | 'DEFERRED';
  startTiming: StartTimingChoice;
  difficulty: TaskDifficultyTag;
  note: string;
  recordedAt: string;
}

export interface ExecutionLearningSummary {
  totalCheckIns: number;
  completionRatePct: number;
  onTimeStartPct: number;
  averageDurationMultiplier: number;
  topDifficulty: TaskDifficultyTag | null;
  topDifficultyLabel: string | null;
  recommendedBufferMinutes: number;
  personalizedTip: string;
}

export const DIFFICULTY_LABELS: Record<TaskDifficultyTag, string> = {
  SMOOTH: 'Smooth flow',
  DISTRACTED: 'Got distracted',
  TOO_LONG: 'Took longer than expected',
  LOW_ENERGY: 'Low energy',
  WAITING: 'Interrupted or waiting',
};

const STORAGE_KEY = 'prioritize_execution_learning_v1';

export function loadExecutionFeedbackEntries(): TaskFeedbackEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as TaskFeedbackEntry[]) : [];
  } catch {
    return [];
  }
}

export function saveExecutionFeedbackEntry(entry: TaskFeedbackEntry): TaskFeedbackEntry[] {
  const existing = loadExecutionFeedbackEntries();
  const next = [entry, ...existing].slice(0, 100);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota issues
    }
  }
  return next;
}

/**
 * Pure deterministic learning engine: derives real pace multipliers, punctuality,
 * recurring friction points, and personalized scheduling tips from user feedback.
 */
export function summarizeExecutionLearning(
  entries: ReadonlyArray<TaskFeedbackEntry>
): ExecutionLearningSummary {
  if (entries.length === 0) {
    return {
      totalCheckIns: 0,
      completionRatePct: 0,
      onTimeStartPct: 0,
      averageDurationMultiplier: 1,
      topDifficulty: null,
      topDifficultyLabel: null,
      recommendedBufferMinutes: 10,
      personalizedTip:
        'Complete a task and answer the quick check-in so Prioritize can learn your pace and focus style.',
    };
  }

  const totalCheckIns = entries.length;
  const completedCount = entries.filter((e) => e.completedStatus === 'COMPLETED').length;
  const onTimeCount = entries.filter(
    (e) => e.startTiming === 'ON_TIME' || e.startTiming === 'EARLY'
  ).length;

  const completionRatePct = Math.round((completedCount / totalCheckIns) * 100);
  const onTimeStartPct = Math.round((onTimeCount / totalCheckIns) * 100);

  // Average actual/planned ratio clamped safely between 0.5x and 2.5x
  let ratioSum = 0;
  let ratioCount = 0;
  for (const e of entries) {
    if (e.plannedMinutes > 0 && e.actualMinutes > 0) {
      const ratio = Math.max(0.5, Math.min(2.5, e.actualMinutes / e.plannedMinutes));
      ratioSum += ratio;
      ratioCount += 1;
    }
  }
  const averageDurationMultiplier =
    ratioCount > 0 ? Number((ratioSum / ratioCount).toFixed(2)) : 1;

  // Find most common non-smooth difficulty
  const counts = new Map<TaskDifficultyTag, number>();
  for (const e of entries) {
    if (e.difficulty === 'SMOOTH') continue;
    counts.set(e.difficulty, (counts.get(e.difficulty) ?? 0) + 1);
  }
  let topDifficulty: TaskDifficultyTag | null = null;
  let topCount = 0;
  for (const [tag, count] of counts.entries()) {
    if (count > topCount) {
      topDifficulty = tag;
      topCount = count;
    }
  }

  // Recommend practical buffer between tasks
  const recommendedBufferMinutes =
    averageDurationMultiplier >= 1.2 || onTimeStartPct < 60
      ? 15
      : averageDurationMultiplier <= 0.95 && onTimeStartPct >= 80
        ? 5
        : 10;

  let personalizedTip: string;
  if (averageDurationMultiplier >= 1.2) {
    const pctOver = Math.round((averageDurationMultiplier - 1) * 100);
    personalizedTip = `Your tasks usually take about ${pctOver}% longer than planned. Prioritize recommends adding 15m extra breathing room.`;
  } else if (onTimeStartPct < 60) {
    personalizedTip =
      'You often start a little after the scheduled minute. Turning on the 5-minute heads-up warning helps you transition calmly.';
  } else if (topDifficulty === 'DISTRACTED') {
    personalizedTip =
      'Distractions showed up most often. Starting the focus timer right when your alarm rings helps protect your flow.';
  } else if (topDifficulty === 'LOW_ENERGY') {
    personalizedTip =
      'Low energy came up on recent tasks. Try placing harder work in your peak window and keeping afternoon tasks shorter.';
  } else if (topDifficulty === 'WAITING') {
    personalizedTip =
      'Interruptions slowed recent blocks. Grouping quick messages into one afternoon slot protects your main work.';
  } else {
    personalizedTip =
      'Your timing and estimates are well calibrated. Keep checking in after tasks to sharpen your daily plan.';
  }

  return {
    totalCheckIns,
    completionRatePct,
    onTimeStartPct,
    averageDurationMultiplier,
    topDifficulty,
    topDifficultyLabel: topDifficulty ? DIFFICULTY_LABELS[topDifficulty] : null,
    recommendedBufferMinutes,
    personalizedTip,
  };
}

/**
 * Suggests a realistic duration rounded to the nearest 5 minutes based on learned pace.
 */
export function calibrateSuggestedMinutes(
  baseMinutes: number,
  summary: ExecutionLearningSummary
): number {
  if (summary.totalCheckIns < 2) return baseMinutes;
  const raw = baseMinutes * summary.averageDurationMultiplier;
  const rounded = Math.round(raw / 5) * 5;
  return Math.max(15, Math.min(240, rounded));
}
