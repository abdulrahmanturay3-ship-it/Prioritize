export interface FocusSessionState {
  blockId: string;
  taskId: string;
  taskTitle: string;
  projectName?: string;
  totalSeconds: number;
  remainingSecondsAtAnchor: number;
  anchorTimestampMs: number;
  blockStartMs?: number;
  blockEndMs?: number;
  addedExtraMinutes?: number;
  isRunning: boolean;
  activeSubtaskId?: string | null;
}

export interface LiveBlockProgress {
  elapsedSeconds: number;
  remainingSeconds: number;
  progressRatio: number; // 0..1 elapsed fraction
  progressPct: number; // 0..100
  simulatedCurrentMs: number; // interpolates smoothly from blockStartMs -> blockEndMs
  isTimeUp: boolean;
}

const STORAGE_KEY = 'prioritize_active_focus_session_v1';

export function startFocusSession(params: {
  blockId: string;
  taskId: string;
  taskTitle: string;
  projectName?: string;
  durationMinutes: number;
  blockStartMs?: number;
  blockEndMs?: number;
  nowMs?: number;
}): FocusSessionState {
  const totalSeconds = Math.max(60, Math.round(params.durationMinutes * 60));
  const now = params.nowMs ?? Date.now();
  return {
    blockId: params.blockId,
    taskId: params.taskId,
    taskTitle: params.taskTitle,
    projectName: params.projectName,
    totalSeconds,
    remainingSecondsAtAnchor: totalSeconds,
    anchorTimestampMs: now,
    blockStartMs: params.blockStartMs ?? now,
    blockEndMs: params.blockEndMs ?? now + totalSeconds * 1000,
    addedExtraMinutes: 0,
    isRunning: true,
    activeSubtaskId: null,
  };
}

/**
 * Wall-clock accurate remaining seconds so timers never drift or stop
 * when navigating between screens, tabs, or drawers.
 */
export function computeFocusRemainingSeconds(
  session: FocusSessionState,
  nowMs: number = Date.now()
): number {
  if (!session.isRunning) {
    return Math.max(0, Math.round(session.remainingSecondsAtAnchor));
  }
  const elapsedSeconds = Math.max(0, Math.floor((nowMs - session.anchorTimestampMs) / 1000));
  return Math.max(0, session.remainingSecondsAtAnchor - elapsedSeconds);
}

/**
 * Computes real-time progression across the scheduled block window (e.g. 9:45 -> 10:45)
 * moving smoothly by the minute and by the second as the focus session ticks.
 */
export function computeLiveBlockProgress(
  session: FocusSessionState,
  nowMs: number = Date.now()
): LiveBlockProgress {
  const remainingSeconds = computeFocusRemainingSeconds(session, nowMs);
  const elapsedSeconds = Math.max(0, session.totalSeconds - remainingSeconds);
  const progressRatio =
    session.totalSeconds > 0
      ? Math.max(0, Math.min(1, elapsedSeconds / session.totalSeconds))
      : 1;
  const progressPct = Math.round(progressRatio * 100);

  const startMs = session.blockStartMs ?? session.anchorTimestampMs;
  const endMs = session.blockEndMs ?? startMs + session.totalSeconds * 1000;
  const simulatedCurrentMs = Math.round(startMs + (endMs - startMs) * progressRatio);

  return {
    elapsedSeconds,
    remainingSeconds,
    progressRatio,
    progressPct,
    simulatedCurrentMs,
    isTimeUp: remainingSeconds === 0,
  };
}

export function pauseFocusSession(
  session: FocusSessionState,
  nowMs: number = Date.now()
): FocusSessionState {
  if (!session.isRunning) return session;
  return {
    ...session,
    remainingSecondsAtAnchor: computeFocusRemainingSeconds(session, nowMs),
    anchorTimestampMs: nowMs,
    isRunning: false,
  };
}

export function resumeFocusSession(
  session: FocusSessionState,
  nowMs: number = Date.now()
): FocusSessionState {
  if (session.isRunning) return session;
  return {
    ...session,
    anchorTimestampMs: nowMs,
    isRunning: true,
  };
}

export function toggleFocusSession(
  session: FocusSessionState,
  nowMs: number = Date.now()
): FocusSessionState {
  return session.isRunning
    ? pauseFocusSession(session, nowMs)
    : resumeFocusSession(session, nowMs);
}

export function extendFocusSession(
  session: FocusSessionState,
  extraMinutes: number,
  nowMs: number = Date.now()
): FocusSessionState {
  const extraSec = Math.max(0, Math.round(extraMinutes * 60));
  const currentLeft = computeFocusRemainingSeconds(session, nowMs);
  return {
    ...session,
    totalSeconds: session.totalSeconds + extraSec,
    remainingSecondsAtAnchor: currentLeft + extraSec,
    anchorTimestampMs: nowMs,
    blockEndMs: (session.blockEndMs ?? nowMs) + extraSec * 1000,
    addedExtraMinutes: (session.addedExtraMinutes ?? 0) + Math.round(extraMinutes),
    isRunning: true,
  };
}

export function triggerTimeUpSession(
  session: FocusSessionState,
  nowMs: number = Date.now()
): FocusSessionState {
  return {
    ...session,
    remainingSecondsAtAnchor: 0,
    anchorTimestampMs: nowMs,
    isRunning: false,
  };
}

export function formatCountdownClock(seconds: number): string {
  const clamped = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = clamped % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatClockWithSeconds(ms: number): string {
  const d = new Date(ms);
  const h = d.getHours();
  const m = d.getMinutes();
  const s = d.getSeconds();
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')} ${suffix}`;
}

export function loadPersistedFocusSession(): FocusSessionState | null {
  try {
    if (typeof window === 'undefined') return null;
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<FocusSessionState>;
    if (
      parsed &&
      typeof parsed.blockId === 'string' &&
      typeof parsed.taskId === 'string' &&
      typeof parsed.totalSeconds === 'number' &&
      typeof parsed.remainingSecondsAtAnchor === 'number' &&
      typeof parsed.anchorTimestampMs === 'number'
    ) {
      return {
        blockId: parsed.blockId,
        taskId: parsed.taskId,
        taskTitle: parsed.taskTitle || 'Focus Block',
        projectName: parsed.projectName,
        totalSeconds: parsed.totalSeconds,
        remainingSecondsAtAnchor: parsed.remainingSecondsAtAnchor,
        anchorTimestampMs: parsed.anchorTimestampMs,
        blockStartMs: parsed.blockStartMs,
        blockEndMs: parsed.blockEndMs,
        addedExtraMinutes: parsed.addedExtraMinutes ?? 0,
        isRunning: Boolean(parsed.isRunning),
        activeSubtaskId: parsed.activeSubtaskId ?? null,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function persistFocusSession(session: FocusSessionState | null): void {
  try {
    if (typeof window === 'undefined') return;
    if (!session) {
      window.localStorage.removeItem(STORAGE_KEY);
      return;
    }
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
  } catch {
    // Ignore storage quota issues
  }
}
