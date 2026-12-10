import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCharlieSmartStarters,
  computeCharlieGazeVector,
  computeCharlieSparkLag,
  deriveCharlieProactiveThought,
  detectShakeImpulse,
  parseChecklistSteps,
  resolveCharlieBehavior,
  sanitizeCharlieHistory,
  shouldTriggerDizzyFromShakes,
  shouldTriggerDizzyFromTaps,
} from './charlieBehavior';

describe('Charlie Blue behavior state machine', () => {
  it('prioritizes ringing the bell when an alarm fires above all other states', () => {
    const state = resolveCharlieBehavior({
      hasActiveAlarm: true,
      isDizzy: true,
      isPetting: true,
      isTapReacting: true,
      isUserTyping: true,
      isCaptureOpen: true,
      isCharlieSheetOpen: false,
      isFocusActive: true,
      recentlyCompleted: true,
      nowHour: 10,
      roamPhase: 'walk_left',
    });
    assert.equal(state.action, 'ringing');
    assert.equal(state.bubbleText, 'Time to go!');
    assert.equal(state.bubbleInteractive, false);
  });

  it('activates dizzy state above petting, celebrating, typing, and idle roaming', () => {
    const state = resolveCharlieBehavior({
      hasActiveAlarm: false,
      isDizzy: true,
      isPetting: true,
      isUserTyping: true,
      isCaptureOpen: false,
      isCharlieSheetOpen: false,
      isFocusActive: false,
      recentlyCompleted: true,
      nowHour: 14,
      roamPhase: 'walk_left',
    });
    assert.equal(state.action, 'dizzy');
    assert.equal(state.bubbleText, 'Whoa—spinning!');
  });

  it('activates warm affectionate state on long-press head-pat', () => {
    const state = resolveCharlieBehavior({
      hasActiveAlarm: false,
      isPetting: true,
      isCaptureOpen: false,
      isCharlieSheetOpen: false,
      isFocusActive: false,
      recentlyCompleted: false,
      nowHour: 14,
      roamPhase: 'sit',
    });
    assert.equal(state.action, 'affectionate');
    assert.equal(state.bubbleText, 'Hehe, ready when you are!');
    assert.equal(state.bubbleInteractive, false);
  });

  it('activates interactive excited tap reaction with clickable Ask Charlie bubble', () => {
    const state = resolveCharlieBehavior({
      hasActiveAlarm: false,
      isTapReacting: true,
      isCaptureOpen: false,
      isCharlieSheetOpen: false,
      isFocusActive: false,
      recentlyCompleted: false,
      nowHour: 11,
      roamPhase: 'sit',
    });
    assert.equal(state.action, 'excited');
    assert.equal(state.bubbleText, 'Ask Charlie →');
    assert.equal(state.bubbleInteractive, true);
  });

  it('activates curious inspecting state when user is typing or tapping a screen target', () => {
    const typingState = resolveCharlieBehavior({
      hasActiveAlarm: false,
      isUserTyping: true,
      isCaptureOpen: true,
      isCharlieSheetOpen: false,
      isFocusActive: false,
      recentlyCompleted: false,
      nowHour: 15,
      roamPhase: 'sit',
    });
    assert.equal(typingState.action, 'inspecting');

    const pointState = resolveCharlieBehavior({
      hasActiveAlarm: false,
      isInspectingPoint: true,
      isCaptureOpen: false,
      isCharlieSheetOpen: false,
      isFocusActive: false,
      recentlyCompleted: false,
      nowHour: 15,
      roamPhase: 'sit',
    });
    assert.equal(pointState.action, 'inspecting');
  });

  it('enters calm focused mode without bubbles during active focus sessions', () => {
    const state = resolveCharlieBehavior({
      hasActiveAlarm: false,
      isCaptureOpen: false,
      isCharlieSheetOpen: false,
      isFocusActive: true,
      recentlyCompleted: false,
      nowHour: 14,
      roamPhase: 'walk_left',
      proactiveThought: {
        id: 'overdue:1',
        mood: 'pondering',
        shortBubble: 'Running behind? Let’s reshuffle →',
        suggestedPrompt: 'Reshuffle my day',
        priority: 85,
      },
    });
    assert.equal(state.action, 'focused');
    assert.equal(state.bubbleText, null);
  });

  it('surfaces interactive proactive between-chats thought when calm and idle', () => {
    const thought = deriveCharlieProactiveThought({
      nowHour: 15,
      totalTodayCount: 4,
      completedTodayCount: 1,
      overdueCount: 2,
      inboxCount: 1,
      remainingFreeMinutes: 120,
    });
    assert.ok(thought);
    const state = resolveCharlieBehavior({
      hasActiveAlarm: false,
      isCaptureOpen: false,
      isCharlieSheetOpen: false,
      isFocusActive: false,
      recentlyCompleted: false,
      nowHour: 15,
      roamPhase: 'sit',
      proactiveThought: thought,
    });
    assert.equal(state.action, 'pondering');
    assert.equal(state.bubbleInteractive, true);
    assert.equal(state.bubbleText, thought.shortBubble);
    assert.equal(state.suggestedPrompt, thought.suggestedPrompt);
  });

  it('falls back cleanly to walking, proud, and sitting during calm idle hours', () => {
    const walking = resolveCharlieBehavior({
      hasActiveAlarm: false,
      isCaptureOpen: false,
      isCharlieSheetOpen: false,
      isFocusActive: false,
      recentlyCompleted: false,
      nowHour: 13,
      roamPhase: 'walk_left',
    });
    assert.equal(walking.action, 'walking');
    assert.equal(walking.gaze, 'left');
    assert.ok(walking.offsetX < 0);

    const proud = resolveCharlieBehavior({
      hasActiveAlarm: false,
      isCaptureOpen: false,
      isCharlieSheetOpen: false,
      isFocusActive: false,
      recentlyCompleted: false,
      allDoneToday: true,
      nowHour: 17,
      roamPhase: 'sit',
    });
    assert.equal(proud.action, 'proud');

    const sitting = resolveCharlieBehavior({
      hasActiveAlarm: false,
      isCaptureOpen: false,
      isCharlieSheetOpen: false,
      isFocusActive: false,
      recentlyCompleted: false,
      nowHour: 13,
      roamPhase: 'sit',
    });
    assert.equal(sitting.action, 'sitting');
    assert.equal(sitting.offsetX, 0);
  });
});

describe('Charlie Blue smart between-chats intelligence & follow-through physics', () => {
  it('suppresses proactive nudges during focus sessions and late night sleep hours', () => {
    assert.equal(
      deriveCharlieProactiveThought({
        nowHour: 14,
        totalTodayCount: 3,
        completedTodayCount: 0,
        overdueCount: 2,
        inboxCount: 3,
        remainingFreeMinutes: 90,
        isFocusActive: true,
      }),
      null
    );

    assert.equal(
      deriveCharlieProactiveThought({
        nowHour: 23,
        totalTodayCount: 3,
        completedTodayCount: 0,
        overdueCount: 2,
        inboxCount: 3,
        remainingFreeMinutes: 90,
      }),
      null
    );
  });

  it('prioritizes imminent upcoming blocks over overdue and inbox items', () => {
    const thought = deriveCharlieProactiveThought({
      nowHour: 10,
      totalTodayCount: 4,
      completedTodayCount: 1,
      overdueCount: 1,
      inboxCount: 2,
      remainingFreeMinutes: 180,
      nextBlockTitle: 'Publish Prioritize app',
      nextBlockStartsInMinutes: 8,
    });
    assert.ok(thought);
    assert.equal(thought.mood, 'excited');
    assert.match(thought.shortBubble, /In 8m:/);
  });

  it('celebrates all-done days and generates smart context-aware starters', () => {
    const allDone = deriveCharlieProactiveThought({
      nowHour: 19,
      totalTodayCount: 4,
      completedTodayCount: 4,
      overdueCount: 0,
      inboxCount: 0,
      remainingFreeMinutes: 120,
    });
    assert.ok(allDone);
    assert.equal(allDone.mood, 'proud');
    assert.match(allDone.shortBubble, /All 4 done/);

    const starters = buildCharlieSmartStarters({
      nowHour: 20,
      totalTodayCount: 3,
      completedTodayCount: 1,
      overdueCount: 1,
      inboxCount: 2,
      remainingFreeMinutes: 90,
    });
    assert.equal(starters.length, 3);
    assert.match(starters[0].label, /Rebalance 1 block/);
    assert.match(starters[1].label, /Fit 2 inbox tasks/);
  });

  it('computes counter-leaning North-Star spark follow-through lag bounded cleanly', () => {
    const rightLook = computeCharlieSparkLag({ x: 5, y: -2 }, 'inspecting');
    assert.ok(rightLook.x < 0 && rightLook.x >= -2.6);
    assert.ok(rightLook.rotate < 0);

    const happySpark = computeCharlieSparkLag({ x: 0, y: 0 }, 'affectionate');
    assert.ok(happySpark.scale > 1.1);

    const sleepySpark = computeCharlieSparkLag({ x: 0, y: 0 }, 'sleepy');
    assert.ok(sleepySpark.scale < 0.9);
  });
});

describe('Charlie Blue gaze vector & dizzy sensor physics', () => {
  it('computes bounded normalized gaze vectors toward cursor or tap targets', () => {
    const leftTarget = computeCharlieGazeVector({
      anchorX: 350,
      anchorY: 750,
      targetX: 80,
      targetY: 740,
    });
    assert.equal(leftTarget.direction, 'left');
    assert.ok(leftTarget.x <= -0.9 && leftTarget.x >= -1);

    const upTarget = computeCharlieGazeVector({
      anchorX: 350,
      anchorY: 750,
      targetX: 355,
      targetY: 200,
    });
    assert.equal(upTarget.direction, 'up');
    assert.ok(upTarget.y <= -0.9 && upTarget.y >= -1);

    const centerTarget = computeCharlieGazeVector({
      anchorX: 350,
      anchorY: 750,
      targetX: 351,
      targetY: 751,
    });
    assert.equal(centerTarget.direction, 'center');
    assert.equal(centerTarget.x, 0);
    assert.equal(centerTarget.y, 0);
  });

  it('detects rapid phone shake impulses while ignoring normal resting gravity', () => {
    assert.equal(
      detectShakeImpulse({ ax: 0.2, ay: 9.8, az: 0.1, includesGravity: true }),
      false
    );
    assert.equal(
      detectShakeImpulse({ ax: 22, ay: 18, az: 6, includesGravity: true }),
      true
    );
    assert.equal(
      detectShakeImpulse({ ax: 16, ay: 3, az: 1, includesGravity: false }),
      true
    );
  });

  it('triggers dizzy only after rapid clustered shakes or rapid taps', () => {
    const slowShakes = shouldTriggerDizzyFromShakes([1000, 2200, 3500], 3500);
    assert.equal(slowShakes.triggered, false);

    const rapidShakes = shouldTriggerDizzyFromShakes([3000, 3250, 3500], 3500);
    assert.equal(rapidShakes.triggered, true);

    const slowTaps = shouldTriggerDizzyFromTaps([1000, 2000, 4000], 4000);
    assert.equal(slowTaps.triggered, false);

    const rapidTaps = shouldTriggerDizzyFromTaps([3000, 3250, 3500, 3750], 3800);
    assert.equal(rapidTaps.triggered, true);
  });
});

describe('Charlie Blue history sanitization and checklist parser', () => {
  it('strips welcome messages, undefined text, and blank strings', () => {
    const out = sanitizeCharlieHistory([
      { id: 'welcome', role: 'jarvis', text: 'Welcome!' },
      { role: 'user', text: 'Plan my day' },
      { role: 'jarvis', text: undefined },
      { role: 'jarvis', text: '   ' },
      { role: 'jarvis', text: 'Here is your calm plan.' },
    ]);
    assert.deepEqual(out, [
      { role: 'user', text: 'Plan my day' },
      { role: 'assistant', text: 'Here is your calm plan.' },
    ]);
  });

  it('cleans prefixes and deduplicates checklist steps', () => {
    const out = parseChecklistSteps([
      '1. Pack water bottle',
      '- Pack water bottle',
      '• Running shoes',
      '   ',
    ]);
    assert.deepEqual(out, ['Pack water bottle', 'Running shoes']);
  });
});
