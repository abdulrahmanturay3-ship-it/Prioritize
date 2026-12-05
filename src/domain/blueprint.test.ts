import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyPersonaDefaultsToDraft,
  applyStressLevelToDraft,
  buildDayBlueprintFromOnboarding,
  computeSleepAndWakeMetrics,
  createInitialOnboardingDraft,
} from './blueprint';
import { dateKeyToDayStartMs, hasTimeOverlap } from './scheduler';

const DAY_KEY = '2026-11-28';
const DAY_START = dateKeyToDayStartMs(DAY_KEY);
const NOW_MS = DAY_START + 9 * 60 * 60_000;

test('computeSleepAndWakeMetrics calculates standard and past-midnight schedules accurately', () => {
  // 07:30 wake (450) -> 22:30 sleep (1350) = 15h awake, 9h sleep
  const standard = computeSleepAndWakeMetrics(450, 1350);
  assert.equal(standard.awakeDurationMinutes, 900);
  assert.equal(standard.sleepDurationMinutes, 540);
  assert.equal(standard.sleepHoursLabel, '9h');
  assert.equal(standard.awakeHoursLabel, '15h');

  // Night owl: 08:30 wake (510) -> 00:30 sleep (30) = 16h awake, 8h sleep
  const nightOwl = computeSleepAndWakeMetrics(510, 30);
  assert.equal(nightOwl.awakeDurationMinutes, 960);
  assert.equal(nightOwl.sleepDurationMinutes, 480);
  assert.equal(nightOwl.sleepHoursLabel, '8h');
});

test('applyStressLevelToDraft tunes breathing room buffers automatically', () => {
  let draft = createInitialOnboardingDraft('Europe/London');
  draft = applyStressLevelToDraft(draft, 'CALM');
  assert.equal(draft.stressLevel, 'CALM');
  assert.equal(draft.bufferMinutes, 5);

  draft = applyStressLevelToDraft(draft, 'OVERWHELMED');
  assert.equal(draft.stressLevel, 'OVERWHELMED');
  assert.equal(draft.bufferMinutes, 15);

  draft.primaryGoal = 'DEEP_FOCUS';
  const result = buildDayBlueprintFromOnboarding(draft, NOW_MS);
  assert.equal(result.workspace.user.stressLevel, 'OVERWHELMED');
  assert.equal(result.workspace.user.primaryGoal, 'DEEP_FOCUS');
  assert.equal(result.workspace.user.bufferMinutes, 15);
});

test('buildDayBlueprintFromOnboarding produces conflict-free blocks protecting fixed anchors', () => {
  let draft = createInitialOnboardingDraft('Europe/London');
  draft = applyPersonaDefaultsToDraft(draft, 'ARTIST');
  draft.displayName = 'Maya';
  draft.bufferMinutes = 15;

  const result = buildDayBlueprintFromOnboarding(draft, NOW_MS);
  assert.equal(result.workspace.user.displayName, 'Maya');
  assert.equal(result.workspace.user.persona, 'ARTIST');
  assert.equal(result.workspace.user.bufferMinutes, 15);
  assert.ok(result.workspace.events.length >= 1, 'Expected starter fixed anchors');
  assert.ok(result.workspace.blocks.length >= 2, 'Expected starter tasks scheduled');

  // Verify zero overlap between scheduled task blocks and protected fixed events
  for (const block of result.workspace.blocks) {
    const bStart = new Date(block.startAt).getTime();
    const bEnd = new Date(block.endAt).getTime();
    for (const ev of result.workspace.events) {
      const eStart = new Date(ev.startAt).getTime();
      const eEnd = new Date(ev.endAt).getTime();
      assert.equal(
        hasTimeOverlap(bStart, bEnd, eStart, eEnd),
        false,
        `Block overlapped protected anchor ${ev.title}`
      );
    }
  }
});

test('buildDayBlueprintFromOnboarding detects overload honestly when priorities exceed capacity', () => {
  const draft = createInitialOnboardingDraft('UTC');
  draft.workStartMinutes = 540; // 09:00
  draft.workEndMinutes = 720; // 12:00 (3h window)
  draft.anchors = [
    {
      id: 'a1',
      title: 'Long Workshop',
      category: 'MEETING',
      startTime: '09:30',
      endTime: '11:30',
      enabled: true,
    },
  ];
  draft.tasks = [
    { id: 't1', title: 'Heavy Deck', estimateMinutes: 120, priority: 'HIGH' },
    { id: 't2', title: 'Budget Audit', estimateMinutes: 90, priority: 'MEDIUM' },
  ];

  const result = buildDayBlueprintFromOnboarding(draft, NOW_MS);
  assert.ok(result.unplacedTaskIds.length >= 1, 'Expected unplaced tasks when capacity is exceeded');
  assert.equal(result.workspace.blocks.length, 0);
});

test('buildDayBlueprintFromOnboarding respects empty tasks and skipped anchors for a clean empty day', () => {
  const draft = createInitialOnboardingDraft('UTC');
  draft.anchors = draft.anchors.map((a) => ({ ...a, enabled: false }));
  draft.tasks = [];

  const result = buildDayBlueprintFromOnboarding(draft, NOW_MS);
  assert.equal(result.workspace.tasks.length, 0);
  assert.equal(result.workspace.blocks.length, 0);
  assert.equal(result.workspace.events.length, 0);
});
