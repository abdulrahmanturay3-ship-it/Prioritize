export type CompletionCelebrationKind = 'on_time' | 'finished_late';

export interface CompletionCelebrationEvent {
  id: number;
  kind: CompletionCelebrationKind;
  taskTitle: string;
  headline: string;
  subline: string;
}

export const SFX_STORAGE_KEY = 'prioritize.sfx.v1';

/**
 * Loads the user's tactile SFX preference (enabled by default).
 */
export function loadSfxEnabled(
  storage?: Pick<Storage, 'getItem'> | null
): boolean {
  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
    if (!store) return true;
    const raw = store.getItem(SFX_STORAGE_KEY);
    if (raw === '0' || raw === 'false' || raw === 'off') return false;
    return true;
  } catch {
    return true;
  }
}

/**
 * Persists the user's tactile SFX preference safely.
 */
export function saveSfxEnabled(
  enabled: boolean,
  storage?: Pick<Storage, 'setItem'> | null
): void {
  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
    if (!store) return;
    store.setItem(SFX_STORAGE_KEY, enabled ? '1' : '0');
  } catch {
    // Ignore storage quota or private mode errors
  }
}

/**
 * Classifies a completed task/block/event into either a crisp on-time confetti celebration
 * or a warm, encouraging late-completion Thumbs-Up celebration (zero guilt).
 */
export function classifyCompletionOutcome(params: {
  nowMs: number;
  scheduledEndMs?: number | null;
  graceMinutes?: number;
  taskTitle?: string;
}): Omit<CompletionCelebrationEvent, 'id'> {
  const cleanTitle = (params.taskTitle ?? '').trim() || 'Task';
  const graceMs = Math.max(0, (params.graceMinutes ?? 5) * 60_000);
  const hasValidEnd =
    typeof params.scheduledEndMs === 'number' && Number.isFinite(params.scheduledEndMs);

  const isLate = hasValidEnd && params.nowMs > (params.scheduledEndMs as number) + graceMs;

  if (isLate) {
    return {
      kind: 'finished_late',
      taskTitle: cleanTitle,
      headline: 'Late, but you showed up!',
      subline: 'Finished strong—that momentum still counts.',
    };
  }

  return {
    kind: 'on_time',
    taskTitle: cleanTitle,
    headline: 'Nailed it!',
    subline: 'Right on pace—keep your calm rhythm rolling.',
  };
}
