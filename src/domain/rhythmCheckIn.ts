import { formatMinutesAsClock } from './scheduler';

export interface RhythmObservation {
  id: string;
  itemTitle: string;
  routineId?: string;
  isRecharge: boolean;
  scheduledMinutes: number;
  actualMinutes: number;
  dateKey: string;
  recordedAt: string;
}

export interface AdaptiveRhythmProposal {
  id: string;
  itemTitle: string;
  routineId?: string;
  scheduledMinutes: number;
  suggestedMinutes: number;
  scheduledLabel: string;
  suggestedLabel: string;
  headline: string;
  body: string;
  observationCount: number;
}

export const RHYTHM_OBSERVATIONS_KEY = 'prioritize.rhythm_observations.v1';

export function loadRhythmObservations(
  storage?: Pick<Storage, 'getItem'> | null
): RhythmObservation[] {
  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
    if (!store) return [];
    const raw = store.getItem(RHYTHM_OBSERVATIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is RhythmObservation =>
        Boolean(item) &&
        typeof item.itemTitle === 'string' &&
        typeof item.scheduledMinutes === 'number' &&
        typeof item.actualMinutes === 'number'
    );
  } catch {
    return [];
  }
}

export function saveRhythmObservation(
  observation: RhythmObservation,
  storage?: Pick<Storage, 'getItem' | 'setItem'> | null
): RhythmObservation[] {
  const existing = loadRhythmObservations(storage);
  const next = [...existing.slice(-39), observation];
  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
    store?.setItem(RHYTHM_OBSERVATIONS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
  return next;
}

function normalizeTitleKey(title: string): string {
  return title.trim().toLowerCase().replace(/\s+/g, ' ');
}

/**
 * Evaluates whether an honest check-in ("Actually did Breakfast at 2:00 PM instead of 8:30 AM")
 * warrants proposing a calm 1-tap update to the user's repeating daily rhythm.
 */
export function buildImmediateRhythmProposal(params: {
  itemTitle: string;
  routineId?: string;
  scheduledMinutes: number;
  actualMinutes: number;
  priorObservations?: readonly RhythmObservation[];
}): AdaptiveRhythmProposal | null {
  const delta = Math.abs(params.actualMinutes - params.scheduledMinutes);
  // Only propose shifting the routine if it differed by at least 30 minutes
  if (delta < 30) return null;

  const key = normalizeTitleKey(params.itemTitle);
  const matchingPrior = (params.priorObservations ?? []).filter(
    (obs) =>
      (params.routineId && obs.routineId === params.routineId) ||
      normalizeTitleKey(obs.itemTitle) === key
  );
  const count = matchingPrior.length + 1;
  const scheduledLabel = formatMinutesAsClock(params.scheduledMinutes);
  const suggestedLabel = formatMinutesAsClock(params.actualMinutes);

  return {
    id: `shift:${params.routineId ?? key}:${params.actualMinutes}`,
    itemTitle: params.itemTitle,
    routineId: params.routineId,
    scheduledMinutes: params.scheduledMinutes,
    suggestedMinutes: params.actualMinutes,
    scheduledLabel,
    suggestedLabel,
    observationCount: count,
    headline: `Shift "${params.itemTitle}" to ${suggestedLabel}?`,
    body:
      count >= 2
        ? `You’ve done ${params.itemTitle} around ${suggestedLabel} ${count} times instead of ${scheduledLabel}. Update your daily rhythm so Prioritize plans around your real hours?`
        : `Got it — you caught ${params.itemTitle} at ${suggestedLabel} instead of ${scheduledLabel}. Want to shift it to ${suggestedLabel} on your daily rhythm?`,
  };
}

/**
 * Generates an honest, zero-guilt psychological check-in question for an elapsed item
 * while the user was away from the app.
 */
export function formatWhileAwayPrompt(params: {
  title: string;
  startLabel: string;
  isRecharge: boolean;
  elapsedCount: number;
}): { headerBadge: string; question: string } {
  const headerBadge =
    params.elapsedCount > 1
      ? `While you were away · ${params.elapsedCount} happened`
      : 'While you were away';

  if (params.isRecharge) {
    return {
      headerBadge,
      question: `What about ${params.title}? Did you catch it around ${params.startLabel}, or at a different time?`,
    };
  }

  return {
    headerBadge,
    question: `Honestly, did you get to finish "${params.title}" — or did your day shift?`,
  };
}

export function extractMinutesFromHHMM(hhmm: string): number | null {
  const parts = hhmm.split(':');
  if (parts.length !== 2) return null;
  const h = Number(parts[0]);
  const m = Number(parts[1]);
  if (!Number.isFinite(h) || !Number.isFinite(m) || h < 0 || h > 23 || m < 0 || m > 59) {
    return null;
  }
  return h * 60 + m;
}
