import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialOnboardingDraft } from './blueprint';
import {
  ENERGY_RHYTHM_OPTIONS,
  ONBOARDING_STEPS,
  PSYCHOLOGY_STYLE_OPTIONS,
  addOnboardingTask,
  applyPsychologyStyleToDraft,
  detectMatchingEnergyRhythm,
  extractFirstName,
  getOnboardingProgressPercent,
  removeOnboardingTask,
  updateOnboardingTask,
} from './onboardingSteps';

test('onboarding exposes 7 progressive steps starting with welcome home and identity with monotonic progress', () => {
  assert.equal(ONBOARDING_STEPS.length, 7);
  assert.equal(ONBOARDING_STEPS[0], 'welcome');
  assert.equal(ONBOARDING_STEPS[1], 'identity');
  const percentages = ONBOARDING_STEPS.map((s) => getOnboardingProgressPercent(s));
  for (let i = 1; i < percentages.length; i += 1) {
    assert.ok(percentages[i] > percentages[i - 1], 'progress should strictly increase');
  }
  assert.equal(percentages[percentages.length - 1], 100);
});

test('extractFirstName cleans user names and ignores generic Friend placeholder', () => {
  assert.equal(extractFirstName('  Abdulrahman Turay  '), 'Abdulrahman');
  assert.equal(extractFirstName('Friend'), '');
  assert.equal(extractFirstName('   '), '');
});

test('psychology work styles personalize draft goal and motto cleanly', () => {
  assert.equal(PSYCHOLOGY_STYLE_OPTIONS.length, 3);
  const base = createInitialOnboardingDraft('UTC');
  const deep = applyPsychologyStyleToDraft(base, 'deep_first');
  assert.equal(deep.primaryGoal, 'DEEP_FOCUS');
  assert.ok((deep.motto ?? '').length > 0);

  const gentle = applyPsychologyStyleToDraft(base, 'gentle_pace');
  assert.equal(gentle.primaryGoal, 'CALM_CONTROL');
});

test('energy rhythm options provide exactly 3 clear presets and detect active selection', () => {
  assert.equal(ENERGY_RHYTHM_OPTIONS.length, 3);
  assert.equal(detectMatchingEnergyRhythm(390, 1320), 'morning');
  assert.equal(detectMatchingEnergyRhythm(450, 1350), 'daytime');
  assert.equal(detectMatchingEnergyRhythm(540, 30), 'night');
  assert.equal(detectMatchingEnergyRhythm(480, 1380), null);
});

test('user-owned onboarding tasks support add, edit, and true delete without ghost resurrection', () => {
  let tasks = addOnboardingTask([], 'Finish landing page copy', 45, 't-1');
  assert.equal(tasks.length, 1);
  assert.equal(tasks[0].priority, 'HIGH');

  tasks = addOnboardingTask(tasks, 'Review client notes', 30, 't-2');
  assert.equal(tasks.length, 2);
  assert.equal(tasks[1].priority, 'MEDIUM');

  tasks = updateOnboardingTask(tasks, 't-1', {
    title: 'Ship landing page copy',
    estimateMinutes: 60,
  });
  assert.equal(tasks[0].title, 'Ship landing page copy');
  assert.equal(tasks[0].estimateMinutes, 60);

  tasks = removeOnboardingTask(tasks, 't-1');
  assert.equal(tasks.length, 1);
  assert.equal(tasks[0].id, 't-2');
  assert.equal(tasks[0].priority, 'HIGH');

  tasks = removeOnboardingTask(tasks, 't-2');
  assert.deepEqual(tasks, [], 'Deleting the final task must leave the list truly empty');
});
