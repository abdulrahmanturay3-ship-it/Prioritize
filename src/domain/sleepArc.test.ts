import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clockMinutesToDialAngleDeg,
  clockMinutesToDialPoint,
  describeClockwiseDialArc,
  dialAngleDegToClockMinutes,
  findNextScheduledBlockForAutoAdvance,
  getRecommendedHoursForPeak,
  pointToClockMinutes,
} from './sleepArc.ts';
import type { ScheduleBlock } from './types.ts';

test('24-hour dial maps noon to top, midnight to bottom, and supports 3 AM / 4 AM bedtimes', () => {
  assert.equal(clockMinutesToDialAngleDeg(720), 0); // 12:00 PM top
  assert.equal(clockMinutesToDialAngleDeg(1080), 90); // 6:00 PM right
  assert.equal(clockMinutesToDialAngleDeg(0), 180); // 12:00 AM bottom
  assert.equal(clockMinutesToDialAngleDeg(180), 225); // 3:00 AM lower-left
  assert.equal(clockMinutesToDialAngleDeg(240), 240); // 4:00 AM
  assert.equal(clockMinutesToDialAngleDeg(360), 270); // 6:00 AM left

  assert.equal(dialAngleDegToClockMinutes(225, 15), 180); // 3:00 AM
  assert.equal(dialAngleDegToClockMinutes(240, 15), 240); // 4:00 AM
});

test('pointToClockMinutes round-trips pointer drag coordinates cleanly around full 24h ring', () => {
  const cx = 120;
  const cy = 120;
  const r = 84;
  for (const mins of [0, 180, 240, 420, 720, 1080, 1380]) {
    const pt = clockMinutesToDialPoint(cx, cy, r, mins);
    const decoded = pointToClockMinutes(cx, cy, pt.x, pt.y, 15);
    assert.equal(decoded, mins);
  }
});

test('describeClockwiseDialArc renders valid SVG arc crossing midnight (7 AM to 3 AM)', () => {
  const path = describeClockwiseDialArc(120, 120, 84, 420, 180);
  assert.ok(path.startsWith('M '));
  assert.ok(path.includes(' A 84 84 0 1 1 ')); // 20h awake -> largeArcFlag = 1
});

test('getRecommendedHoursForPeak shifts Evening peak cleanly into evening hours', () => {
  const morning = getRecommendedHoursForPeak('MORNING');
  const evening = getRecommendedHoursForPeak('EVENING');
  assert.ok(morning.workStartMinutes < 600);
  assert.ok(evening.workStartMinutes >= 720);
  assert.ok(evening.workEndMinutes >= 1260);
});

test('findNextScheduledBlockForAutoAdvance selects next chronological uncompleted task today', () => {
  const blocks: ScheduleBlock[] = [
    {
      id: 'b1',
      taskId: 't1',
      startAt: '2026-11-28T09:00:00',
      endAt: '2026-11-28T10:00:00',
      originIanaTz: 'UTC',
      localWallStart: '09:00',
      status: 'SCHEDULED',
      isLocked: false,
      scheduleVersion: 1,
    },
    {
      id: 'b2',
      taskId: 't2',
      startAt: '2026-11-28T10:30:00',
      endAt: '2026-11-28T11:15:00',
      originIanaTz: 'UTC',
      localWallStart: '10:30',
      status: 'SCHEDULED',
      isLocked: false,
      scheduleVersion: 1,
    },
    {
      id: 'b3',
      taskId: 't3',
      startAt: '2026-11-28T14:00:00',
      endAt: '2026-11-28T15:00:00',
      originIanaTz: 'UTC',
      localWallStart: '14:00',
      status: 'COMPLETED',
      isLocked: false,
      scheduleVersion: 1,
    },
  ];

  const next = findNextScheduledBlockForAutoAdvance(blocks, 'b1', '2026-11-28');
  assert.equal(next?.id, 'b2');

  const noneLeft = findNextScheduledBlockForAutoAdvance(
    blocks.map((b) => (b.id === 'b1' ? { ...b, status: 'COMPLETED' } : b)),
    'b2',
    '2026-11-28'
  );
  assert.equal(noneLeft, null);
});
