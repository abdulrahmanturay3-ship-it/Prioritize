import test from 'node:test';
import assert from 'node:assert/strict';
import { applyEventEditToList, computeQuickRescheduleSlot } from './quickReschedule';
import { dateKeyToDayStartMs } from './scheduler';
import type { FixedEvent, ScheduleBlock } from './types';

const DAY_KEY = '2026-12-08';
const DAY_START = dateKeyToDayStartMs(DAY_KEY);
const atHour = (h: number, m = 0) => new Date(DAY_START + (h * 60 + m) * 60_000).toISOString();

test('computeQuickRescheduleSlot NEXT_OPEN skips over busy blocks and fixed events', () => {
  const nowMs = DAY_START + 11 * 60 * 60_000 + 5 * 60_000; // 11:05 AM -> rounds up to 11:15 AM
  const busyBlock: ScheduleBlock = {
    id: 'b-busy',
    taskId: 't-busy',
    startAt: atHour(11, 15),
    endAt: atHour(12, 0),
    originIanaTz: 'UTC',
    localWallStart: '11:15',
    status: 'SCHEDULED',
    isLocked: false,
    scheduleVersion: 1,
  };
  const fixedEvent: FixedEvent = {
    id: 'e-lunch',
    title: 'Client Lunch',
    category: 'MEETING',
    startAt: atHour(12, 0),
    endAt: atHour(13, 0),
    originIanaTz: 'UTC',
    localWallStart: '12:00',
    isLocked: true,
  };

  const slot = computeQuickRescheduleSlot({
    preset: 'NEXT_OPEN',
    nowMs,
    durationMinutes: 45,
    wakeMinutes: 7 * 60,
    sleepMinutes: 23 * 60,
    blocks: [busyBlock],
    events: [fixedEvent],
  });

  assert.equal(slot.scheduledDateKey, DAY_KEY);
  assert.equal(slot.startHHMM, '13:00');
});

test('computeQuickRescheduleSlot PLUS_60M shifts forward by 1 hour from now when current block is in the past', () => {
  const nowMs = DAY_START + 14 * 60 * 60_000; // 2:00 PM
  const missedMorningBlock = {
    id: 'b-missed',
    startAt: atHour(9, 0),
    endAt: atHour(10, 0),
  };

  const slot = computeQuickRescheduleSlot({
    preset: 'PLUS_60M',
    nowMs,
    durationMinutes: 60,
    wakeMinutes: 7 * 60,
    sleepMinutes: 23 * 60,
    currentBlock: missedMorningBlock,
    blocks: [],
    events: [],
  });

  assert.equal(slot.scheduledDateKey, DAY_KEY);
  assert.equal(slot.startHHMM, '15:00');
});

test('computeQuickRescheduleSlot TOMORROW keeps original clock time within wake/sleep bounds', () => {
  const nowMs = DAY_START + 16 * 60 * 60_000;
  const block = {
    id: 'b-work',
    startAt: atHour(10, 30),
    endAt: atHour(11, 30),
  };

  const slot = computeQuickRescheduleSlot({
    preset: 'TOMORROW',
    nowMs,
    durationMinutes: 60,
    wakeMinutes: 7 * 60,
    sleepMinutes: 23 * 60,
    currentBlock: block,
    blocks: [],
    events: [],
  });

  assert.equal(slot.scheduledDateKey, '2026-12-09');
  assert.equal(slot.startHHMM, '10:30');
});

test('applyEventEditToList updates event and preserves chronological sort', () => {
  const e1: FixedEvent = {
    id: 'e1',
    title: 'Morning Standup',
    category: 'MEETING',
    startAt: atHour(9, 0),
    endAt: atHour(9, 30),
    originIanaTz: 'UTC',
    localWallStart: '09:00',
    isLocked: true,
  };
  const e2: FixedEvent = {
    id: 'e2',
    title: 'Design Review',
    category: 'MEETING',
    startAt: atHour(11, 0),
    endAt: atHour(12, 0),
    originIanaTz: 'UTC',
    localWallStart: '11:00',
    isLocked: true,
  };

  const next = applyEventEditToList([e1, e2], {
    ...e1,
    title: 'Afternoon Standup',
    startAt: atHour(15, 0),
    endAt: atHour(15, 30),
    localWallStart: '15:00',
  });

  assert.equal(next[0].id, 'e2');
  assert.equal(next[1].id, 'e1');
  assert.equal(next[1].title, 'Afternoon Standup');
});
