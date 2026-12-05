import { dateKeyToDayStartMs, formatLocalDateKey } from './scheduler';
import type { WorkspaceState } from './types';

const MS_PER_MIN = 60_000;

function atLocalMin(dayStartMs: number, minutesFromMidnight: number): string {
  return new Date(dayStartMs + minutesFromMidnight * MS_PER_MIN).toISOString();
}

/**
 * Clean, pure task planner sample workspace for ?autostart=1 preview and tests.
 * Zero habits, zero routines, zero AI rules — strictly tasks, subtasks, and scheduled blocks.
 */
export function createSampleWorkspaceState(
  nowMs: number,
  ianaTimezone = 'UTC',
  userOverrides?: { uid?: string; email?: string; displayName?: string }
): WorkspaceState {
  const todayKey = formatLocalDateKey(nowMs);
  const dayStart = dateKeyToDayStartMs(todayKey);

  const inboxId = 'proj-inbox';
  const workId = 'proj-work';

  const draftId = 'task-draft-proposal';
  const budgetId = 'task-q4-budget';
  const receiptsId = 'task-send-receipts';
  const notesId = 'task-review-notes';
  const groceriesId = 'task-buy-groceries';

  return {
    user: {
      uid: userOverrides?.uid ?? 'preview-user',
      email: userOverrides?.email ?? 'alex@prioritize.day',
      displayName: userOverrides?.displayName ?? 'Alex',
      careerTitle: '',
      ianaTimezone,
      bufferMinutes: 10,
      workStartMinutes: 480, // 8:00 AM
      workEndMinutes: 1260, // 9:00 PM
      workDays: [0, 1, 2, 3, 4, 5, 6],
      persona: 'WORKER',
      wakeMinutes: 450,
      sleepMinutes: 1380,
      peakFocus: 'MORNING',
      morningRituals: [],
      autopilotEnabled: true,
      alarmSound: 'BELL',
      alarmVibrate: true,
      warnBeforeMinutes: 5,
      hasCompletedOnboarding: true,
      scheduleVersion: 1,
    },
    projects: [
      { id: inboxId, name: 'Inbox', colorToken: 'periwinkle', isInbox: true, sortOrder: 0 },
      { id: workId, name: 'Work', colorToken: 'white', isInbox: false, sortOrder: 1 },
    ],
    tasks: [
      {
        id: draftId,
        projectId: workId,
        title: 'Finish client proposal',
        notes: 'Complete final slides and review the timeline.',
        status: 'SCHEDULED',
        priority: 'HIGH',
        estimateMinutes: 60,
        remainingMinutes: 60,
        splittable: false,
        minChunkMinutes: 30,
        deadlineKind: 'LOCAL_DATE_EOD',
        dueAt: atLocalMin(dayStart, 1020),
        dueLocalDate: todayKey,
        version: 1,
        subtasks: [
          {
            id: 'sub-1',
            taskId: draftId,
            title: 'Outline key sections',
            isCompleted: true,
            sortOrder: 0,
          },
          {
            id: 'sub-2',
            taskId: draftId,
            title: 'Double check pricing numbers',
            isCompleted: false,
            sortOrder: 1,
          },
          {
            id: 'sub-3',
            taskId: draftId,
            title: 'Send PDF link',
            isCompleted: false,
            sortOrder: 2,
          },
        ],
      },
      {
        id: budgetId,
        projectId: workId,
        title: 'Review monthly budget',
        notes: 'Check recurring subscriptions and update totals.',
        status: 'SCHEDULED',
        priority: 'MEDIUM',
        estimateMinutes: 45,
        remainingMinutes: 45,
        splittable: false,
        minChunkMinutes: 30,
        deadlineKind: 'NONE',
        dueAt: null,
        dueLocalDate: todayKey,
        version: 1,
        subtasks: [],
      },
      {
        id: receiptsId,
        projectId: inboxId,
        title: 'Email signed receipts before 4 PM',
        notes: 'Attach PDF and reply to finance.',
        status: 'SCHEDULED',
        priority: 'MEDIUM',
        estimateMinutes: 30,
        remainingMinutes: 30,
        splittable: false,
        minChunkMinutes: 15,
        deadlineKind: 'HARD_INSTANT',
        dueAt: atLocalMin(dayStart, 960),
        dueLocalDate: todayKey,
        version: 1,
        subtasks: [],
      },
      {
        id: notesId,
        projectId: inboxId,
        title: 'Reply to team messages',
        notes: '',
        status: 'INBOX',
        priority: 'LOW',
        estimateMinutes: 20,
        remainingMinutes: 20,
        splittable: false,
        minChunkMinutes: 15,
        deadlineKind: 'NONE',
        dueAt: null,
        dueLocalDate: null,
        version: 1,
        subtasks: [],
      },
      {
        id: groceriesId,
        projectId: inboxId,
        title: 'Pick up groceries',
        notes: 'Milk, fruit, coffee beans.',
        status: 'INBOX',
        priority: 'LOW',
        estimateMinutes: 30,
        remainingMinutes: 30,
        splittable: false,
        minChunkMinutes: 15,
        deadlineKind: 'NONE',
        dueAt: null,
        dueLocalDate: null,
        version: 1,
        subtasks: [],
      },
    ],
    events: [],
    blocks: [
      {
        id: 'blk-draft-proposal',
        taskId: draftId,
        startAt: atLocalMin(dayStart, 585), // 9:45 AM
        endAt: atLocalMin(dayStart, 645), // 10:45 AM
        originIanaTz: ianaTimezone,
        localWallStart: '09:45',
        status: 'SCHEDULED',
        isLocked: false,
        scheduleVersion: 1,
      },
      {
        id: 'blk-q4-budget',
        taskId: budgetId,
        startAt: atLocalMin(dayStart, 730), // 12:10 PM
        endAt: atLocalMin(dayStart, 775), // 12:55 PM
        originIanaTz: ianaTimezone,
        localWallStart: '12:10',
        status: 'SCHEDULED',
        isLocked: false,
        scheduleVersion: 1,
      },
      {
        id: 'blk-send-receipts',
        taskId: receiptsId,
        startAt: atLocalMin(dayStart, 880), // 2:40 PM
        endAt: atLocalMin(dayStart, 910), // 3:10 PM
        originIanaTz: ianaTimezone,
        localWallStart: '14:40',
        status: 'SCHEDULED',
        isLocked: false,
        scheduleVersion: 1,
      },
    ],
    routines: [],
    habits: [],
    habitLogs: [],
    focusSessions: [],
    memoryFacts: [],
    decisionRecords: [],
  };
}
