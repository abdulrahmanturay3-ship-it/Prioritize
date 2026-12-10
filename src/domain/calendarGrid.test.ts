import test from 'node:test';
import assert from 'node:assert/strict';
import { getAgendaForDate } from './calendarGrid';
import { canStartTimelineItem } from './timelineExecution';
import { dateKeyToDayStartMs } from './scheduler';
import type { FixedEvent, Project, RoutineSlot, ScheduleBlock, Task } from './types';

const TODAY = '2026-12-08';
const DAY_START = dateKeyToDayStartMs(TODAY);
const atHour = (h: number, m = 0) => new Date(DAY_START + (h * 60 + m) * 60_000).toISOString();

test('Calendar agenda enforces canonical item types, excludes Wake/Sleep anchors, and respects time-gating', () => {
  const projects: Project[] = [
    { id: 'p-inbox', name: 'Inbox', colorToken: 'lavender', isInbox: true, sortOrder: 0 },
  ];
  const tasks: Task[] = [
    {
      id: 't-future',
      projectId: 'p-inbox',
      title: 'Quarterly Roadmap',
      notes: '',
      status: 'SCHEDULED',
      priority: 'HIGH',
      estimateMinutes: 60,
      remainingMinutes: 60,
      splittable: false,
      minChunkMinutes: 30,
      deadlineKind: 'NONE',
      dueAt: null,
      dueLocalDate: TODAY,
      subtasks: [],
      version: 1,
    },
  ];
  const blocks: ScheduleBlock[] = [
    {
      id: 'b-future',
      taskId: 't-future',
      startAt: atHour(18, 0),
      endAt: atHour(19, 0),
      originIanaTz: 'UTC',
      localWallStart: '18:00',
      status: 'SCHEDULED',
      isLocked: false,
      scheduleVersion: 1,
    },
  ];
  const events: FixedEvent[] = [
    {
      id: 'e-board',
      title: 'Board Sync',
      category: 'MEETING',
      startAt: atHour(15, 0),
      endAt: atHour(16, 0),
      originIanaTz: 'UTC',
      localWallStart: '15:00',
      isLocked: true,
    },
  ];
  const routines: RoutineSlot[] = [
    {
      id: 'r-wake',
      title: 'Wake Up',
      kind: 'EVENT',
      category: 'OTHER',
      itemType: 'anchor',
      startMinutes: 420,
      durationMinutes: 15,
      daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
      alarmEnabled: false,
      warnBeforeMinutes: 0,
      isActive: true,
      sortOrder: 0,
    },
    {
      id: 'r-lunch',
      title: 'Lunch',
      kind: 'EVENT',
      category: 'MEAL',
      itemType: 'routine',
      startMinutes: 780,
      durationMinutes: 45,
      daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
      alarmEnabled: false,
      warnBeforeMinutes: 0,
      isActive: true,
      sortOrder: 1,
    },
  ];

  const agenda = getAgendaForDate({
    dateKey: TODAY,
    tasks,
    blocks,
    events,
    routines,
    projects,
  });

  // Wake Up anchor is excluded from Calendar clutter
  assert.equal(agenda.some((item) => item.title === 'Wake Up'), false);

  // Lunch is classified as lifestyle routine
  const lunch = agenda.find((item) => item.title === 'Lunch');
  assert.ok(lunch);
  assert.equal(lunch.itemType, 'routine');

  // Event exposes full eventRef for editing
  const board = agenda.find((item) => item.title === 'Board Sync');
  assert.ok(board);
  assert.equal(board.eventRef?.id, 'e-board');

  // Future focus task at 6:00 PM cannot be started at 2:00 PM
  const roadmap = agenda.find((item) => item.title === 'Quarterly Roadmap');
  assert.ok(roadmap && roadmap.startMs && roadmap.endMs);
  assert.equal(roadmap.itemType, 'task');
  const now2pm = DAY_START + 14 * 60 * 60_000;
  assert.equal(
    canStartTimelineItem(
      {
        startMs: roadmap.startMs,
        endMs: roadmap.endMs,
        isCompleted: roadmap.isCompleted,
        isMissed: roadmap.isMissed,
      },
      now2pm
    ),
    false
  );
});
