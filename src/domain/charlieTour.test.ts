import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCharlieTourSteps,
  shouldShowFirstRunTour,
  shouldShowTapMeHint,
} from './charlieTour';

test('buildCharlieTourSteps produces 3 personalized steps covering timeline, quick add, and Charlie Blue', () => {
  const steps = buildCharlieTourSteps('Abdulrahman');
  assert.equal(steps.length, 3);
  assert.equal(steps[0].id, 'timeline');
  assert.match(steps[0].body, /Abdulrahman/);
  assert.equal(steps[1].id, 'capture');
  assert.match(steps[1].body, /coffee break|gold \+/i);
  assert.equal(steps[2].id, 'charlie');
  assert.match(steps[2].title, /Charlie Blue/i);

  const genericSteps = buildCharlieTourSteps('Friend');
  assert.ok(!genericSteps[0].body.includes('Friend'));
});

test('shouldShowFirstRunTour and shouldShowTapMeHint gate cleanly by completion and autostart state', () => {
  assert.equal(
    shouldShowFirstRunTour({
      tourCompleted: false,
      isDemoAutostart: false,
      hasCompletedOnboarding: true,
    }),
    true
  );
  assert.equal(
    shouldShowFirstRunTour({
      tourCompleted: true,
      isDemoAutostart: false,
      hasCompletedOnboarding: true,
    }),
    false
  );
  assert.equal(
    shouldShowFirstRunTour({
      tourCompleted: false,
      isDemoAutostart: true,
      hasCompletedOnboarding: true,
    }),
    false
  );

  // Tap me hint stays hidden while tour is active, appears right after tour until tapped once
  assert.equal(
    shouldShowTapMeHint({ hintSeen: false, tourVisible: true, isDemoAutostart: false }),
    false
  );
  assert.equal(
    shouldShowTapMeHint({ hintSeen: false, tourVisible: false, isDemoAutostart: false }),
    true
  );
  assert.equal(
    shouldShowTapMeHint({ hintSeen: true, tourVisible: false, isDemoAutostart: false }),
    false
  );
});
