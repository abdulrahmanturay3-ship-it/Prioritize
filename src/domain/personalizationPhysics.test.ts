import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildEmpatheticStarterMessage,
  createDefaultIdentityProfile,
} from './userProfile';
import { evaluatePaywallMoment } from './paywallTrigger';
import {
  clampTiltAngles,
  isDropSpike,
  isFaceDownOrientation,
  isShakeGesture,
} from './devicePhysics';

test('buildEmpatheticStarterMessage personalizes greeting using name, role, peak focus, and hobbies', () => {
  const msg = buildEmpatheticStarterMessage({
    displayName: 'Alex Mercer',
    personaLabel: 'Founder',
    careerRole: 'Indie App Founder',
    peakFocus: 'MORNING',
    hobbies: ['Gym', 'Reading'],
  });
  assert.match(msg, /Got it, Alex\./);
  assert.match(msg, /Indie App Founder/);
  assert.match(msg, /sharpest in the morning/);
  assert.match(msg, /Gym and Reading/);
});

test('createDefaultIdentityProfile sets sensible motion defaults', () => {
  const profile = createDefaultIdentityProfile('FOUNDER');
  assert.equal(profile.motionShakeQuickAdd, true);
  assert.equal(profile.motionTiltDepth, true);
  assert.equal(profile.motionFaceDownZen, true);
  assert.ok(profile.careerRole.length > 0);
});

test('evaluatePaywallMoment respects grace period for new users and triggers on momentum or Pro tool intent', () => {
  const brandNew = evaluatePaywallMoment({
    isPro: false,
    completedTasksTotal: 0,
    totalCheckIns: 0,
    customListCount: 1,
  });
  assert.equal(brandNew.shouldNudge, false);
  assert.equal(brandNew.kind, 'NONE');

  const momentum = evaluatePaywallMoment({
    isPro: false,
    completedTasksTotal: 2,
    totalCheckIns: 1,
    customListCount: 1,
  });
  assert.equal(momentum.shouldNudge, true);
  assert.equal(momentum.kind, 'MOMENTUM_MILESTONE');

  const toolIntent = evaluatePaywallMoment({
    isPro: false,
    completedTasksTotal: 0,
    totalCheckIns: 0,
    customListCount: 0,
    requestedProTool: 'Jarvis Assistant',
  });
  assert.equal(toolIntent.shouldNudge, true);
  assert.equal(toolIntent.kind, 'POWER_TOOL_INTENT');

  const proUser = evaluatePaywallMoment({
    isPro: true,
    completedTasksTotal: 20,
    totalCheckIns: 15,
    customListCount: 10,
    requestedProTool: 'Jarvis Assistant',
  });
  assert.equal(proUser.shouldNudge, false);
});

test('devicePhysics accurately detects shake, face-down zen, drop spike, and clamps tilt', () => {
  assert.equal(
    isShakeGesture({ x: 22, y: 5, z: 9.8 }, { x: 0, y: 0, z: 9.8 }),
    true
  );
  assert.equal(
    isShakeGesture({ x: 1.5, y: -1, z: 9.8 }, { x: 0, y: 0, z: 9.8 }),
    false
  );
  assert.equal(isFaceDownOrientation({ x: 0.4, y: -0.2, z: -9.6 }), true);
  assert.equal(isFaceDownOrientation({ x: 0.4, y: -0.2, z: 9.6 }), false);
  assert.equal(isDropSpike({ x: 0.3, y: 0.4, z: 0.5 }), true);
  assert.equal(isDropSpike({ x: 0, y: 0, z: 9.8 }), false);

  const clamped = clampTiltAngles(25, -40, 6);
  assert.deepEqual(clamped, { rotateX: 6, rotateY: -6 });
});
