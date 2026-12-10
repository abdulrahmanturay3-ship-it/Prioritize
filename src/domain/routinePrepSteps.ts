import {
  DIFFICULTY_LABELS,
  type ExecutionLearningSummary,
  type TaskDifficultyTag,
  type TaskFeedbackEntry,
} from './executionLearning';
import type { RoutineCategory, RoutineSlot, Subtask } from './types';

export type RoutineDifficultyLevel = 'LOW' | 'MODERATE' | 'HIGH';

export interface RoutinePrepStepSuggestion {
  id: string;
  title: string;
  source: 'EXECUTION_LEARNING' | 'ROUTINE_PATTERN' | 'TIMING';
  reason: string;
}

export interface RoutinePrepAnalysis {
  difficultyLevel: RoutineDifficultyLevel;
  difficultyScore: number;
  shouldAutoPopulate: boolean;
  matchedCheckInCount: number;
  dominantFriction: TaskDifficultyTag | null;
  reasons: string[];
  suggestedSteps: RoutinePrepStepSuggestion[];
}

export interface RoutinePrepCandidate {
  title: string;
  category: RoutineCategory;
  durationMinutes: number;
  startMinutes: number;
}

const STOP_WORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'from',
  'that',
  'this',
  'into',
  'your',
  'daily',
  'routine',
  'block',
  'session',
  'slot',
  'time',
  'task',
  'morning',
  'afternoon',
  'evening',
]);

const CATEGORY_KEYWORDS: Record<RoutineCategory, string[]> = {
  WORKOUT: ['workout', 'gym', 'run', 'exercise', 'cardio', 'lift', 'train', 'stretch', 'fitness', 'walk'],
  DEEP_WORK: [
    'deep',
    'work',
    'build',
    'code',
    'coding',
    'app',
    'study',
    'write',
    'writing',
    'design',
    'focus',
    'project',
    'strategy',
    'proposal',
    'deck',
    'learn',
  ],
  BUSINESS: [
    'business',
    'cash',
    'money',
    'client',
    'sales',
    'invoice',
    'budget',
    'admin',
    'email',
    'pack',
    'receipt',
    'finance',
    'ops',
    'count',
  ],
  CREATIVE: ['music', 'beat', 'mix', 'record', 'studio', 'video', 'creative', 'produce', 'edit', 'song', 'art'],
  MEAL: ['breakfast', 'lunch', 'dinner', 'meal', 'cook', 'eat', 'food', 'snack', 'hydrate'],
  WIND_DOWN: ['sleep', 'wind', 'bed', 'night', 'journal', 'read', 'relax', 'rest', 'family', 'baby'],
  MEETING: ['meeting', 'call', 'sync', 'interview', 'standup', 'review', 'check'],
  OTHER: [],
};

const CATEGORY_BASE_PREP: Record<RoutineCategory, Array<{ title: string; reason: string }>> = {
  WORKOUT: [
    { title: 'Lay out workout clothes & fill water bottle', reason: 'Removes start-up friction before training' },
    { title: 'Do a 3-minute mobility warm-up first', reason: 'Eases your body into the session cleanly' },
  ],
  DEEP_WORK: [
    { title: 'Open only the single file or doc you need', reason: 'Keeps deep focus locked on one target' },
    { title: 'Write down the exact output you want done', reason: 'Prevents drifting during long focus blocks' },
  ],
  BUSINESS: [
    { title: 'Gather cash, receipts, or account notes upfront', reason: 'Avoids mid-block scrambling and backtracking' },
    { title: 'List the top 2 money-moving items to finish first', reason: 'Protects your highest-leverage business work' },
  ],
  CREATIVE: [
    { title: 'Load your DAW, template, or creative tools early', reason: 'Gets you straight into flow when the alarm hits' },
    { title: 'Set one clear creative target for this session', reason: 'Stops endless tweaking before time is up' },
  ],
  MEAL: [
    { title: 'Step away from screens & clear the table', reason: 'Protects real recharge time' },
    { title: 'Prep ingredients or water before starting', reason: 'Keeps meal time calm and on schedule' },
  ],
  WIND_DOWN: [
    { title: 'Park tomorrow’s top 1 priority before shutting down', reason: 'Clears mental loops before rest' },
    { title: 'Put phone on Do Not Disturb & dim bright lights', reason: 'Protects consistent recovery sleep' },
  ],
  MEETING: [
    { title: 'Jot down 2 key questions or decisions needed', reason: 'Keeps the conversation crisp and on time' },
    { title: 'Test audio & open relevant notes 5 minutes early', reason: 'Prevents rushed late starts' },
  ],
  OTHER: [
    { title: 'Gather everything needed before the timer starts', reason: 'Reduces switching cost at start time' },
    { title: 'Define what "done" looks like in one sentence', reason: 'Keeps the block focused and finishable' },
  ],
};

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
}

function entryMatchesRoutine(entry: TaskFeedbackEntry, routine: RoutinePrepCandidate): boolean {
  const entryTokens = tokenize(entry.taskTitle);
  if (entryTokens.length === 0) return false;
  const entrySet = new Set(entryTokens);

  const titleTokens = tokenize(routine.title);
  for (const token of titleTokens) {
    if (entrySet.has(token)) return true;
  }

  const catKeywords = CATEGORY_KEYWORDS[routine.category] ?? [];
  for (const kw of catKeywords) {
    if (entrySet.has(kw)) return true;
  }
  return false;
}

function getDominantFriction(entries: ReadonlyArray<TaskFeedbackEntry>): TaskDifficultyTag | null {
  const counts = new Map<TaskDifficultyTag, number>();
  for (const entry of entries) {
    if (entry.difficulty === 'SMOOTH') continue;
    counts.set(entry.difficulty, (counts.get(entry.difficulty) ?? 0) + 1);
  }
  let top: TaskDifficultyTag | null = null;
  let topCount = 0;
  for (const [tag, count] of counts.entries()) {
    if (count > topCount) {
      top = tag;
      topCount = count;
    }
  }
  return top;
}

function frictionToPrepStep(tag: TaskDifficultyTag, durationMinutes: number): RoutinePrepStepSuggestion[] {
  switch (tag) {
    case 'DISTRACTED':
      return [
        {
          id: 'friction-distracted-dnd',
          title: 'Silence phone notifications & close extra tabs',
          source: 'EXECUTION_LEARNING',
          reason: 'Past check-ins flagged frequent distractions',
        },
      ];
    case 'TOO_LONG':
      return [
        {
          id: 'friction-too-long-scope',
          title: 'Pick the 1 must-finish milestone before starting',
          source: 'EXECUTION_LEARNING',
          reason: 'Similar blocks ran longer than planned',
        },
        ...(durationMinutes >= 60
          ? [
              {
                id: 'friction-too-long-midpoint',
                title: 'Do a quick scope check at the halfway mark',
                source: 'EXECUTION_LEARNING' as const,
                reason: 'Catches overrun early before the block ends',
              },
            ]
          : []),
      ];
    case 'LOW_ENERGY':
      return [
        {
          id: 'friction-low-energy-reset',
          title: 'Drink water & take a 2-minute movement reset first',
          source: 'EXECUTION_LEARNING',
          reason: 'Low energy showed up on past check-ins',
        },
        {
          id: 'friction-low-energy-micro',
          title: 'Start with a tiny 5-minute warm-up step to build momentum',
          source: 'EXECUTION_LEARNING',
          reason: 'Lowers activation energy when feeling tired',
        },
      ];
    case 'WAITING':
      return [
        {
          id: 'friction-waiting-heads-up',
          title: 'Send quick heads-up & batch open messages first',
          source: 'EXECUTION_LEARNING',
          reason: 'Interruptions slowed down similar blocks',
        },
      ];
    default:
      return [];
  }
}

/**
 * Pure deterministic analyzer: scores a routine's execution difficulty from past
 * task check-ins + global ExecutionLearningSummary and generates tailored prep-steps.
 * High-difficulty routines (score >= 55) are flagged for automatic subtask population.
 */
export function analyzeRoutineDifficultyAndPrepSteps(
  routine: RoutinePrepCandidate,
  feedbackEntries: ReadonlyArray<TaskFeedbackEntry>,
  summary: ExecutionLearningSummary
): RoutinePrepAnalysis {
  const matched = feedbackEntries.filter((entry) => entryMatchesRoutine(entry, routine));
  const reasons: string[] = [];

  // 1. Intrinsic difficulty from category, duration, and clock edge
  let score = 0;
  if (routine.category === 'DEEP_WORK' || routine.category === 'BUSINESS' || routine.category === 'CREATIVE') {
    score += 22;
  } else if (routine.category === 'WORKOUT' || routine.category === 'MEETING') {
    score += 15;
  } else {
    score += 8;
  }

  if (routine.durationMinutes >= 90) {
    score += 18;
    reasons.push(`Long ${routine.durationMinutes}m block benefits from upfront staging`);
  } else if (routine.durationMinutes >= 60) {
    score += 10;
  }

  const isEdgeOfDay = routine.startMinutes < 450 || routine.startMinutes >= 1200;
  if (isEdgeOfDay && (routine.category === 'WORKOUT' || routine.category === 'DEEP_WORK' || routine.category === 'BUSINESS')) {
    score += 8;
  }

  // 2. Execution history signals (matched entries prioritized over global baseline)
  let dominantFriction: TaskDifficultyTag | null = null;
  let hasLateStartPattern = false;
  let hasOverrunPattern = false;

  if (matched.length > 0) {
    const incompleteCount = matched.filter((e) => e.completedStatus !== 'COMPLETED').length;
    const lateCount = matched.filter((e) => e.startTiming === 'LATE').length;
    const incompleteRate = incompleteCount / matched.length;
    const lateRate = lateCount / matched.length;

    let ratioSum = 0;
    let ratioCount = 0;
    for (const e of matched) {
      if (e.plannedMinutes > 0 && e.actualMinutes > 0) {
        ratioSum += Math.max(0.5, Math.min(2.5, e.actualMinutes / e.plannedMinutes));
        ratioCount += 1;
      }
    }
    const matchedAvgRatio = ratioCount > 0 ? ratioSum / ratioCount : 1;
    dominantFriction = getDominantFriction(matched);

    if (incompleteRate >= 0.4) {
      score += 24;
      reasons.push(`${incompleteCount} of ${matched.length} similar check-ins were cut short or deferred`);
    }
    if (lateRate >= 0.4) {
      score += 16;
      hasLateStartPattern = true;
      reasons.push('Similar routines frequently started late');
    }
    if (matchedAvgRatio >= 1.2) {
      score += 18;
      hasOverrunPattern = true;
      const pct = Math.round((matchedAvgRatio - 1) * 100);
      reasons.push(`Similar tasks averaged ${pct}% longer than planned`);
    }
    if (dominantFriction) {
      score += 18;
      reasons.push(`Recurring friction: ${DIFFICULTY_LABELS[dominantFriction].toLowerCase()}`);
    }
  } else if (summary.totalCheckIns >= 2) {
    // Blend global execution learning patterns when no direct title/category match exists yet
    if (summary.topDifficulty && summary.topDifficulty !== 'SMOOTH') {
      dominantFriction = summary.topDifficulty;
      score += 18;
      reasons.push(`Your recent check-ins most often flagged "${DIFFICULTY_LABELS[summary.topDifficulty].toLowerCase()}"`);
    }
    if (summary.averageDurationMultiplier >= 1.2) {
      score += 16;
      hasOverrunPattern = true;
      const pct = Math.round((summary.averageDurationMultiplier - 1) * 100);
      reasons.push(`Your tasks typically run ~${pct}% over planned time`);
    }
    if (summary.onTimeStartPct < 60) {
      score += 14;
      hasLateStartPattern = true;
      reasons.push(`On-time starts are at ${summary.onTimeStartPct}% recently`);
    }
    if (summary.completionRatePct < 65) {
      score += 14;
      reasons.push(`Recent completion rate is ${summary.completionRatePct}%`);
    }
  }

  // Also check global friction fallback if matched entries were all SMOOTH but global summary shows strong friction
  if (!dominantFriction && summary.totalCheckIns >= 3 && summary.topDifficulty && summary.topDifficulty !== 'SMOOTH') {
    dominantFriction = summary.topDifficulty;
    score += 10;
    reasons.push(`Overall pattern: ${DIFFICULTY_LABELS[summary.topDifficulty].toLowerCase()}`);
  }

  const difficultyScore = Math.max(0, Math.min(100, Math.round(score)));
  const difficultyLevel: RoutineDifficultyLevel =
    difficultyScore >= 55 ? 'HIGH' : difficultyScore >= 30 ? 'MODERATE' : 'LOW';
  const shouldAutoPopulate = difficultyLevel === 'HIGH';

  // 3. Assemble crisp, deduplicated prep-steps (max 4)
  const rawSteps: RoutinePrepStepSuggestion[] = [];

  if (dominantFriction) {
    rawSteps.push(...frictionToPrepStep(dominantFriction, routine.durationMinutes));
  }

  if (hasLateStartPattern) {
    rawSteps.push({
      id: 'timing-stage-early',
      title: 'Stage materials & workspace 5 minutes before the alarm',
      source: 'TIMING',
      reason: 'Helps you begin right on the scheduled minute',
    });
  }

  if (hasOverrunPattern && dominantFriction !== 'TOO_LONG') {
    rawSteps.push({
      id: 'timing-wrap-buffer',
      title: 'Protect the last 10 minutes for wrap-up & handoff',
      source: 'TIMING',
      reason: 'Prevents spillover into your next block',
    });
  }

  const categoryDefaults = CATEGORY_BASE_PREP[routine.category] ?? CATEGORY_BASE_PREP.OTHER;
  categoryDefaults.forEach((item, index) => {
    rawSteps.push({
      id: `cat-${routine.category.toLowerCase()}-${index}`,
      title: item.title,
      source: 'ROUTINE_PATTERN',
      reason: item.reason,
    });
  });

  const seen = new Set<string>();
  const suggestedSteps: RoutinePrepStepSuggestion[] = [];
  for (const step of rawSteps) {
    const key = step.title.trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    suggestedSteps.push(step);
    if (suggestedSteps.length >= 4) break;
  }

  return {
    difficultyLevel,
    difficultyScore,
    shouldAutoPopulate,
    matchedCheckInCount: matched.length,
    dominantFriction,
    reasons: reasons.slice(0, 3),
    suggestedSteps,
  };
}

/**
 * Merges incoming prep-steps into an existing list without case-insensitive duplicates.
 */
export function mergePrepSteps(
  existing: ReadonlyArray<string>,
  incoming: ReadonlyArray<string>,
  maxSteps = 8
): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of [...existing, ...incoming]) {
    const cleaned = raw.trim();
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(cleaned.slice(0, 120));
    if (result.length >= maxSteps) break;
  }
  return result;
}

/**
 * Converts routine prep-steps into interactive Task subtasks ready for FocusView and Timeline.
 */
export function buildSubtasksFromPrepSteps(
  taskId: string,
  prepSteps: ReadonlyArray<string> | undefined
): Subtask[] {
  if (!prepSteps || prepSteps.length === 0) return [];
  const cleaned = mergePrepSteps([], prepSteps);
  return cleaned.map((title, index) => ({
    id: `${taskId}-prep-${index}`,
    taskId,
    title,
    isCompleted: false,
    sortOrder: index,
  }));
}

// --- Persistent local hydration store for routine prep-steps ---
const PREP_STEPS_STORAGE_KEY = 'prioritize_routine_prep_steps_v1';

interface PrepStepsStore {
  byId: Record<string, string[]>;
  byTitle: Record<string, string[]>;
}

function normalizeTitleKey(title: string): string {
  return title.trim().toLowerCase();
}

export function loadRoutinePrepStepsStore(): PrepStepsStore {
  if (typeof window === 'undefined') return { byId: {}, byTitle: {} };
  try {
    const raw = window.localStorage.getItem(PREP_STEPS_STORAGE_KEY);
    if (!raw) return { byId: {}, byTitle: {} };
    const parsed = JSON.parse(raw) as Partial<PrepStepsStore>;
    return {
      byId: parsed && typeof parsed.byId === 'object' && parsed.byId ? parsed.byId : {},
      byTitle: parsed && typeof parsed.byTitle === 'object' && parsed.byTitle ? parsed.byTitle : {},
    };
  } catch {
    return { byId: {}, byTitle: {} };
  }
}

export function saveRoutinePrepSteps(
  routineId: string,
  title: string,
  prepSteps: ReadonlyArray<string>
): void {
  if (typeof window === 'undefined') return;
  try {
    const store = loadRoutinePrepStepsStore();
    const cleaned = mergePrepSteps([], prepSteps);
    const titleKey = normalizeTitleKey(title);
    if (cleaned.length === 0) {
      delete store.byId[routineId];
      if (titleKey) delete store.byTitle[titleKey];
    } else {
      store.byId[routineId] = cleaned;
      if (titleKey) store.byTitle[titleKey] = cleaned;
    }
    window.localStorage.setItem(PREP_STEPS_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage quota errors
  }
}

export function removeRoutinePrepSteps(routineId: string, title?: string): void {
  if (typeof window === 'undefined') return;
  try {
    const store = loadRoutinePrepStepsStore();
    delete store.byId[routineId];
    if (title) {
      delete store.byTitle[normalizeTitleKey(title)];
    }
    window.localStorage.setItem(PREP_STEPS_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage errors
  }
}

// --- Persistent local hydration store for routine schedule rules (per-day overrides & skipped dates) ---
const ROUTINE_RULES_STORAGE_KEY = 'prioritize_routine_schedule_rules_v1';

interface RoutineScheduleRuleRecord {
  dayOverrides?: Record<number, { startMinutes: number; durationMinutes?: number }>;
  excludedDates?: string[];
}

interface RoutineScheduleRulesStore {
  byId: Record<string, RoutineScheduleRuleRecord>;
  byTitle: Record<string, RoutineScheduleRuleRecord>;
}

function loadRoutineScheduleRulesStore(): RoutineScheduleRulesStore {
  if (typeof window === 'undefined') return { byId: {}, byTitle: {} };
  try {
    const raw = window.localStorage.getItem(ROUTINE_RULES_STORAGE_KEY);
    if (!raw) return { byId: {}, byTitle: {} };
    const parsed = JSON.parse(raw) as Partial<RoutineScheduleRulesStore>;
    return {
      byId: parsed && typeof parsed.byId === 'object' && parsed.byId ? parsed.byId : {},
      byTitle: parsed && typeof parsed.byTitle === 'object' && parsed.byTitle ? parsed.byTitle : {},
    };
  } catch {
    return { byId: {}, byTitle: {} };
  }
}

export function saveRoutineScheduleRules(
  routineId: string,
  title: string,
  rules: RoutineScheduleRuleRecord
): void {
  if (typeof window === 'undefined') return;
  try {
    const store = loadRoutineScheduleRulesStore();
    const titleKey = normalizeTitleKey(title);
    const hasOverrides = Boolean(rules.dayOverrides && Object.keys(rules.dayOverrides).length > 0);
    const hasExcluded = Boolean(rules.excludedDates && rules.excludedDates.length > 0);
    if (!hasOverrides && !hasExcluded) {
      delete store.byId[routineId];
      if (titleKey) delete store.byTitle[titleKey];
    } else {
      const record: RoutineScheduleRuleRecord = {
        ...(hasOverrides ? { dayOverrides: rules.dayOverrides } : {}),
        ...(hasExcluded ? { excludedDates: rules.excludedDates } : {}),
      };
      store.byId[routineId] = record;
      if (titleKey) store.byTitle[titleKey] = record;
    }
    window.localStorage.setItem(ROUTINE_RULES_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage quota errors
  }
}

export function removeRoutineScheduleRules(routineId: string, title?: string): void {
  if (typeof window === 'undefined') return;
  try {
    const store = loadRoutineScheduleRulesStore();
    delete store.byId[routineId];
    if (title) {
      delete store.byTitle[normalizeTitleKey(title)];
    }
    window.localStorage.setItem(ROUTINE_RULES_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage errors
  }
}

export function hydrateRoutinesWithPrepSteps(routines: ReadonlyArray<RoutineSlot>): RoutineSlot[] {
  const prepStore = loadRoutinePrepStepsStore();
  const rulesStore = loadRoutineScheduleRulesStore();
  return routines.map((slot) => {
    const titleKey = normalizeTitleKey(slot.title);
    const savedPrep =
      slot.prepSteps && slot.prepSteps.length > 0
        ? slot.prepSteps
        : prepStore.byId[slot.id] ?? prepStore.byTitle[titleKey];
    const savedRules = rulesStore.byId[slot.id] ?? rulesStore.byTitle[titleKey];
    const nextDayOverrides =
      slot.dayOverrides && Object.keys(slot.dayOverrides).length > 0
        ? slot.dayOverrides
        : savedRules?.dayOverrides;
    const nextExcludedDates =
      slot.excludedDates && slot.excludedDates.length > 0
        ? slot.excludedDates
        : savedRules?.excludedDates;

    if (
      savedPrep === slot.prepSteps &&
      nextDayOverrides === slot.dayOverrides &&
      nextExcludedDates === slot.excludedDates
    ) {
      return slot;
    }
    return {
      ...slot,
      ...(savedPrep && savedPrep.length > 0 ? { prepSteps: savedPrep } : {}),
      ...(nextDayOverrides && Object.keys(nextDayOverrides).length > 0
        ? { dayOverrides: nextDayOverrides }
        : {}),
      ...(nextExcludedDates && nextExcludedDates.length > 0
        ? { excludedDates: nextExcludedDates }
        : {}),
    };
  });
}
