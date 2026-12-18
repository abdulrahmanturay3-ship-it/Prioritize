import test from 'node:test';
import assert from 'node:assert/strict';
import { getContextualAuthCopy } from './guestAuthPrompt';
import {
  buildImmediateRhythmProposal,
  extractMinutesFromHHMM,
  formatWhileAwayPrompt,
} from './rhythmCheckIn';

test('getContextualAuthCopy tailors psychological messaging per Promise Land trigger', () => {
  const charlie = getContextualAuthCopy('charlie_blue', 'Alex');
  assert.match(charlie.title, /Charlie Blue/i);
  assert.match(charlie.subtitle, /Alex,/);

  const event = getContextualAuthCopy('add_event', 'Friend');
  assert.match(event.title, /Save your new event/i);
  assert.ok(!event.subtitle.includes('Friend,'));

  const exit = getContextualAuthCopy('exit_save', 'Sam');
  assert.match(exit.title, /Save the day you just built/i);
  assert.match(exit.subtitle, /Sam,/);

  const future = getContextualAuthCopy('schedule_future', 'Alex');
  assert.match(future.title, /tomorrow/i);
  assert.match(future.subtitle, /Alex,/);

  const momentum = getContextualAuthCopy('first_momentum', 'Alex');
  assert.match(momentum.title, /Alex/);
  assert.match(momentum.badgeText, /momentum/i);
  assert.match(momentum.dismissLabel, /this device/i);

  const reminders = getContextualAuthCopy('reminders', 'Alex');
  assert.match(reminders.title, /reminders/i);
  assert.match(reminders.subtitle, /Alex,/);
});

test('buildImmediateRhythmProposal proposes shifting daily rhythm when actual time differs by >= 30m', () => {
  const minorShift = buildImmediateRhythmProposal({
    itemTitle: 'Breakfast',
    routineId: 'r-breakfast',
    scheduledMinutes: 510, // 8:30 AM
    actualMinutes: 525, // 8:45 AM (only 15m diff)
  });
  assert.equal(minorShift, null);

  const realShift = buildImmediateRhythmProposal({
    itemTitle: 'Breakfast',
    routineId: 'r-breakfast',
    scheduledMinutes: 510, // 8:30 AM
    actualMinutes: 840, // 2:00 PM
  });
  assert.ok(realShift);
  assert.equal(realShift.suggestedMinutes, 840);
  assert.match(realShift.headline, /2 PM/);
  assert.match(realShift.body, /8:30 AM/);
});

test('formatWhileAwayPrompt adapts honestly for recharge vs focus items and parses HH:MM safely', () => {
  const recharge = formatWhileAwayPrompt({
    title: 'Lunch break',
    startLabel: '12:30 PM',
    isRecharge: true,
    elapsedCount: 2,
  });
  assert.match(recharge.headerBadge, /Check-in · 2 to review/);
  assert.match(recharge.question, /Did you catch Lunch break around 12:30 PM\?/);

  const task = formatWhileAwayPrompt({
    title: 'Draft pitch deck',
    startLabel: '10:00 AM',
    isRecharge: false,
    elapsedCount: 1,
  });
  assert.equal(task.headerBadge, 'Check-in');
  assert.match(task.question, /Did you finish "Draft pitch deck"\?/);

  assert.equal(extractMinutesFromHHMM('14:15'), 855);
  assert.equal(extractMinutesFromHHMM('invalid'), null);
});
