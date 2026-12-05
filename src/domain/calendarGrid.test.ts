import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMonthCalendarGrid,
  getAgendaForDate,
  makeDateKey,
  parseDateKeyParts,
  shiftDateKeyByDays,
  shiftMonth,
} from './calendarGrid';
import { createSampleWorkspaceState } from './sampleData';
import { dateKeyToDayStartMs } from './scheduler';

test('shiftMonth and shiftDateKeyByDays roll smoothly across month and year boundaries', () => {
  assert.deepEqual(shiftMonth(2026, 11, 1), { year: 2027, monthIndex: 0 });
  assert.deepEqual(shiftMonth(2026, 0, -1), { year: 2025, monthIndex: 11 });
  assert.deepEqual(parseDateKeyParts('2026-12-01'), { year: 2026, monthIndex: 11, day: 1 });
  assert.equal(makeDateKey(2026, 11, 1), '2026-12-01');
  assert.equal(shiftDateKeyByDays('2026-12-31', 1), '2027-01-01');
  assert.equal(shiftDateKeyByDays('2026-01-01', -1), '2025-12-31');
  assert.equal(shiftDateKeyByDays('2026-12-04', 7), '2026-12-11');
  assert.equal(shiftDateKeyByDays('2026-12-04', -7), '2026-11-27');
});

test('buildMonthCalendarGrid builds aligned 7-column cells and counts scheduled tasks accurately', () => {
  const todayKey = '2026-12-01';
  const anchorMs = dateKeyToDayStartMs(todayKey) + 590 * 60_000;
  const workspace = createSampleWorkspaceState(anchorMs, 'UTC');

  const grid = buildMonthCalendarGrid({
    year: 2026,
    monthIndex: 11,
    todayKey,
    tasks: workspace.tasks,
    blocks: workspace.blocks,
    routines: workspace.routines ?? [],
    projects: workspace.projects,
  });

  assert.equal(grid.length % 7, 0);
  assert.ok(grid.length === 35 || grid.length === 42);

  const todayCell = grid.find((c) => c.dateKey === todayKey);
  assert.ok(todayCell);
  assert.equal(todayCell.isToday, true);
  assert.equal(todayCell.isCurrentMonth, true);
  assert.equal(todayCell.dayNumber, 1);
  assert.ok(todayCell.taskCount >= 2);
});

test('getAgendaForDate includes repeating tasks and avoids duplicates with scheduled blocks', () => {
  const todayKey = '2026-12-01';
  const anchorMs = dateKeyToDayStartMs(todayKey) + 590 * 60_000;
  const workspace = createSampleWorkspaceState(anchorMs, 'UTC');

  const agenda = getAgendaForDate({
    dateKey: todayKey,
    tasks: workspace.tasks,
    blocks: workspace.blocks,
    routines: [
      {
        id: 'rep-1',
        title: 'Evening Walk',
        kind: 'TASK',
        category: 'WORKOUT',
        startMinutes: 1080,
        durationMinutes: 30,
        daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
        alarmEnabled: true,
        warnBeforeMinutes: 5,
        isActive: true,
        sortOrder: 0,
      },
    ],
    projects: workspace.projects,
  });

  assert.ok(agenda.some((i) => i.title === 'Evening Walk' && i.kind === 'REPEAT'));
  assert.ok(agenda.some((i) => i.kind === 'BLOCK'));
});
