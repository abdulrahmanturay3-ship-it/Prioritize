export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface ExecutionSessionSnapshot {
  dayKey: string;
  dismissedStartKeys: string[];
  dismissedEndKeys: string[];
  warnedEndKeys: string[];
  lastAlarmedKey: string | null;
  snoozedUntil: Record<string, number>;
  checkInSnoozedDay: string | null;
  rescueDismissedKey: string | null;
}

export interface HydratedExecutionRefs {
  dismissedStartKeys: Set<string>;
  dismissedEndKeys: Set<string>;
  warnedEndKeys: Set<string>;
  snoozedUntil: Map<string, number>;
  lastAlarmedKey: string | null;
}

export const EXECUTION_SESSION_STORAGE_KEY = 'prioritize_exec_session_v1';

function resolveStorage(storage?: StorageLike | null): StorageLike | null {
  if (storage !== undefined) return storage;
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      return window.sessionStorage;
    }
  } catch {
    // Private browsing or blocked storage
  }
  return null;
}

export function createEmptyExecutionSession(dayKey: string): ExecutionSessionSnapshot {
  return {
    dayKey,
    dismissedStartKeys: [],
    dismissedEndKeys: [],
    warnedEndKeys: [],
    lastAlarmedKey: null,
    snoozedUntil: {},
    checkInSnoozedDay: null,
    rescueDismissedKey: null,
  };
}

export function loadExecutionSession(
  dayKey: string,
  nowMs: number,
  storage?: StorageLike | null
): ExecutionSessionSnapshot {
  const store = resolveStorage(storage);
  if (!store) return createEmptyExecutionSession(dayKey);
  try {
    const raw = store.getItem(EXECUTION_SESSION_STORAGE_KEY);
    if (!raw) return createEmptyExecutionSession(dayKey);
    const parsed = JSON.parse(raw) as Partial<ExecutionSessionSnapshot> | null;
    if (!parsed || typeof parsed !== 'object' || parsed.dayKey !== dayKey) {
      return createEmptyExecutionSession(dayKey);
    }

    const prunedSnoozes: Record<string, number> = {};
    if (parsed.snoozedUntil && typeof parsed.snoozedUntil === 'object') {
      for (const [key, untilMs] of Object.entries(parsed.snoozedUntil)) {
        if (typeof untilMs === 'number' && Number.isFinite(untilMs) && untilMs > nowMs) {
          prunedSnoozes[key] = untilMs;
        }
      }
    }

    return {
      dayKey,
      dismissedStartKeys: Array.isArray(parsed.dismissedStartKeys)
        ? parsed.dismissedStartKeys.filter((k): k is string => typeof k === 'string')
        : [],
      dismissedEndKeys: Array.isArray(parsed.dismissedEndKeys)
        ? parsed.dismissedEndKeys.filter((k): k is string => typeof k === 'string')
        : [],
      warnedEndKeys: Array.isArray(parsed.warnedEndKeys)
        ? parsed.warnedEndKeys.filter((k): k is string => typeof k === 'string')
        : [],
      lastAlarmedKey: typeof parsed.lastAlarmedKey === 'string' ? parsed.lastAlarmedKey : null,
      snoozedUntil: prunedSnoozes,
      checkInSnoozedDay:
        typeof parsed.checkInSnoozedDay === 'string' ? parsed.checkInSnoozedDay : null,
      rescueDismissedKey:
        typeof parsed.rescueDismissedKey === 'string' ? parsed.rescueDismissedKey : null,
    };
  } catch {
    return createEmptyExecutionSession(dayKey);
  }
}

export function saveExecutionSession(
  snapshot: ExecutionSessionSnapshot,
  storage?: StorageLike | null
): void {
  const store = resolveStorage(storage);
  if (!store) return;
  try {
    store.setItem(EXECUTION_SESSION_STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function clearExecutionSession(storage?: StorageLike | null): void {
  const store = resolveStorage(storage);
  if (!store) return;
  try {
    store.removeItem(EXECUTION_SESSION_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

export function hydrateExecutionRefsFromSession(
  dayKey: string,
  nowMs: number,
  storage?: StorageLike | null
): HydratedExecutionRefs {
  const snap = loadExecutionSession(dayKey, nowMs, storage);
  return {
    dismissedStartKeys: new Set(snap.dismissedStartKeys),
    dismissedEndKeys: new Set(snap.dismissedEndKeys),
    warnedEndKeys: new Set(snap.warnedEndKeys),
    snoozedUntil: new Map(Object.entries(snap.snoozedUntil)),
    lastAlarmedKey: snap.lastAlarmedKey,
  };
}

export function persistExecutionRefsToSession(
  dayKey: string,
  refs: HydratedExecutionRefs,
  nowMs: number,
  storage?: StorageLike | null
): void {
  const existing = loadExecutionSession(dayKey, nowMs, storage);
  const activeSnoozes: Record<string, number> = {};
  refs.snoozedUntil.forEach((untilMs, key) => {
    if (Number.isFinite(untilMs) && untilMs > nowMs) {
      activeSnoozes[key] = untilMs;
    }
  });

  saveExecutionSession(
    {
      ...existing,
      dayKey,
      dismissedStartKeys: Array.from(refs.dismissedStartKeys).slice(-200),
      dismissedEndKeys: Array.from(refs.dismissedEndKeys).slice(-200),
      warnedEndKeys: Array.from(refs.warnedEndKeys).slice(-200),
      lastAlarmedKey: refs.lastAlarmedKey,
      snoozedUntil: activeSnoozes,
    },
    storage
  );
}

export function getCheckInSnoozed(dayKey: string, storage?: StorageLike | null): boolean {
  const snap = loadExecutionSession(dayKey, Date.now(), storage);
  return snap.checkInSnoozedDay === dayKey;
}

export function setCheckInSnoozed(
  dayKey: string,
  snoozed: boolean,
  storage?: StorageLike | null
): void {
  const snap = loadExecutionSession(dayKey, Date.now(), storage);
  saveExecutionSession(
    {
      ...snap,
      dayKey,
      checkInSnoozedDay: snoozed ? dayKey : null,
    },
    storage
  );
}

export function getDismissedRescueKey(
  dayKey: string,
  storage?: StorageLike | null
): string | null {
  const snap = loadExecutionSession(dayKey, Date.now(), storage);
  return snap.rescueDismissedKey;
}

export function setDismissedRescueKey(
  dayKey: string,
  key: string | null,
  storage?: StorageLike | null
): void {
  const snap = loadExecutionSession(dayKey, Date.now(), storage);
  saveExecutionSession(
    {
      ...snap,
      dayKey,
      rescueDismissedKey: key,
    },
    storage
  );
}

export function isStaleRequestSeq(requestSeq: number, latestSeq: number): boolean {
  return requestSeq !== latestSeq;
}
