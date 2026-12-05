import type { UserSettings } from './types';

export type SessionOutcome = 'COMPLETED' | 'PARTIAL' | 'DEFERRED';
export type EnergyFeeling = 'ENERGIZED' | 'STEADY' | 'DRAINED';
export type TimeOfDayBucket = 'MORNING' | 'AFTERNOON' | 'EVENING';
export type MemoryFactCategory = 'RHYTHM' | 'BOUNDARY' | 'FOCUS' | 'GOAL';

export interface MemorySessionRecord {
  id: string;
  taskId: string;
  taskTitle: string;
  projectName: string;
  plannedMinutes: number;
  actualMinutes: number;
  addedExtraMinutes: number;
  outcome: SessionOutcome;
  energyAfter: EnergyFeeling;
  reflectionNote: string;
  completedAt: string;
  timeOfDay: TimeOfDayBucket;
}

export interface PersonalMemoryFact {
  id: string;
  text: string;
  category: MemoryFactCategory;
  createdAt: string;
}

export interface MemoryState {
  sessions: MemorySessionRecord[];
  facts: PersonalMemoryFact[];
}

export interface MemoryInsightsSummary {
  totalSessionsLogged: number;
  completionRatePct: number;
  avgEstimationDeltaPct: number;
  avgEstimationDeltaMinutes: number;
  totalExtraMinutesAdded: number;
  bestEnergyWindow: 'Morning' | 'Afternoon' | 'Evening';
  suggestedEstimateMultiplier: number;
  adaptiveImprovements: Array<{
    id: string;
    title: string;
    detail: string;
    impact: string;
  }>;
}

const STORAGE_KEY = 'prioritize_personal_memory_v2';

export function getTimeOfDayBucket(dateOrMs: number | Date): TimeOfDayBucket {
  const hour = (dateOrMs instanceof Date ? dateOrMs : new Date(dateOrMs)).getHours();
  if (hour < 12) return 'MORNING';
  if (hour < 17) return 'AFTERNOON';
  return 'EVENING';
}

export function createSeededMemoryState(nowMs: number = Date.now()): MemoryState {
  const dayMs = 24 * 60 * 60 * 1000;
  return {
    sessions: [
      {
        id: 'mem-seed-1',
        taskId: 'hist-1',
        taskTitle: 'Finish my main project',
        projectName: 'Main Work',
        plannedMinutes: 60,
        actualMinutes: 75,
        addedExtraMinutes: 15,
        outcome: 'COMPLETED',
        energyAfter: 'ENERGIZED',
        reflectionNote: 'Quiet mornings help me get big things done much faster.',
        completedAt: new Date(nowMs - 1 * dayMs).toISOString(),
        timeOfDay: 'MORNING',
      },
      {
        id: 'mem-seed-2',
        taskId: 'hist-2',
        taskTitle: 'Tidy notes and plan tomorrow',
        projectName: 'Everyday',
        plannedMinutes: 45,
        actualMinutes: 50,
        addedExtraMinutes: 5,
        outcome: 'COMPLETED',
        energyAfter: 'STEADY',
        reflectionNote: 'Taking a short break halfway kept my head clear.',
        completedAt: new Date(nowMs - 2 * dayMs).toISOString(),
        timeOfDay: 'AFTERNOON',
      },
      {
        id: 'mem-seed-3',
        taskId: 'hist-3',
        taskTitle: 'Reply to emails and bills',
        projectName: 'Quick Tasks',
        plannedMinutes: 60,
        actualMinutes: 80,
        addedExtraMinutes: 20,
        outcome: 'PARTIAL',
        energyAfter: 'DRAINED',
        reflectionNote: 'Paperwork late in the day makes me tired faster.',
        completedAt: new Date(nowMs - 3 * dayMs).toISOString(),
        timeOfDay: 'EVENING',
      },
      {
        id: 'mem-seed-4',
        taskId: 'hist-4',
        taskTitle: 'Morning water and quick plan',
        projectName: 'Personal',
        plannedMinutes: 30,
        actualMinutes: 25,
        addedExtraMinutes: 0,
        outcome: 'COMPLETED',
        energyAfter: 'ENERGIZED',
        reflectionNote: 'Starting slow with water made the whole day feel calm.',
        completedAt: new Date(nowMs - 4 * dayMs).toISOString(),
        timeOfDay: 'MORNING',
      },
    ],
    facts: [
      {
        id: 'fact-seed-1',
        text: 'Do my hardest task earlier in the day when I feel fresh.',
        category: 'FOCUS',
        createdAt: new Date(nowMs - 5 * dayMs).toISOString(),
      },
      {
        id: 'fact-seed-2',
        text: 'Keep a short 10 minute rest after calls or meetings.',
        category: 'BOUNDARY',
        createdAt: new Date(nowMs - 4 * dayMs).toISOString(),
      },
      {
        id: 'fact-seed-3',
        text: 'Give bigger tasks a little extra time so I never feel rushed.',
        category: 'RHYTHM',
        createdAt: new Date(nowMs - 2 * dayMs).toISOString(),
      },
    ],
  };
}

export function recordSessionMemory(
  state: MemoryState,
  entry: Omit<MemorySessionRecord, 'id' | 'completedAt' | 'timeOfDay'> & {
    completedAt?: string;
    timeOfDay?: TimeOfDayBucket;
  }
): MemoryState {
  const completedAt = entry.completedAt ?? new Date().toISOString();
  const timeOfDay = entry.timeOfDay ?? getTimeOfDayBucket(new Date(completedAt));
  const record: MemorySessionRecord = {
    id: `mem-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    taskId: entry.taskId,
    taskTitle: entry.taskTitle,
    projectName: entry.projectName,
    plannedMinutes: Math.max(1, Math.round(entry.plannedMinutes)),
    actualMinutes: Math.max(1, Math.round(entry.actualMinutes)),
    addedExtraMinutes: Math.max(0, Math.round(entry.addedExtraMinutes)),
    outcome: entry.outcome,
    energyAfter: entry.energyAfter,
    reflectionNote: entry.reflectionNote.trim(),
    completedAt,
    timeOfDay,
  };
  return {
    ...state,
    sessions: [record, ...state.sessions].slice(0, 200),
  };
}

export function addPersonalMemoryFact(
  state: MemoryState,
  text: string,
  category: MemoryFactCategory
): MemoryState {
  const cleaned = text.trim();
  if (!cleaned) return state;
  const nextFact: PersonalMemoryFact = {
    id: `fact-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    text: cleaned,
    category,
    createdAt: new Date().toISOString(),
  };
  return {
    ...state,
    facts: [nextFact, ...state.facts].slice(0, 100),
  };
}

export function removePersonalMemoryFact(state: MemoryState, id: string): MemoryState {
  return {
    ...state,
    facts: state.facts.filter((f) => f.id !== id),
  };
}

export function computeMemoryInsights(
  state: MemoryState,
  user?: UserSettings | null
): MemoryInsightsSummary {
  const sessions = state.sessions;
  const totalSessionsLogged = sessions.length;

  if (totalSessionsLogged === 0) {
    const fallbackWindow =
      user?.peakFocus === 'EVENING'
        ? 'Evening'
        : user?.peakFocus === 'MIDDAY'
          ? 'Afternoon'
          : 'Morning';
    return {
      totalSessionsLogged: 0,
      completionRatePct: 100,
      avgEstimationDeltaPct: 0,
      avgEstimationDeltaMinutes: 0,
      totalExtraMinutesAdded: 0,
      bestEnergyWindow: fallbackWindow,
      suggestedEstimateMultiplier: 1,
      adaptiveImprovements: [
        {
          id: 'imp-start',
          title: 'Ready to learn your pace',
          detail: 'Finish a task and tap the quick check-in so Prioritize learns how long things really take you.',
          impact: 'Learns as you go',
        },
      ],
    };
  }

  const completedCount = sessions.filter((s) => s.outcome === 'COMPLETED').length;
  const completionRatePct = Math.round((completedCount / totalSessionsLogged) * 100);

  let totalPlanned = 0;
  let totalActual = 0;
  let totalExtra = 0;

  const energyScores: Record<TimeOfDayBucket, { score: number; count: number }> = {
    MORNING: { score: 0, count: 0 },
    AFTERNOON: { score: 0, count: 0 },
    EVENING: { score: 0, count: 0 },
  };

  for (const s of sessions) {
    totalPlanned += s.plannedMinutes;
    totalActual += s.actualMinutes;
    totalExtra += s.addedExtraMinutes;

    const pts = s.energyAfter === 'ENERGIZED' ? 3 : s.energyAfter === 'STEADY' ? 2 : 1;
    energyScores[s.timeOfDay].score += pts;
    energyScores[s.timeOfDay].count += 1;
  }

  const avgEstimationDeltaPct =
    totalPlanned > 0 ? Math.round(((totalActual - totalPlanned) / totalPlanned) * 100) : 0;
  const avgEstimationDeltaMinutes = Math.round((totalActual - totalPlanned) / totalSessionsLogged);

  const rawMultiplier = totalPlanned > 0 ? totalActual / totalPlanned : 1;
  const suggestedEstimateMultiplier = Math.max(0.8, Math.min(1.5, Math.round(rawMultiplier * 100) / 100));

  const bucketRank = (['MORNING', 'AFTERNOON', 'EVENING'] as const)
    .map((bucket) => ({
      bucket,
      avg: energyScores[bucket].count > 0 ? energyScores[bucket].score / energyScores[bucket].count : 0,
      count: energyScores[bucket].count,
    }))
    .sort((a, b) => b.avg - a.avg || b.count - a.count);

  const bestBucket = bucketRank[0]?.count > 0 ? bucketRank[0].bucket : 'MORNING';
  const bestEnergyWindow: 'Morning' | 'Afternoon' | 'Evening' =
    bestBucket === 'MORNING' ? 'Morning' : bestBucket === 'AFTERNOON' ? 'Afternoon' : 'Evening';

  const adaptiveImprovements: MemoryInsightsSummary['adaptiveImprovements'] = [];

  if (avgEstimationDeltaPct >= 10) {
    adaptiveImprovements.push({
      id: 'imp-buffer',
      title: `Give big tasks +${Math.max(10, avgEstimationDeltaMinutes)} min extra`,
      detail: `Your recent tasks usually took a bit longer than planned, so a little extra room keeps you relaxed.`,
      impact: 'Less rushing',
    });
  } else if (avgEstimationDeltaPct <= -10) {
    adaptiveImprovements.push({
      id: 'imp-fast',
      title: 'You often finish early',
      detail: `You finish tasks faster than you think, leaving you extra free time each day.`,
      impact: 'More free time',
    });
  } else {
    adaptiveImprovements.push({
      id: 'imp-calibrated',
      title: 'Your timing is spot on',
      detail: `Your tasks take almost the exact time you picked for them.`,
      impact: 'Steady pace',
    });
  }

  adaptiveImprovements.push({
    id: 'imp-peak',
    title: `${bestEnergyWindow} feels easiest for you`,
    detail: `You feel the freshest after ${bestEnergyWindow.toLowerCase()} tasks. Put your biggest goal there.`,
    impact: 'Best time of day',
  });

  if (totalExtra > 0) {
    adaptiveImprovements.push({
      id: 'imp-extra',
      title: `Saved ${totalExtra} min of extra pace clues`,
      detail: 'Whenever you add extra time, Prioritize remembers it to make future days calmer.',
      impact: 'Smarter plans',
    });
  }

  return {
    totalSessionsLogged,
    completionRatePct,
    avgEstimationDeltaPct,
    avgEstimationDeltaMinutes,
    totalExtraMinutesAdded: totalExtra,
    bestEnergyWindow,
    suggestedEstimateMultiplier,
    adaptiveImprovements,
  };
}

export function loadMemoryState(_nowMs: number = Date.now()): MemoryState {
  try {
    if (typeof window === 'undefined') return { sessions: [], facts: [] };
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return { sessions: [], facts: [] };
    }
    const parsed = JSON.parse(raw) as Partial<MemoryState>;
    if (Array.isArray(parsed.sessions) && Array.isArray(parsed.facts)) {
      return {
        sessions: parsed.sessions,
        facts: parsed.facts,
      };
    }
    return { sessions: [], facts: [] };
  } catch {
    return { sessions: [], facts: [] };
  }
}

export function saveMemoryState(state: MemoryState): void {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}
