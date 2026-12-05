import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FREE_LIMITS,
  canAddHabit,
  canAddMemoryRule,
  canAddRoutine,
  getPlanEntitlements,
  mapStripeStatusToPlan,
} from './subscription';

test('free tier applies clean starter limits', () => {
  const ent = getPlanEntitlements({ planTier: 'FREE', subscriptionStatus: 'inactive' });
  assert.equal(ent.isPro, false);
  assert.equal(ent.maxHabits, FREE_LIMITS.maxHabits);
  assert.equal(canAddHabit(2, ent), true);
  assert.equal(canAddHabit(3, ent), false);
  assert.equal(canAddRoutine(4, ent), true);
  assert.equal(canAddRoutine(5, ent), false);
  assert.equal(canAddMemoryRule(2, ent), true);
  assert.equal(canAddMemoryRule(3, ent), false);
});

test('pro tier unlocks full limits when active or trialing', () => {
  const active = getPlanEntitlements({ planTier: 'PRO', subscriptionStatus: 'active' });
  const trialing = getPlanEntitlements({ planTier: 'PRO', subscriptionStatus: 'trialing' });
  assert.equal(active.isPro, true);
  assert.equal(trialing.isPro, true);
  assert.equal(canAddHabit(12, active), true);
  assert.equal(canAddRoutine(15, trialing), true);
  assert.equal(active.analyticsDays, 30);
});

test('canceled or past_due stripe statuses downgrade safely to FREE', () => {
  assert.deepEqual(mapStripeStatusToPlan('active'), {
    planTier: 'PRO',
    subscriptionStatus: 'active',
  });
  assert.deepEqual(mapStripeStatusToPlan('trialing'), {
    planTier: 'PRO',
    subscriptionStatus: 'trialing',
  });
  assert.deepEqual(mapStripeStatusToPlan('past_due'), {
    planTier: 'FREE',
    subscriptionStatus: 'past_due',
  });
  assert.deepEqual(mapStripeStatusToPlan('canceled'), {
    planTier: 'FREE',
    subscriptionStatus: 'canceled',
  });
});
