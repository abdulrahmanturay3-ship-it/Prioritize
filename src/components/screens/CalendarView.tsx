import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  CalendarPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Inbox,
  Play,
  Plus,
  Repeat,
  Trash2,
} from 'lucide-react';
import type { FixedEvent, Project, RoutineSlot, ScheduleBlock, Task } from '../../domain/types';
import {
  buildMonthCalendarGrid,
  formatMonthHeading,
  getAgendaForDate,
  parseDateKeyParts,
  shiftDateKeyByDays,
  shiftMonth,
} from '../../domain/calendarGrid';
import { dateKeyToDayStartMs, formatDurationHuman } from '../../domain/scheduler';
import { canStartTimelineItem } from '../../domain/timelineExecution';
import { TodayEmptyTimelineIllustration } from '../artwork/BrandIllustrations';

interface CalendarViewProps {
  todayKey: string;
  nowMs?: number;
  projects: Project[];
  tasks: Task[];
  events?: FixedEvent[];
  blocks: ScheduleBlock[];
  routines: RoutineSlot[];
  completedRoutineKeys: ReadonlySet<string>;
  completedEventIds?: ReadonlySet<string>;
  isOnline: boolean;
  onStartFocus: (blockId: string) => void;
  onStartRoutineSlot: (slot: RoutineSlot, dateKey: string) => void;
  onCompleteRoutineSlot: (routineKey: string) => void;
  onCompleteEvent?: (eventId: string, title: string, durationMinutes: number) => void;
  onDeleteEvent?: (eventId: string) => void;
  onOpenEventEdit?: (eventId: string) => void;
  onOpenRoutines?: () => void;
  onCompleteTask: (taskId: string) => void;
  onDeleteTask: (taskId: string) => void;
  onScheduleTaskForDate: (taskId: string, dateKey: string) => void;
  onOpenTaskDetail: (taskId: string, blockId?: string) => void;
  onOpenCaptureForDate: (dateKey: string) => void;
}

const WEEKDAY_HEADERS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const CalendarView: React.FC<CalendarViewProps> = ({
  todayKey,
  nowMs,
  projects,
  tasks,
  events = [],
  blocks,
  routines,
  completedRoutineKeys,
  completedEventIds,
  isOnline,
  onStartFocus,
  onStartRoutineSlot,
  onCompleteRoutineSlot,
  onCompleteEvent,
  onDeleteEvent,
  onOpenEventEdit,
  onOpenRoutines,
  onCompleteTask,
  onScheduleTaskForDate,
  onOpenTaskDetail,
  onOpenCaptureForDate,
}) => {
  const initialParts = useMemo(() => parseDateKeyParts(todayKey), [todayKey]);
  const [viewYear, setViewYear] = useState(initialParts.year);
  const [viewMonth, setViewMonth] = useState(initialParts.monthIndex);
  const [selectedDateKey, setSelectedDateKey] = useState(todayKey);

  useEffect(() => {
    setSelectedDateKey(todayKey);
    setViewYear(initialParts.year);
    setViewMonth(initialParts.monthIndex);
  }, [todayKey, initialParts.year, initialParts.monthIndex]);

  const monthHeading = useMemo(
    () => formatMonthHeading(viewYear, viewMonth),
    [viewYear, viewMonth]
  );

  const cells = useMemo(
    () =>
      buildMonthCalendarGrid({
        year: viewYear,
        monthIndex: viewMonth,
        todayKey,
        tasks,
        events,
        blocks,
        routines,
        projects,
        completedRoutineKeys,
        completedEventIds,
      }),
    [
      viewYear,
      viewMonth,
      todayKey,
      tasks,
      events,
      blocks,
      routines,
      projects,
      completedRoutineKeys,
      completedEventIds,
    ]
  );

  const selectedAgenda = useMemo(
    () =>
      getAgendaForDate({
        dateKey: selectedDateKey,
        tasks,
        events,
        blocks,
        routines,
        projects,
        completedRoutineKeys,
        completedEventIds,
      }),
    [
      selectedDateKey,
      tasks,
      events,
      blocks,
      routines,
      projects,
      completedRoutineKeys,
      completedEventIds,
    ]
  );

  const unscheduledInbox = useMemo(() => {
    const scheduledTaskIds = new Set(
      blocks.filter((b) => b.status !== 'CANCELLED').map((b) => b.taskId)
    );
    return tasks.filter(
      (t) => t.status !== 'COMPLETED' && !scheduledTaskIds.has(t.id) && !t.dueLocalDate
    );
  }, [tasks, blocks]);

  const selectedDateHeading = useMemo(() => {
    const d = new Date(dateKeyToDayStartMs(selectedDateKey));
    const formatted = d.toLocaleDateString(undefined, {
      weekday: 'long',
      month: 'short',
      day: 'numeric',
    });
    return selectedDateKey === todayKey ? `Today · ${formatted}` : formatted;
  }, [selectedDateKey, todayKey]);

  const totalSelectedMinutes = selectedAgenda
    .filter((item) => !item.isCompleted)
    .reduce((sum, item) => sum + item.durationMinutes, 0);

  const handleShiftMonth = (delta: number) => {
    const next = shiftMonth(viewYear, viewMonth, delta);
    setViewYear(next.year);
    setViewMonth(next.monthIndex);
  };

  const handleJumpToday = () => {
    const parts = parseDateKeyParts(todayKey);
    setViewYear(parts.year);
    setViewMonth(parts.monthIndex);
    setSelectedDateKey(todayKey);
  };

  const handleCalendarCellKeyDown = (
    e: React.KeyboardEvent<HTMLButtonElement>,
    currentDateKey: string
  ) => {
    let deltaDays = 0;
    if (e.key === 'ArrowLeft') deltaDays = -1;
    else if (e.key === 'ArrowRight') deltaDays = 1;
    else if (e.key === 'ArrowUp') deltaDays = -7;
    else if (e.key === 'ArrowDown') deltaDays = 7;
    else if (e.key.toLowerCase() === 't') {
      e.preventDefault();
      handleJumpToday();
      window.requestAnimationFrame(() => {
        const el = document.querySelector<HTMLButtonElement>(
          `[data-calendar-date="${todayKey}"]`
        );
        el?.focus();
      });
      return;
    } else {
      return;
    }

    e.preventDefault();
    const nextDateKey = shiftDateKeyByDays(currentDateKey, deltaDays);
    const nextParts = parseDateKeyParts(nextDateKey);
    setSelectedDateKey(nextDateKey);
    if (nextParts.year !== viewYear || nextParts.monthIndex !== viewMonth) {
      setViewYear(nextParts.year);
      setViewMonth(nextParts.monthIndex);
    }
    window.requestAnimationFrame(() => {
      const el = document.querySelector<HTMLButtonElement>(
        `[data-calendar-date="${nextDateKey}"]`
      );
      el?.focus();
    });
  };

  return (
    <div className="space-y-4">
      {/* Header Row */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold tracking-tight text-[#1A1B2E] dark:text-[#F3F4FA]">
            Calendar
          </h1>
          <p className="text-xs font-medium text-[#6A6C89] dark:text-[#A4A8C7]">
            Pick any day to view, edit, or plan your tasks &amp; events
          </p>
        </div>

        <button
          type="button"
          onClick={handleJumpToday}
          className="min-h-[38px] px-3.5 rounded-xl bg-[#ECE9FF] dark:bg-[#232645] hover:bg-[#DDD8FF] dark:hover:bg-[#2E3259] text-[#4332C8] dark:text-[#C8C1FF] text-xs font-extrabold whitespace-nowrap transition cursor-pointer"
        >
          Today
        </button>
      </div>

      {/* Interactive Desktop 2-Col / Mobile Stack Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Month Grid Card */}
        <section
          aria-label="Monthly task calendar"
          className="lg:col-span-7 bg-white dark:bg-[#131426] border border-[#EAE7F8] dark:border-[#252742] rounded-[24px] p-4 shadow-2xs"
        >
          <div className="flex items-center justify-between mb-3.5">
            <h2 className="text-base font-extrabold text-[#1A1B2E] dark:text-[#F3F4FA] tracking-tight">
              {monthHeading}
            </h2>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label="Previous month"
                onClick={() => handleShiftMonth(-1)}
                className="w-9 h-9 rounded-xl bg-[#F7F6FF] dark:bg-[#1C1E35] hover:bg-[#ECE9FF] dark:hover:bg-[#282B4B] text-[#4332C8] dark:text-[#C5BEFF] flex items-center justify-center transition cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label="Next month"
                onClick={() => handleShiftMonth(1)}
                className="w-9 h-9 rounded-xl bg-[#F7F6FF] dark:bg-[#1C1E35] hover:bg-[#ECE9FF] dark:hover:bg-[#282B4B] text-[#4332C8] dark:text-[#C5BEFF] flex items-center justify-center transition cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Weekday Labels */}
          <div className="grid grid-cols-7 gap-1 mb-1.5">
            {WEEKDAY_HEADERS.map((label) => (
              <div
                key={label}
                className="text-center text-[11px] font-bold text-[#7A7C96] py-1"
              >
                {label}
              </div>
            ))}
          </div>

          {/* Date Cells */}
          <div className="grid grid-cols-7 gap-1">
            {cells.map((cell) => {
              const isSelected = cell.dateKey === selectedDateKey;
              const openCount = Math.max(0, cell.taskCount - cell.completedCount);
              const dotCount = Math.min(3, cell.taskCount);

              return (
                <button
                  key={cell.dateKey}
                  type="button"
                  data-calendar-date={cell.dateKey}
                  aria-label={`${cell.dateKey}, ${cell.taskCount} tasks`}
                  aria-pressed={isSelected}
                  onKeyDown={(e) => handleCalendarCellKeyDown(e, cell.dateKey)}
                  onClick={() => {
                    setSelectedDateKey(cell.dateKey);
                    if (!cell.isCurrentMonth) {
                      const parts = parseDateKeyParts(cell.dateKey);
                      setViewYear(parts.year);
                      setViewMonth(parts.monthIndex);
                    }
                  }}
                  className={`min-h-[46px] rounded-2xl flex flex-col items-center justify-center gap-1 transition cursor-pointer ${
                    isSelected
                      ? 'bg-[#5B4BE7] text-white shadow-sm shadow-[#5B4BE7]/25'
                      : cell.isToday
                        ? 'bg-[#ECE9FF] dark:bg-[#25284E] text-[#4332C8] dark:text-[#C8C1FF] font-extrabold'
                        : cell.isCurrentMonth
                          ? 'bg-transparent hover:bg-[#F7F6FF] dark:hover:bg-[#1D1F37] text-[#1A1B2E] dark:text-[#EEF0FA]'
                          : 'bg-transparent text-[#B4B6C9] dark:text-[#555874] hover:bg-[#FAF9FF] dark:hover:bg-[#191B30]'
                  }`}
                >
                  <span className="text-xs font-extrabold tabular-nums leading-none">
                    {cell.dayNumber}
                  </span>

                  <div className="flex items-center justify-center gap-0.5 h-1.5">
                    {dotCount > 0 ? (
                      Array.from({ length: dotCount }).map((_, idx) => (
                        <span
                          key={idx}
                          className={`w-1.5 h-1.5 rounded-full ${
                            isSelected
                              ? 'bg-[#FBC94A]'
                              : openCount === 0
                                ? 'bg-[#1E7A4F]'
                                : cell.hasHighPriority && idx === 0
                                  ? 'bg-[#E54D4D]'
                                  : 'bg-[#5B4BE7]'
                          }`}
                        />
                      ))
                    ) : (
                      <span className="w-1 h-1 rounded-full bg-transparent" />
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Selected Day Agenda + Unscheduled Inbox Column */}
        <div className="lg:col-span-5 space-y-4">
          <section
            aria-label="Selected day tasks"
            className="bg-white dark:bg-[#131426] border border-[#EAE7F8] dark:border-[#252742] rounded-[24px] p-4 shadow-2xs space-y-3"
          >
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#F1EFFA] dark:border-[#232540]">
              <div className="min-w-0">
                <div className="text-sm font-extrabold text-[#1A1B2E] dark:text-[#F3F4FA] truncate">
                  {selectedDateHeading}
                </div>
                <div className="text-[11px] font-medium text-[#6A6C89] dark:text-[#A4A8C7] mt-0.5 tabular-nums">
                  {selectedAgenda.length === 0
                    ? 'Open day'
                    : `${selectedAgenda.length} ${selectedAgenda.length === 1 ? 'item' : 'items'}${
                        totalSelectedMinutes > 0
                          ? ` · ${formatDurationHuman(totalSelectedMinutes)} planned`
                          : ' · All done'
                      }`}
                </div>
              </div>

              <button
                type="button"
                disabled={!isOnline}
                onClick={() => onOpenCaptureForDate(selectedDateKey)}
                className="min-h-[38px] px-3.5 rounded-xl bg-[#5B4BE7] hover:bg-[#4938D6] disabled:opacity-50 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap transition cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" strokeWidth={2.6} />
                <span>Add Item</span>
              </button>
            </div>

            {selectedAgenda.length === 0 ? (
              <div className="py-5 text-center space-y-2.5">
                <TodayEmptyTimelineIllustration compact />
                <div className="text-sm font-extrabold text-[#1A1B2E] dark:text-[#F3F4FA]">
                  Nothing planned yet
                </div>
                <p className="text-xs text-[#6A6C89] dark:text-[#9EA2C0] max-w-[240px] mx-auto leading-relaxed">
                  Add a task or fixed event — or place one from your Inbox below.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[#F3F1FA] dark:divide-[#20223A]">
                {selectedAgenda.map((item) => {
                  const currentNow = nowMs ?? Date.now();
                  const canFocusNow =
                    selectedDateKey === todayKey &&
                    item.itemType === 'task' &&
                    item.startMs !== null &&
                    item.endMs !== null &&
                    canStartTimelineItem(
                      {
                        startMs: item.startMs,
                        endMs: item.endMs,
                        isCompleted: item.isCompleted,
                        isMissed: item.isMissed,
                      },
                      currentNow
                    );

                  return (
                    <div
                      key={item.id}
                      className="py-2.5 first:pt-0.5 last:pb-0.5 flex items-center gap-2.5"
                    >
                      <button
                        type="button"
                        disabled={!isOnline || item.isCompleted}
                        aria-label={`Complete ${item.title}`}
                        onClick={() => {
                          if (item.taskId) {
                            onCompleteTask(item.taskId);
                          } else if (item.routineKey) {
                            onCompleteRoutineSlot(item.routineKey);
                          } else if (item.kind === 'EVENT' && item.eventId && onCompleteEvent) {
                            onCompleteEvent(item.eventId, item.title, item.durationMinutes);
                          }
                        }}
                        className="w-10 h-10 -ml-2 rounded-full flex items-center justify-center shrink-0 transition cursor-pointer disabled:cursor-default group"
                      >
                        <span
                          className={`w-6 h-6 rounded-full border-2 flex items-center justify-center transition ${
                            item.isCompleted
                              ? 'bg-[#1E7A4F] border-[#1E7A4F] text-white'
                              : item.kind === 'EVENT'
                                ? 'border-[#F2B830] group-hover:border-[#D99B16] bg-[#FFFBEB] dark:bg-[#2A2315]'
                                : 'border-[#CBC6EE] dark:border-[#494C73] group-hover:border-[#5B4BE7] bg-white dark:bg-[#191B30]'
                          }`}
                        >
                          {item.isCompleted && <Check className="w-3.5 h-3.5" strokeWidth={3} />}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          if (item.taskId) {
                            onOpenTaskDetail(item.taskId, item.blockId);
                          } else if (item.kind === 'EVENT' && item.eventId && onOpenEventEdit) {
                            onOpenEventEdit(item.eventId);
                          } else if (item.kind === 'REPEAT' && onOpenRoutines) {
                            onOpenRoutines();
                          }
                        }}
                        className="flex-1 min-w-0 text-left cursor-pointer"
                      >
                        <div
                          className={`text-sm font-bold leading-snug line-clamp-2 ${
                            item.isCompleted
                              ? 'line-through text-[#8D8FA7]'
                              : 'text-[#1A1B2E] dark:text-[#F3F4FA]'
                          }`}
                        >
                          {item.title}
                        </div>
                        <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#6A6C89] dark:text-[#9FA3C2] mt-0.5 tabular-nums min-w-0 overflow-hidden">
                          {item.kind === 'EVENT' ? (
                            <CalendarDays className="w-3 h-3 text-[#D99B16] shrink-0" />
                          ) : item.kind === 'REPEAT' ? (
                            <Repeat className="w-3 h-3 text-[#5B4BE7] dark:text-[#A99CFF] shrink-0" />
                          ) : (
                            <Clock className="w-3 h-3 text-[#5B4BE7] dark:text-[#A99CFF] shrink-0" />
                          )}
                          <span className="shrink-0 whitespace-nowrap">{item.timeLabel}</span>
                          <span aria-hidden="true" className="shrink-0">·</span>
                          <span className="shrink-0 whitespace-nowrap">
                            {formatDurationHuman(item.durationMinutes)}
                          </span>
                          {item.listName !== 'Inbox' && (
                            <>
                              <span aria-hidden="true" className="shrink-0">·</span>
                              <span className="min-w-0 truncate">{item.listName}</span>
                            </>
                          )}
                        </div>
                      </button>

                      {canFocusNow && (item.blockId || item.routineSlot) && (
                        <button
                          type="button"
                          aria-label={`Open focus for ${item.title}`}
                          onClick={() => {
                            if (item.blockId) {
                              onStartFocus(item.blockId);
                            } else if (item.routineSlot) {
                              onStartRoutineSlot(item.routineSlot, selectedDateKey);
                            }
                          }}
                          className="min-h-[34px] px-3 rounded-xl bg-[#ECE9FF] dark:bg-[#26294F] hover:bg-[#DDD8FF] text-[#4332C8] dark:text-[#C8C1FF] text-xs font-extrabold inline-flex items-center gap-1 shrink-0 transition cursor-pointer"
                        >
                          <Play className="w-3 h-3 fill-current" />
                          <span>Focus</span>
                        </button>
                      )}

                      {item.kind === 'EVENT' && item.eventId && onDeleteEvent && (
                        <button
                          type="button"
                          disabled={!isOnline}
                          aria-label={`Delete ${item.title}`}
                          onClick={() => onDeleteEvent(item.eventId!)}
                          className="w-8 h-8 rounded-full text-[#9A9BB5] hover:text-[#C63636] hover:bg-[#FDECEC] dark:hover:bg-[#3A1E24] flex items-center justify-center shrink-0 transition cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Unscheduled Inbox Quick-Place Card */}
          {unscheduledInbox.length > 0 && (
            <section
              aria-label="Unscheduled inbox tasks"
              className="bg-white dark:bg-[#131426] border border-[#EAE7F8] dark:border-[#252742] rounded-[24px] p-4 shadow-2xs space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#1A1B2E] dark:text-[#F3F4FA] min-w-0">
                  <Inbox className="w-3.5 h-3.5 text-[#5B4BE7] dark:text-[#A99CFF] shrink-0" />
                  <span className="truncate">Unscheduled Inbox ({unscheduledInbox.length})</span>
                </div>
                <span className="text-[11px] font-medium text-[#7A7C96] dark:text-[#989CB8]">
                  Tap to place on selected day
                </span>
              </div>

              <div className="divide-y divide-[#F3F1FA] dark:divide-[#20223A]">
                {unscheduledInbox.slice(0, 5).map((task) => (
                  <div key={task.id} className="py-2 flex items-center justify-between gap-2.5">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#1A1B2E] dark:text-[#F3F4FA] truncate">
                        {task.title}
                      </div>
                      <div className="text-[11px] text-[#6A6C89] dark:text-[#9FA3C2] tabular-nums">
                        {formatDurationHuman(task.estimateMinutes)}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={!isOnline}
                      onClick={() => onScheduleTaskForDate(task.id, selectedDateKey)}
                      className="min-h-[34px] px-3 rounded-xl bg-[#F3F1FF] hover:bg-[#E4DFFF] text-[#4332C8] text-[11px] font-extrabold inline-flex items-center gap-1 shrink-0 transition cursor-pointer"
                    >
                      <CalendarPlus className="w-3.5 h-3.5" />
                      <span>Schedule</span>
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
