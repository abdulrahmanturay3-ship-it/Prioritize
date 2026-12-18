import type { FixedEvent, RoutineSlot, UserSettings } from './types';
import { formatMinutesAsClock } from './scheduler';

export interface AdaptiveRoutineSuggestion {
  id: string;
  headline: string;
  body: string;
  wakeLabel: string;
  mealLabel: string | null;
  sleepLabel: string;
}

export const ADAPTIVE_ROUTINE_DISMISS_KEY = 'prioritize.adaptive_routine_dismissed.v1';

/**
 * Loads previously dismissed or locked adaptive routine prompt IDs.
 */
export function loadDismissedAdaptiveRoutineIds(
  storage?: Pick<Storage, 'getItem'> | null
): Set<string> {
  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
    if (!store) return new Set();
    const raw = store.getItem(ADAPTIVE_ROUTINE_DISMISS_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((item): item is string => typeof item === 'string'));
  } catch {
    return new Set();
  }
}

/**
 * Persists a dismissed/locked adaptive routine prompt ID so it does not nag.
 */
export function markAdaptiveRoutineHandled(
  suggestionId: string,
  storage?: Pick<Storage, 'getItem' | 'setItem'> | null
): void {
  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
    if (!store) return;
    const set = loadDismissedAdaptiveRoutineIds(store);
    set.add(suggestionId);
    store.setItem(ADAPTIVE_ROUTINE_DISMISS_KEY, JSON.stringify(Array.from(set).slice(-12)));
  } catch {
    // Ignore storage errors
  }
}

function getMinutesOfDayFromIso(iso: string): number | null {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return null;
  const d = new Date(ms);
  return d.getHours() * 60 + d.getMinutes();
}

/**
 * Inspects the user's real wake/sleep settings, recurring routines, and meal events
 * to propose a calm "Lock this daily rhythm in?" suggestion when appropriate.
 */
export function detectAdaptiveRoutineSuggestion(params: {
  user: Pick<UserSettings, 'wakeMinutes' | 'sleepMinutes' | 'workStartMinutes' | 'hasCompletedOnboarding'>;
  events: ReadonlyArray<Pick<FixedEvent, 'title' | 'category' | 'startAt'>>;
  routines: ReadonlyArray<Pick<RoutineSlot, 'title' | 'category' | 'startMinutes' | 'isActive'>>;
  dismissedIds?: ReadonlySet<string>;
}): AdaptiveRoutineSuggestion | null {
  const { user, events, routines, dismissedIds } = params;
  if (!user.hasCompletedOnboarding) return null;

  const activeRoutines = routines.filter((r) => r.isActive);
  // If user already has 3+ active saved routines, their rhythm is already locked in
  if (activeRoutines.length >= 3) return null;

  const wakeMinutes =
    typeof user.wakeMinutes === 'number' && Number.isFinite(user.wakeMinutes)
      ? user.wakeMinutes
      : typeof user.workStartMinutes === 'number'
        ? Math.max(300, user.workStartMinutes - 60)
        : 450;

  const sleepMinutes =
    typeof user.sleepMinutes === 'number' && Number.isFinite(user.sleepMinutes)
      ? user.sleepMinutes
      : 1380;

  const mealEvent = events.find(
    (e) => e.category === 'LUNCH' || /breakfast|lunch|dinner|eat|meal/i.test(e.title)
  );
  const mealMinutes = mealEvent ? getMinutesOfDayFromIso(mealEvent.startAt) : null;

  const wakeLabel = formatMinutesAsClock(wakeMinutes);
  const sleepLabel = formatMinutesAsClock(sleepMinutes);
  const mealLabel = mealMinutes !== null ? formatMinutesAsClock(mealMinutes) : null;

  const id = `rhythm:${wakeMinutes}:${mealMinutes ?? 'none'}:${sleepMinutes}`;
  if (dismissedIds?.has(id)) return null;

  const headline = mealLabel
    ? `Save your ${wakeLabel} wake-up & ${mealLabel} meal times?`
    : `Save your ${wakeLabel} – ${sleepLabel} daily hours?`;

  const body = mealLabel
    ? `Charlie saw your day starts around ${wakeLabel} with a meal around ${mealLabel}. Save them so tasks never cover your meal time.`
    : `Charlie saw your day runs from ${wakeLabel} to ${sleepLabel}. Save your wake-up, meal, and bedtime reminders so they repeat every day.`;

  return {
    id,
    headline,
    body,
    wakeLabel,
    mealLabel,
    sleepLabel,
  };
}
