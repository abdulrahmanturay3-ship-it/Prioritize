import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ACTIVE_ACCOUNT_UID_KEY,
  USER_SCOPED_LOCAL_STORAGE_KEYS,
  buildCloudAuthoritativeIdentity,
  purgeAllUserScopedStorage,
  reconcileAccountStorageOwner,
  type StorageLike,
} from './accountStorage';

function createMemoryStorage(initial: Record<string, string> = {}): StorageLike & {
  dump: () => Record<string, string>;
} {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (k) => (map.has(k) ? map.get(k)! : null),
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
    dump: () => Object.fromEntries(map.entries()),
  };
}

test('switching from Account A to Account B purges Account A avatar, profile, feedback, memory, and offline queue', () => {
  const local = createMemoryStorage({
    [ACTIVE_ACCOUNT_UID_KEY]: 'uid-account-a',
    prioritize_personal_identity_v1: JSON.stringify({
      avatarUrl: 'data:image/jpeg;base64,AAAABBBB',
      bio: 'Account A private bio',
    }),
    prioritize_execution_learning_v1: JSON.stringify([{ id: 'fb-a' }]),
    prioritize_memory_v1: JSON.stringify({ facts: ['Account A secret'] }),
    prioritize_offline_queue_v1: JSON.stringify([{ id: 'op-a' }]),
    prioritize_theme_v1: 'dark', // Device preference should remain untouched
  });
  const session = createMemoryStorage({
    prioritize_onboarding_draft_v2: '{"displayName":"User A"}',
  });

  const result = reconcileAccountStorageOwner('uid-account-b', { local, session });
  assert.equal(result.switchedAccount, true);
  assert.equal(result.previousUid, 'uid-account-a');

  // Every user-scoped key must be wiped
  for (const key of USER_SCOPED_LOCAL_STORAGE_KEYS) {
    assert.equal(local.getItem(key), null, `Expected ${key} to be purged on account switch`);
  }
  assert.equal(session.getItem('prioritize_onboarding_draft_v2'), null);
  // New UID is now bound and theme stays intact
  assert.equal(local.getItem(ACTIVE_ACCOUNT_UID_KEY), 'uid-account-b');
  assert.equal(local.getItem('prioritize_theme_v1'), 'dark');
});

test('signing out purges all user-scoped data and clears active UID', () => {
  const local = createMemoryStorage({
    [ACTIVE_ACCOUNT_UID_KEY]: 'uid-account-a',
    prioritize_personal_identity_v1: JSON.stringify({ avatarUrl: 'data:image/png;base64,XYZ' }),
    prioritize_task_meta_v1: JSON.stringify({ t1: { notes: 'Private' } }),
  });

  const result = reconcileAccountStorageOwner(null, { local, session: createMemoryStorage() });
  assert.equal(result.switchedAccount, true);
  assert.equal(local.getItem('prioritize_personal_identity_v1'), null);
  assert.equal(local.getItem('prioritize_task_meta_v1'), null);
  assert.equal(local.getItem(ACTIVE_ACCOUNT_UID_KEY), null);
});

test('buildCloudAuthoritativeIdentity clears deleted avatarUrl and never inherits previous account photo', () => {
  const identityWithDeletedAvatar = buildCloudAuthoritativeIdentity({
    persona: 'STUDENT',
    careerTitle: 'Computer Science Student',
    bio: '',
    avatarUrl: '', // Explicitly deleted or empty on Account B
    hobbies: [],
    likes: [],
    motto: '',
  });

  assert.equal(identityWithDeletedAvatar.avatarUrl, '');
  assert.equal(identityWithDeletedAvatar.bio, '');
  assert.equal(identityWithDeletedAvatar.careerRole, 'Computer Science Student');
  assert.deepEqual(identityWithDeletedAvatar.hobbies, []);

  // Rejects invalid / unsafe URLs like javascript:
  const unsafe = buildCloudAuthoritativeIdentity({
    persona: 'WORKER',
    avatarUrl: 'javascript:alert(1)',
  });
  assert.equal(unsafe.avatarUrl, '');
});

test('purgeAllUserScopedStorage wipes all keys cleanly when called directly including Charlie tour and guest prompts', () => {
  const local = createMemoryStorage({
    prioritize_personal_identity_v1: 'secret',
    prioritize_local_workspace_v1: 'workspace',
    prioritize_active_focus_session_v1: 'focus',
    prioritize_charlie_tour_done_v1: '1',
    prioritize_charlie_tap_hint_seen_v1: '1',
  });
  const session = createMemoryStorage({
    prioritize_guest_momentum_prompted: '1',
    prioritize_onboarding_draft_v2: '{"displayName":"User A"}',
  });
  purgeAllUserScopedStorage({ local, session });
  assert.equal(local.getItem('prioritize_personal_identity_v1'), null);
  assert.equal(local.getItem('prioritize_local_workspace_v1'), null);
  assert.equal(local.getItem('prioritize_active_focus_session_v1'), null);
  assert.equal(local.getItem('prioritize_charlie_tour_done_v1'), null);
  assert.equal(local.getItem('prioritize_charlie_tap_hint_seen_v1'), null);
  assert.equal(session.getItem('prioritize_guest_momentum_prompted'), null);
  assert.equal(session.getItem('prioritize_onboarding_draft_v2'), null);
});

