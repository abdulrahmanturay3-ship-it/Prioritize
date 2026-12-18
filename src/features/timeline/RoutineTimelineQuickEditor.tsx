import React, { useState } from 'react';
import { CalendarOff, Check, Clock, Repeat, Trash2 } from 'lucide-react';
import type { RoutineSlot } from '../../domain/types';
import {
  FULL_DAY_NAMES,
  excludeRoutineDate,
  removeWeekdayFromRoutine,
  resolveRoutineTimingForWeekday,
  setRoutineDayOverride,
} from '../../domain/routineEngine';
import { formatMinutesToHHMM, parseHHMMToMinutes } from '../../domain/blueprint';
import { dateKeyToDayStartMs, formatDurationHuman } from '../../domain/scheduler';

interface RoutineTimelineQuickEditorProps {
  routine: RoutineSlot;
  selectedDateKey: string;
  todayKey: string;
  isOnline?: boolean;
  onUpdateRoutine: (id: string, updates: Partial<Omit<RoutineSlot, 'id'>>) => Promise<void> | void;
  onDeleteRoutine?: (id: string) => Promise<void> | void;
  onOpenFullTimetable?: () => void;
  onDone: () => void;
}

const DAY_PILLS = [
  { day: 0, short: 'S', label: 'Sunday' },
  { day: 1, short: 'M', label: 'Monday' },
  { day: 2, short: 'T', label: 'Tuesday' },
  { day: 3, short: 'W', label: 'Wednesday' },
  { day: 4, short: 'T', label: 'Thursday' },
  { day: 5, short: 'F', label: 'Friday' },
  { day: 6, short: 'S', label: 'Saturday' },
] as const;

const DURATION_CHOICES = [15, 30, 45, 60, 90, 120, 180] as const;

export const RoutineTimelineQuickEditor: React.FC<RoutineTimelineQuickEditorProps> = ({
  routine,
  selectedDateKey,
  todayKey,
  isOnline = true,
  onUpdateRoutine,
  onDeleteRoutine,
  onOpenFullTimetable,
  onDone,
}) => {
  const dayStartMs = dateKeyToDayStartMs(selectedDateKey);
  const selectedDow = new Date(dayStartMs).getDay();
  const weekdayFull = FULL_DAY_NAMES[selectedDow];
  const dateLabel =
    selectedDateKey === todayKey
      ? 'today'
      : new Date(dayStartMs).toLocaleDateString(undefined, {
          weekday: 'short',
          month: 'short',
          day: 'numeric',
        });

  const resolved = resolveRoutineTimingForWeekday(routine, selectedDow);
  const [timeDraft, setTimeDraft] = useState(() => formatMinutesToHHMM(resolved.startMinutes));
  const [durationDraft, setDurationDraft] = useState<number>(resolved.durationMinutes);
  const [scope, setScope] = useState<'THIS_WEEKDAY' | 'ALL_DAYS'>(
    routine.daysOfWeek.length > 1 ? 'THIS_WEEKDAY' : 'ALL_DAYS'
  );
  const [daysDraft, setDaysDraft] = useState<number[]>(() => [...routine.daysOfWeek]);
  const [saving, setSaving] = useState(false);

  const parsedStartMinutes = parseHHMMToMinutes(timeDraft);
  const hasTimingChange =
    parsedStartMinutes !== resolved.startMinutes ||
    durationDraft !== resolved.durationMinutes ||
    (scope === 'ALL_DAYS' &&
      (parsedStartMinutes !== routine.startMinutes || durationDraft !== routine.durationMinutes));

  const handleSaveTime = async () => {
    setSaving(true);
    try {
      if (scope === 'THIS_WEEKDAY' && daysDraft.length > 1) {
        const overridePatch = setRoutineDayOverride(routine, selectedDow, {
          startMinutes: parsedStartMinutes,
          durationMinutes: durationDraft,
        });
        await onUpdateRoutine(routine.id, overridePatch);
      } else {
        await onUpdateRoutine(routine.id, {
          startMinutes: parsedStartMinutes,
          durationMinutes: durationDraft,
        });
      }
      onDone();
    } finally {
      setSaving(false);
    }
  };

  const handleToggleDay = async (day: number) => {
    const exists = daysDraft.includes(day);
    if (exists && daysDraft.length <= 1) return;
    const nextDays = exists
      ? daysDraft.filter((d) => d !== day)
      : [...daysDraft, day].sort((a, b) => a - b);
    setDaysDraft(nextDays);
    const nextOverrides = { ...(routine.dayOverrides ?? {}) };
    if (exists) {
      delete nextOverrides[day];
    }
    await onUpdateRoutine(routine.id, {
      daysOfWeek: nextDays,
      dayOverrides: Object.keys(nextOverrides).length > 0 ? nextOverrides : undefined,
    });
  };

  const handleSkipOnlyThisDate = async () => {
    setSaving(true);
    try {
      await onUpdateRoutine(routine.id, excludeRoutineDate(routine, selectedDateKey));
      onDone();
    } finally {
      setSaving(false);
    }
  };

  const handleTurnOffWeekday = async () => {
    setSaving(true);
    try {
      await onUpdateRoutine(routine.id, removeWeekdayFromRoutine(routine, selectedDow));
      onDone();
    } finally {
      setSaving(false);
    }
  };

  const durationChoices = DURATION_CHOICES.includes(durationDraft as (typeof DURATION_CHOICES)[number])
    ? [...DURATION_CHOICES]
    : [...DURATION_CHOICES, durationDraft].sort((a, b) => a - b);

  return (
    <div
      data-testid="routine-timeline-quick-editor"
      className="space-y-3 pt-2 border-t border-[#ECE9FA]"
    >
      {/* Per-Day Time & Scope Editor */}
      <div className="rounded-2xl bg-[#F7F6FF] border border-[#E4DFF8] p-3.5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-extrabold text-[#1A1B2E] inline-flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-[#5B4BE7]" />
            <span>Change Time</span>
          </span>
          {resolved.isCustomDayTime && (
            <span className="text-[11px] font-extrabold text-[#4332C8]">
              Custom {weekdayFull} time
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <label className="space-y-1">
            <span className="block text-[11px] font-bold text-[#5E607A]">Start time</span>
            <input
              type="time"
              aria-label="Routine start time"
              value={timeDraft}
              onChange={(e) => e.target.value && setTimeDraft(e.target.value)}
              className="w-full min-h-[38px] rounded-xl bg-white border border-[#DED9FA] focus:border-[#5B4BE7] px-2.5 text-xs font-extrabold text-[#1A1B2E] tabular-nums outline-none"
            />
          </label>
          <label className="space-y-1">
            <span className="block text-[11px] font-bold text-[#5E607A]">How long?</span>
            <select
              aria-label="Routine duration"
              value={durationDraft}
              onChange={(e) => setDurationDraft(Number(e.target.value))}
              className="w-full min-h-[38px] rounded-xl bg-white border border-[#DED9FA] focus:border-[#5B4BE7] px-2.5 text-xs font-extrabold text-[#1A1B2E] outline-none"
            >
              {durationChoices.map((mins) => (
                <option key={mins} value={mins}>
                  {formatDurationHuman(mins)}
                </option>
              ))}
            </select>
          </label>
        </div>

        {daysDraft.length > 1 && (
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              data-testid="routine-scope-weekday-btn"
              onClick={() => setScope('THIS_WEEKDAY')}
              className={`min-h-[34px] px-2.5 rounded-xl text-[11px] font-extrabold transition cursor-pointer ${
                scope === 'THIS_WEEKDAY'
                  ? 'bg-[#5B4BE7] text-white'
                  : 'bg-white border border-[#E2DCF8] text-[#52546E]'
              }`}
            >
              Only {weekdayFull}s
            </button>
            <button
              type="button"
              data-testid="routine-scope-all-days-btn"
              onClick={() => setScope('ALL_DAYS')}
              className={`min-h-[34px] px-2.5 rounded-xl text-[11px] font-extrabold transition cursor-pointer ${
                scope === 'ALL_DAYS'
                  ? 'bg-[#5B4BE7] text-white'
                  : 'bg-white border border-[#E2DCF8] text-[#52546E]'
              }`}
            >
              All repeat days
            </button>
          </div>
        )}

        <button
          type="button"
          data-testid="routine-save-time-btn"
          disabled={!isOnline || saving || !hasTimingChange}
          onClick={() => void handleSaveTime()}
          className="w-full min-h-[40px] rounded-xl bg-[#5B4BE7] hover:bg-[#4938D6] disabled:opacity-45 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
        >
          <Check className="w-3.5 h-3.5" strokeWidth={3} />
          <span>
            {saving
              ? 'Saving...'
              : scope === 'THIS_WEEKDAY' && daysDraft.length > 1
                ? `Save for ${weekdayFull}s`
                : 'Save for All Days'}
          </span>
        </button>
      </div>

      {/* Quick Weekday Toggles */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[11px] font-bold text-[#5E607A]">
          <span>Repeat days (tap to toggle off any day)</span>
          {!daysDraft.includes(selectedDow) && (
            <span className="text-[#B86E14] font-extrabold">Off on {weekdayFull}s</span>
          )}
        </div>
        <div className="grid grid-cols-7 gap-1">
          {DAY_PILLS.map((d) => {
            const active = daysDraft.includes(d.day);
            const hasCustom = Boolean(routine.dayOverrides?.[d.day]);
            return (
              <button
                key={d.day}
                type="button"
                disabled={!isOnline}
                aria-label={`Toggle ${d.label}`}
                aria-pressed={active}
                onClick={() => void handleToggleDay(d.day)}
                className={`relative h-9 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                  active
                    ? 'bg-[#5B4BE7] text-white'
                    : 'bg-[#F5F4FB] border border-[#E4DFF8] text-[#8E90AA]'
                }`}
              >
                {d.short}
                {active && hasCustom && (
                  <span
                    aria-hidden="true"
                    className="absolute bottom-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-[#FBC94A]"
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Clear / Remove Controls */}
      <div className="space-y-2 pt-1">
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            data-testid="routine-skip-date-btn"
            disabled={!isOnline || saving}
            onClick={() => void handleSkipOnlyThisDate()}
            className="min-h-[40px] px-2.5 rounded-xl bg-[#F4F2FF] hover:bg-[#E7E2FF] text-[#4332C8] text-[11px] font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
          >
            <CalendarOff className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Skip {dateLabel} only</span>
          </button>

          {daysDraft.length > 1 ? (
            <button
              type="button"
              data-testid="routine-remove-weekday-btn"
              disabled={!isOnline || saving}
              onClick={() => void handleTurnOffWeekday()}
              className="min-h-[40px] px-2.5 rounded-xl bg-[#FFF5DC] hover:bg-[#FDEBA8] text-[#9A5B0F] text-[11px] font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <span className="truncate">Skip all {weekdayFull}s</span>
            </button>
          ) : onDeleteRoutine ? (
            <button
              type="button"
              data-testid="routine-delete-btn"
              disabled={!isOnline || saving}
              onClick={() => {
                void onDeleteRoutine(routine.id);
                onDone();
              }}
              className="min-h-[40px] px-2.5 rounded-xl bg-[#FEF2F2] hover:bg-[#FDE2E2] text-[#C63636] text-[11px] font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5 shrink-0" />
              <span>Delete routine</span>
            </button>
          ) : null}
        </div>

        <div className="flex items-center gap-2">
          {onOpenFullTimetable && (
            <button
              type="button"
              onClick={() => {
                onDone();
                onOpenFullTimetable();
              }}
              className="flex-1 min-h-[40px] px-3 rounded-xl bg-[#F6F4FF] hover:bg-[#EAE5FF] text-[#4332C8] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <Repeat className="w-3.5 h-3.5 shrink-0" />
              <span>All Days &amp; Prep</span>
            </button>
          )}
          {daysDraft.length > 1 && onDeleteRoutine && (
            <button
              type="button"
              data-testid="routine-delete-btn"
              disabled={!isOnline || saving}
              onClick={() => {
                void onDeleteRoutine(routine.id);
                onDone();
              }}
              className="min-h-[40px] px-3.5 rounded-xl bg-[#FEF2F2] hover:bg-[#FDE2E2] text-[#C63636] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5 shrink-0" />
              <span>Delete</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
