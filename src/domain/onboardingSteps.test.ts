import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialOnboardingDraft } from './blueprint';
import {
  ENERGY_RHYTHM_OPTIONS,
  ONBOARDING_STEPS,
  POPULAR_RECHARGE_PRESETS,
  PSYCHOLOGY_STYLE_OPTIONS,
  addOnboardingAnchor,
  addOnboardingTask,
  applyPsychologyStyleToDraft,
  computeDurationFromTimeRange,
  computeEndHHMMFromStartAndDuration,
  computePresetRechargeStartHHMM,
  detectMatchingEnergyRhythm,
  extractFirstName,
  getAnchorDurationMinutes,
  getOnboardingProgressPercent,
  removeOnboardingAnchor,
  removeOnboardingTask,
  updateOnboardingAnchor,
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

test('custom recharge anchors support popular presets, custom add, duration edits, and delete', () => {
  const start = computePresetRechargeStartHHMM(POPULAR_RECHARGE_PRESETS[0], 450, 1350);
  let anchors = addOnboardingAnchor([], {
    id: 'custom-gym',
    title: 'Gym session',
    startTime: start,
    durationMinutes: 90,
    category: 'BREAK',
  });
  assert.equal(anchors.length, 1);
  assert.equal(getAnchorDurationMinutes(anchors[0]), 90);

  anchors = updateOnboardingAnchor(anchors, 'custom-gym', {
    title: 'Getting ready + Gym',
    startTime: '07:30',
    durationMinutes: 120,
  });
  assert.equal(anchors[0].title, 'Getting ready + Gym');
  assert.equal(anchors[0].startTime, '07:30');
  assert.equal(anchors[0].endTime, '09:30');
  assert.equal(getAnchorDurationMinutes(anchors[0]), 120);

  anchors = removeOnboardingAnchor(anchors, 'custom-gym');
  assert.equal(anchors.length, 0);
});

test('onboarding tasks support up to 4h duration, exact start/end time ranges, and finish-by deadlines', () => {
  assert.equal(computeDurationFromTimeRange('14:00', '16:30'), 150);
  assert.equal(computeEndHHMMFromStartAndDuration('14:00', 180), '17:00');

  let tasks = addOnboardingTask([], 'Deep studio block', 180, 't-exact', {
    preferredStartTime: '14:00',
  });
  assert.equal(tasks[0].estimateMinutes, 180);
  assert.equal(tasks[0].preferredStartTime, '14:00');
  assert.equal(tasks[0].dueByTime, undefined);

  tasks = addOnboardingTask(tasks, 'Submit report', 60, 't-due', {
    dueByTime: '18:00',
  });
  assert.equal(tasks[1].dueByTime, '18:00');
  assert.equal(tasks[1].preferredStartTime, undefined);

  tasks = updateOnboardingTask(tasks, 't-exact', {
    estimateMinutes: 240,
    preferredStartTime: '15:00',
  });
  assert.equal(tasks[0].estimateMinutes, 240);
  assert.equal(tasks[0].preferredStartTime, '15:00');
});
