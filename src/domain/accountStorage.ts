import type { UserSettings } from './types';
import {
  createDefaultIdentityProfile,
  isValidAvatarDataUrl,
  type PersonalIdentityProfile,
} from './userProfile';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const ACTIVE_ACCOUNT_UID_KEY = 'prioritize_active_account_uid_v1';

/**
 * Exhaustive list of every browser storage key that holds user-specific data.
 * Whenever a user signs out, deletes their account, or switches to a different UID,
 * ALL of these keys are purged so Account B can NEVER see Account A's avatar,
 * bio, tasks, memories, feedback, or queued offline mutations.
 *
 * Intentionally excludes purely device-level UI preferences (theme, sound toggle).
 */
export const USER_SCOPED_LOCAL_STORAGE_KEYS: readonly string[] = [
  'prioritize_local_workspace_v1',
  'prioritize_personal_identity_v1',
  'prioritize_execution_learning_v1',
  'prioritize_task_meta_v1',
  'prioritize_memory_v1',
  'prioritize_completed_events_v1',
  'prioritize_missed_routines_v1',
  'prioritize_missed_events_v1',
  'prioritize_active_focus_session_v1',
  'prioritize_offline_queue_v1',
  'prioritize_routine_prep_steps_v1',
  'prioritize_routine_rules_v1',
  'prioritize_adaptive_rhythm_v1',
];

export const USER_SCOPED_SESSION_STORAGE_KEYS: readonly string[] = [
  'prioritize_onboarding_draft_v1',
  'prioritize_onboarding_draft_v2',
  'prioritize_completed_events_v1',
];

function getSafeLocalStorage(override?: StorageLike | null): StorageLike | null {
  if (override !== undefined) return override;
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function getSafeSessionStorage(override?: StorageLike | null): StorageLike | null {
  if (override !== undefined) return override;
  if (typeof window === 'undefined') return null;
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

/**
 * Removes every user-specific key from localStorage and sessionStorage.
 * Must be called on Sign Out, Account Deletion, and whenever the authenticated UID changes.
 */
export function purgeAllUserScopedStorage(options?: {
  local?: StorageLike | null;
  session?: StorageLike | null;
  clearActiveUid?: boolean;
}): void {
  const local = getSafeLocalStorage(options?.local);
  const session = getSafeSessionStorage(options?.session);

  if (local) {
    for (const key of USER_SCOPED_LOCAL_STORAGE_KEYS) {
      try {
        local.removeItem(key);
      } catch {
        // Ignore storage restrictions
      }
    }
    if (options?.clearActiveUid !== false) {
      try {
        local.removeItem(ACTIVE_ACCOUNT_UID_KEY);
      } catch {
        // Ignore
      }
    }
  }

  if (session) {
    for (const key of USER_SCOPED_SESSION_STORAGE_KEYS) {
      try {
        session.removeItem(key);
      } catch {
        // Ignore
      }
    }
  }
}

/**
 * Verifies whether the currently signed-in UID matches the browser's last-active UID.
 * If a different user signs in (or transitioning from a previous account), purges all
 * user-scoped local caches immediately before hydrating the new account.
 * Returns `{ switchedAccount: boolean, previousUid: string | null }`.
 */
export function reconcileAccountStorageOwner(
  nextUid: string | null,
  options?: { local?: StorageLike | null; session?: StorageLike | null }
): { switchedAccount: boolean; previousUid: string | null } {
  const local = getSafeLocalStorage(options?.local);
  if (!local) return { switchedAccount: false, previousUid: null };

  let previousUid: string | null = null;
  try {
    previousUid = local.getItem(ACTIVE_ACCOUNT_UID_KEY);
  } catch {
    previousUid = null;
  }

  // Signed out -> purge everything owned by the previous signed-in account
  if (!nextUid) {
    if (previousUid) {
      purgeAllUserScopedStorage({ ...options, clearActiveUid: true });
      return { switchedAccount: true, previousUid };
    }
    return { switchedAccount: false, previousUid: null };
  }

  // Different signed-in user -> purge all caches before binding new UID
  if (previousUid && previousUid !== nextUid) {
    purgeAllUserScopedStorage({ ...options, clearActiveUid: false });
    try {
      local.setItem(ACTIVE_ACCOUNT_UID_KEY, nextUid);
    } catch {
      // Ignore
    }
    return { switchedAccount: true, previousUid };
  }

  // First time binding a signed-in user on a device that had unowned guest/previous caches
  if (!previousUid) {
    try {
      local.setItem(ACTIVE_ACCOUNT_UID_KEY, nextUid);
    } catch {
      // Ignore
    }
    return { switchedAccount: false, previousUid: null };
  }

  return { switchedAccount: false, previousUid };
}

/**
 * Authoritatively builds a signed-in user's PersonalIdentityProfile strictly from
 * their own cloud database record — NEVER inheriting avatarUrl, bio, careerRole,
 * hobbies, likes, or motto from a previous user or deleted local cache.
 * Preserves only device-local motion sensor toggles.
 */
export function buildCloudAuthoritativeIdentity(
  cloudUser: Pick<
    UserSettings,
    'persona' | 'careerTitle' | 'bio' | 'avatarUrl' | 'hobbies' | 'likes' | 'motto'
  >,
  devicePrefs?: Pick<
    PersonalIdentityProfile,
    'motionShakeQuickAdd' | 'motionTiltDepth' | 'motionFaceDownZen'
  >
): PersonalIdentityProfile {
  const defaults = createDefaultIdentityProfile(cloudUser.persona);
  const cleanAvatar =
    typeof cloudUser.avatarUrl === 'string' && isValidAvatarDataUrl(cloudUser.avatarUrl)
      ? cloudUser.avatarUrl
      : '';

  return {
    bio: typeof cloudUser.bio === 'string' ? cloudUser.bio.trim().slice(0, 280) : '',
    avatarUrl: cleanAvatar,
    careerRole:
      typeof cloudUser.careerTitle === 'string' && cloudUser.careerTitle.trim()
        ? cloudUser.careerTitle.trim().slice(0, 80)
        : defaults.careerRole,
    hobbies: Array.isArray(cloudUser.hobbies)
      ? cloudUser.hobbies
          .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
          .slice(0, 10)
      : [],
    likes: Array.isArray(cloudUser.likes)
      ? cloudUser.likes
          .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
          .slice(0, 10)
      : [],
    motto: typeof cloudUser.motto === 'string' ? cloudUser.motto.trim().slice(0, 140) : '',
    motionShakeQuickAdd: devicePrefs?.motionShakeQuickAdd ?? defaults.motionShakeQuickAdd,
    motionTiltDepth: devicePrefs?.motionTiltDepth ?? defaults.motionTiltDepth,
    motionFaceDownZen: devicePrefs?.motionFaceDownZen ?? defaults.motionFaceDownZen,
  };
}
