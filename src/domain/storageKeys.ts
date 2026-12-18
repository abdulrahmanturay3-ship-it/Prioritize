/**
 * Centralized browser storage key registry and safe JSON helpers.
 *
 * Keeping every storage key in one module ensures `accountStorage.ts` never misses
 * a user-scoped key during sign-out, account deletion, or account switching.
 */

export const STORAGE_KEYS = {
  // Account ownership marker
  ACTIVE_ACCOUNT_UID: 'prioritize_active_account_uid_v1',

  // User-scoped localStorage keys (purged on sign-out / account switch)
  LOCAL_WORKSPACE: 'prioritize_local_workspace_v1',
  PERSONAL_IDENTITY: 'prioritize_personal_identity_v1',
  EXECUTION_LEARNING: 'prioritize_execution_learning_v1',
  TASK_META: 'prioritize_task_meta_v1',
  MEMORY: 'prioritize_memory_v1',
  COMPLETED_EVENTS: 'prioritize_completed_events_v1',
  MISSED_ROUTINES: 'prioritize_missed_routines_v1',
  MISSED_EVENTS: 'prioritize_missed_events_v1',
  ACTIVE_FOCUS_SESSION: 'prioritize_active_focus_session_v1',
  OFFLINE_QUEUE: 'prioritize_offline_queue_v1',
  ROUTINE_PREP_STEPS: 'prioritize_routine_prep_steps_v1',
  ROUTINE_RULES: 'prioritize_routine_rules_v1',
  ADAPTIVE_RHYTHM: 'prioritize_adaptive_rhythm_v1',
  CHARLIE_TOUR_DONE: 'prioritize_charlie_tour_done_v1',
  CHARLIE_TAP_HINT_SEEN: 'prioritize_charlie_tap_hint_seen_v1',

  // User-scoped sessionStorage keys (purged on sign-out / account switch)
  ONBOARDING_DRAFT_V1: 'prioritize_onboarding_draft_v1',
  ONBOARDING_DRAFT_V2: 'prioritize_onboarding_draft_v2',
  GUEST_MOMENTUM_PROMPTED: 'prioritize_guest_momentum_prompted',
} as const;

export type StorageBackend = 'local' | 'session';

function getBrowserStorage(backend: StorageBackend): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    return backend === 'local' ? window.localStorage : window.sessionStorage;
  } catch {
    return null;
  }
}

export function readStorageString(key: string, backend: StorageBackend = 'local'): string | null {
  const storage = getBrowserStorage(backend);
  if (!storage) return null;
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
}

export function writeStorageString(
  key: string,
  value: string,
  backend: StorageBackend = 'local'
): boolean {
  const storage = getBrowserStorage(backend);
  if (!storage) return false;
  try {
    storage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function removeStorageKey(key: string, backend: StorageBackend = 'local'): void {
  const storage = getBrowserStorage(backend);
  if (!storage) return;
  try {
    storage.removeItem(key);
  } catch {
    // Ignore restricted/private-browsing storage errors
  }
}

export function readStorageJson<T>(
  key: string,
  fallback: T,
  backend: StorageBackend = 'local'
): T {
  const raw = readStorageString(key, backend);
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function writeStorageJson<T>(
  key: string,
  value: T,
  backend: StorageBackend = 'local'
): boolean {
  try {
    return writeStorageString(key, JSON.stringify(value), backend);
  } catch {
    return false;
  }
}
