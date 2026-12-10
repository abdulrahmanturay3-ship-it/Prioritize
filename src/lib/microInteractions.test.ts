import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ONBOARDING_PAIN_POINTS,
  buildOnboardingAssemblySteps,
  evaluateSwipeIntent,
  getPainPointById,
  triggerHaptic,
} from './microInteractions';

test('evaluateSwipeIntent classifies deliberate right-swipe as COMPLETE', () => {
  assert.equal(evaluateSwipeIntent(75, 10), 'COMPLETE');
  assert.equal(evaluateSwipeIntent(46, 380), 'COMPLETE');
  assert.equal(evaluateSwipeIntent(75, 10, { canComplete: false }), 'CANCEL');
});

test('evaluateSwipeIntent classifies deliberate left-swipe as FOCUS', () => {
  assert.equal(evaluateSwipeIntent(-74, -15), 'FOCUS');
  assert.equal(evaluateSwipeIntent(-44, -400), 'FOCUS');
  assert.equal(evaluateSwipeIntent(-74, -15, { canFocus: false }), 'CANCEL');
});

test('evaluateSwipeIntent safely snaps back on small or slow drags', () => {
  assert.equal(evaluateSwipeIntent(24, 90), 'CANCEL');
  assert.equal(evaluateSwipeIntent(-30, -120), 'CANCEL');
  assert.equal(evaluateSwipeIntent(0, 0), 'CANCEL');
});

test('ONBOARDING_PAIN_POINTS covers all four goals and returns empathetic mirrors', () => {
  assert.equal(ONBOARDING_PAIN_POINTS.length, 4);
  const derail = getPainPointById('derail');
  assert.equal(derail.primaryGoal, 'WORK_LIFE');
  assert.equal(derail.stressLevel, 'OVERWHELMED');
  assert.match(derail.mirrorBody, /red-X|shifts/i);
});

test('buildOnboardingAssemblySteps personalizes checklist for user name, rhythm, and tasks', () => {
  const steps = buildOnboardingAssemblySteps({
    displayName: 'Alex Rivera',
    wakeLabel: '7:00 AM',
    sleepLabel: '11:00 PM',
    enabledAnchorCount: 4,
    peakFocus: 'MORNING',
    taskCount: 2,
  });
  assert.equal(steps.length, 3);
  assert.match(steps[0], /7:00 AM – 11:00 PM/);
  assert.match(steps[0], /4 daily moments/);
  assert.match(steps[1], /morning energy/);
  assert.match(steps[2], /2 tasks/);
  assert.match(steps[2], /Alex/);
});

test('triggerHaptic returns false cleanly in non-browser Node runtime', () => {
  assert.equal(triggerHaptic('tap'), false);
  assert.equal(triggerHaptic('success'), false);
});
