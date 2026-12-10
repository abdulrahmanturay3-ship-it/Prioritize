import type { FixedEvent, Project, RoutineSlot, ScheduleBlock, Task, TimelineItemType } from './types';
import { getActiveRoutinesForDate } from './routineEngine';
import { classifyTimelineItemType } from './timelineCategories';
import {
  dateKeyToDayStartMs,
  formatLocalDateKey,
  formatTimeShort,
} from './scheduler';

export interface CalendarDayCell {
  dateKey: string;
  dayNumber: number;
  isCurrentMonth: boolean;
  isToday: boolean;
  taskCount: number;
  completedCount: number;
  hasHighPriority: boolean;
}

export interface CalendarAgendaItem {
  id: string;
  kind: 'BLOCK' | 'DUE_TASK' | 'REPEAT' | 'EVENT';
  itemType: TimelineItemType;
  title: string;
  timeLabel: string;
  startMs: number | null;
  endMs: number | null;
  durationMinutes: number;
  listName: string;
  priority: Task['priority'];
  isCompleted: boolean;
  isMissed?: boolean;
  sortMinutes: number;
  taskId?: string;
  blockId?: string;
  eventId?: string;
  eventRef?: FixedEvent;
  eventCategory?: FixedEvent['category'];
  routineSlot?: RoutineSlot;
  routineKey?: string;
}

export function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

export function parseDateKeyParts(dateKey: string): {
  year: number;
  monthIndex: number;
  day: number;
} {
  const [y, m, d] = dateKey.split('-').map(Number);
  return {
    year: Number.isFinite(y) ? y : new Date().getFullYear(),
    monthIndex: Number.isFinite(m) ? m - 1 : new Date().getMonth(),
    day: Number.isFinite(d) ? d : 1,
  };
}

export function makeDateKey(year: number, monthIndex: number, day: number): string {
  const normalized = new Date(year, monthIndex, day, 12, 0, 0, 0);
  return `${normalized.getFullYear()}-${pad2(normalized.getMonth() + 1)}-${pad2(
    normalized.getDate()
  )}`;
}

export function shiftMonth(
  year: number,
  monthIndex: number,
  delta: number
): { year: number; monthIndex: number } {
  const d = new Date(year, monthIndex + delta, 1, 12, 0, 0, 0);
  return { year: d.getFullYear(), monthIndex: d.getMonth() };
}

export function shiftDateKeyByDays(dateKey: string, deltaDays: number): string {
  const { year, monthIndex, day } = parseDateKeyParts(dateKey);
  return makeDateKey(year, monthIndex, day + deltaDays);
}

export function formatMonthHeading(year: number, monthIndex: number): string {
  const d = new Date(year, monthIndex, 1, 12, 0, 0, 0);
  return d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
}

const EVENT_CATEGORY_LABELS: Record<FixedEvent['category'], string> = {
  MEETING: 'Event',
  CLASS_WORK: 'Class & Work',
  LUNCH: 'Meal',
  BREAK: 'Break',
  OTHER: 'Event',
};

export function getAgendaForDate(params: {
  dateKey: string;
  tasks: Task[];
  blocks: ScheduleBlock[];
  events?: FixedEvent[];
  routines: RoutineSlot[];
  projects: Project[];
  completedRoutineKeys?: ReadonlySet<string>;
  completedEventIds?: ReadonlySet<string>;
}): CalendarAgendaItem[] {
  const {
    dateKey,
    tasks,
    blocks,
    events = [],
    routines,
    projects,
    completedRoutineKeys,
    completedEventIds,
  } = params;
  const projectMap = new Map(projects.map((p) => [p.id, p]));
  const taskMap = new Map(tasks.map((t) => [t.id, t]));
  const items: CalendarAgendaItem[] = [];
  const seenTaskIds = new Set<string>();
  const seenTitles = new Set<string>();

  for (const ev of events) {
    const startMs = new Date(ev.startAt).getTime();
    if (!Number.isFinite(startMs) || formatLocalDateKey(startMs) !== dateKey) continue;
    const endMs = new Date(ev.endAt).getTime();
    const durationMinutes = Math.max(5, Math.round((endMs - startMs) / 60_000));
    const startDate = new Date(startMs);
    const sortMinutes = startDate.getHours() * 60 + startDate.getMinutes();
    const itemType = classifyTimelineItemType({
      title: ev.title,
      kind: 'EVENT',
      category: ev.category,
    });
    seenTitles.add(ev.title.trim().toLowerCase());
    items.push({
      id: `event:${ev.id}`,
      kind: 'EVENT',
      itemType,
      title: ev.title,
      timeLabel: formatTimeShort(startMs),
      startMs,
      endMs,
      durationMinutes,
      listName: EVENT_CATEGORY_LABELS[ev.category] ?? 'Event',
      priority: 'HIGH',
      isCompleted: Boolean(completedEventIds?.has(ev.id)),
      sortMinutes,
      eventId: ev.id,
      eventRef: ev,
      eventCategory: ev.category,
    });
  }

  for (const blk of blocks) {
    if (blk.status === 'CANCELLED') continue;
    const startMs = new Date(blk.startAt).getTime();
    if (formatLocalDateKey(startMs) !== dateKey) continue;
    const task = taskMap.get(blk.taskId);
    if (!task) continue;
    const endMs = new Date(blk.endAt).getTime();
    const durationMinutes = Math.max(5, Math.round((endMs - startMs) / 60_000));
    const startDate = new Date(startMs);
    const sortMinutes = startDate.getHours() * 60 + startDate.getMinutes();
    const proj = projectMap.get(task.projectId);
    const itemType = classifyTimelineItemType({
      title: task.title,
      kind: 'BLOCK',
    });

    seenTaskIds.add(task.id);
    seenTitles.add(task.title.trim().toLowerCase());
    items.push({
      id: `block:${blk.id}`,
      kind: 'BLOCK',
      itemType,
      title: task.title,
      timeLabel: formatTimeShort(startMs),
      startMs,
      endMs,
      durationMinutes,
      listName: proj && !proj.isInbox ? proj.name : 'Inbox',
      priority: task.priority,
      isCompleted: blk.status === 'COMPLETED' || task.status === 'COMPLETED',
      isMissed: blk.status === 'MISSED',
      sortMinutes,
      taskId: task.id,
      blockId: blk.id,
    });
  }

  for (const task of tasks) {
    if (seenTaskIds.has(task.id)) continue;
    if (task.dueLocalDate !== dateKey) continue;
    const proj = projectMap.get(task.projectId);
    seenTitles.add(task.title.trim().toLowerCase());
    items.push({
      id: `task:${task.id}`,
      kind: 'DUE_TASK',
      itemType: classifyTimelineItemType({ title: task.title, kind: 'BLOCK' }),
      title: task.title,
      timeLabel: 'Anytime',
      startMs: null,
      endMs: null,
      durationMinutes: task.estimateMinutes,
      listName: proj && !proj.isInbox ? proj.name : 'Inbox',
      priority: task.priority,
      isCompleted: task.status === 'COMPLETED',
      sortMinutes: 1440,
      taskId: task.id,
    });
  }

  const activeRoutines = getActiveRoutinesForDate(routines, dateKey);
  const dayStartMs = dateKeyToDayStartMs(dateKey);
  for (const slot of activeRoutines) {
    if (seenTitles.has(slot.title.trim().toLowerCase())) continue;
    const startMs = dayStartMs + slot.startMinutes * 60_000;
    const endMs = startMs + slot.durationMinutes * 60_000;
    const routineKey = `${slot.id}:${dateKey}`;
    const itemType = classifyTimelineItemType({
      title: slot.title,
      kind: 'REPEAT',
      explicitType: slot.itemType,
      category: slot.category,
    });
    if (itemType === 'anchor') continue;
    items.push({
      id: `repeat:${routineKey}`,
      kind: 'REPEAT',
      itemType,
      title: slot.title,
      timeLabel: formatTimeShort(startMs),
      startMs,
      endMs,
      durationMinutes: slot.durationMinutes,
      listName: itemType === 'routine' ? 'Daily rhythm' : 'Repeating',
      priority: 'MEDIUM',
      isCompleted: Boolean(completedRoutineKeys?.has(routineKey)),
      sortMinutes: slot.startMinutes,
      routineSlot: slot,
      routineKey,
    });
  }

  return items.sort((a, b) => {
    if (a.isCompleted !== b.isCompleted) return a.isCompleted ? 1 : -1;
    return a.sortMinutes - b.sortMinutes;
  });
}

/**
 * Generates a clean 7-column (Sun-Sat) monthly calendar grid with task counts per day.
 * Returns either 35 cells (5 rows) or 42 cells (6 rows) depending on the month shape.
 */
export function buildMonthCalendarGrid(params: {
  year: number;
  monthIndex: number;
  todayKey: string;
  tasks: Task[];
  blocks: ScheduleBlock[];
  events?: FixedEvent[];
  routines: RoutineSlot[];
  projects: Project[];
  completedRoutineKeys?: ReadonlySet<string>;
  completedEventIds?: ReadonlySet<string>;
}): CalendarDayCell[] {
  const {
    year,
    monthIndex,
    todayKey,
    tasks,
    blocks,
    events = [],
    routines,
    projects,
    completedRoutineKeys,
    completedEventIds,
  } = params;

  const firstOfMonth = new Date(year, monthIndex, 1, 12, 0, 0, 0);
  const startDayOfWeek = firstOfMonth.getDay(); // 0 = Sun
  const daysInMonth = new Date(year, monthIndex + 1, 0, 12, 0, 0, 0).getDate();
  const totalCells = startDayOfWeek + daysInMonth > 35 ? 42 : 35;

  const cells: CalendarDayCell[] = [];
  for (let i = 0; i < totalCells; i++) {
    const dayOffset = i - startDayOfWeek + 1;
    const cellDate = new Date(year, monthIndex, dayOffset, 12, 0, 0, 0);
    const dateKey = `${cellDate.getFullYear()}-${pad2(cellDate.getMonth() + 1)}-${pad2(
      cellDate.getDate()
    )}`;
    const isCurrentMonth =
      cellDate.getFullYear() === year && cellDate.getMonth() === monthIndex;

    const agenda = getAgendaForDate({
      dateKey,
      tasks,
      blocks,
      events,
      routines,
      projects,
      completedRoutineKeys,
      completedEventIds,
    });

    const completedCount = agenda.filter((item) => item.isCompleted).length;
    const hasHighPriority = agenda.some(
      (item) => !item.isCompleted && item.priority === 'HIGH'
    );

    cells.push({
      dateKey,
      dayNumber: cellDate.getDate(),
      isCurrentMonth,
      isToday: dateKey === todayKey,
      taskCount: agenda.length,
      completedCount,
      hasHighPriority,
    });
  }

  return cells;
}
