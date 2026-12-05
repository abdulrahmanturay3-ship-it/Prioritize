import React, { useMemo, useState } from 'react';
import {
  Bell,
  BellOff,
  Clock,
  Plus,
  Repeat,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { RoutineCategory, RoutineSlot } from '../../domain/types';
import {
  LIFE_TIMETABLE_PRESETS,
  ROUTINE_CATEGORY_META,
  formatRepeatDaysLabel,
  type LifeTimetablePreset,
} from '../../domain/routineEngine';
import { formatMinutesTo12h, parseHHMMToMinutes } from '../../domain/blueprint';
import { formatDurationHuman } from '../../domain/scheduler';
import { BottomSheet } from '../primitives/BottomSheet';

interface RoutineBuilderSheetProps {
  open: boolean;
  onClose: () => void;
  routines: RoutineSlot[];
  isOnline: boolean;
  onCreateRoutine: (slot: Omit<RoutineSlot, 'id'>) => Promise<void>;
  onUpdateRoutine: (id: string, updates: Partial<Omit<RoutineSlot, 'id'>>) => Promise<void>;
  onDeleteRoutine: (id: string) => Promise<void>;
  onApplyPreset: (presetId: LifeTimetablePreset['id']) => Promise<void>;
}

const DAY_BUTTONS = [
  { day: 0, short: 'S', label: 'Sun' },
  { day: 1, short: 'M', label: 'Mon' },
  { day: 2, short: 'T', label: 'Tue' },
  { day: 3, short: 'W', label: 'Wed' },
  { day: 4, short: 'T', label: 'Thu' },
  { day: 5, short: 'F', label: 'Fri' },
  { day: 6, short: 'S', label: 'Sat' },
];

const CATEGORY_LIST: RoutineCategory[] = [
  'WORKOUT',
  'DEEP_WORK',
  'BUSINESS',
  'CREATIVE',
  'MEAL',
  'WIND_DOWN',
  'MEETING',
  'OTHER',
];

const DURATION_OPTIONS = [30, 45, 60, 90, 120, 180];

export const RoutineBuilderSheet: React.FC<RoutineBuilderSheetProps> = ({
  open,
  onClose,
  routines,
  isOnline,
  onCreateRoutine,
  onUpdateRoutine,
  onDeleteRoutine,
  onApplyPreset,
}) => {
  const [showAddForm, setShowAddForm] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<RoutineCategory>('DEEP_WORK');
  const [startTime, setStartTime] = useState('08:00');
  const [durationMinutes, setDurationMinutes] = useState(60);
  const [daysOfWeek, setDaysOfWeek] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]);
  const [alarmEnabled, setAlarmEnabled] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sortedRoutines = useMemo(
    () =>
      [...routines].sort(
        (a, b) => a.startMinutes - b.startMinutes || a.sortOrder - b.sortOrder
      ),
    [routines]
  );

  const totalDailyMins = useMemo(
    () =>
      sortedRoutines
        .filter((r) => r.isActive)
        .reduce((sum, r) => sum + r.durationMinutes, 0),
    [sortedRoutines]
  );

  const toggleDay = (d: number) => {
    setDaysOfWeek((prev) => {
      if (prev.includes(d)) {
        return prev.length > 1 ? prev.filter((x) => x !== d) : prev;
      }
      return [...prev, d].sort((a, b) => a - b);
    });
  };

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Give this routine slot a name first.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const meta = ROUTINE_CATEGORY_META[category];
      await onCreateRoutine({
        title: title.trim(),
        kind: meta.defaultKind,
        category,
        startMinutes: parseHHMMToMinutes(startTime),
        durationMinutes,
        daysOfWeek,
        alarmEnabled,
        warnBeforeMinutes: 5,
        isActive: true,
        sortOrder: routines.length,
      });
      setTitle('');
      setShowAddForm(false);
    } catch (err) {
      setError((err as Error).message || 'Could not save routine slot.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="My Life Timetable"
      maxWidthClass="lg:max-w-[680px]"
      footer={
        showAddForm ? (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setShowAddForm(false);
                setError(null);
              }}
              className="min-h-[46px] px-4 rounded-2xl bg-[#F4F2FF] text-[#52546E] text-xs font-extrabold transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="add-routine-slot-form"
              disabled={saving || !isOnline}
              className="flex-1 min-h-[46px] rounded-2xl bg-[#FBC94A] hover:bg-[#F5BE32] disabled:opacity-50 text-[#1A1B2E] text-sm font-extrabold border-b-[3px] border-[#D49D1F] transition"
            >
              {saving ? 'Saving...' : 'Save to Timetable'}
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={!isOnline}
            onClick={() => setShowAddForm(true)}
            className="w-full min-h-[48px] rounded-2xl bg-[#FBC94A] hover:bg-[#F5BE32] active:scale-[0.98] disabled:opacity-50 text-[#1A1B2E] text-sm font-extrabold border-b-[3px] border-[#D49D1F] inline-flex items-center justify-center gap-2 transition"
          >
            <Plus className="w-4 h-4" strokeWidth={2.5} />
            <span>Add Repeating Slot</span>
          </button>
        )
      }
    >
      <div className="space-y-4">
        {/* Summary & Quick Life Presets */}
        <div className="rounded-2xl bg-gradient-to-br from-[#F4F1FF] to-[#FFF9EA] border border-[#E2DCFF] p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#4332C8]">
              <Repeat className="w-3.5 h-3.5" />
              <span>Repeats Automatically Every Day</span>
            </div>
            <span className="text-[11px] font-extrabold text-[#5B4BE7] tabular-nums">
              {formatDurationHuman(totalDailyMins)} mapped
            </span>
          </div>
          <p className="text-[11px] text-[#52546E] leading-relaxed">
            Set your workouts, app building, meals, business, music, and wind-down once. Prioritize
            pings you right on time every single day.
          </p>

          <div className="pt-1">
            <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#767894] mb-1.5">
              Quick Templates (1 tap)
            </div>
            <div className="flex gap-1.5 overflow-x-auto pb-0.5">
              {LIFE_TIMETABLE_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  disabled={!isOnline || saving}
                  onClick={async () => {
                    setSaving(true);
                    try {
                      await onApplyPreset(preset.id);
                    } finally {
                      setSaving(false);
                    }
                  }}
                  className="min-h-[34px] px-3 py-1.5 rounded-full bg-white hover:bg-[#ECE9FF] border border-[#DDD7FB] text-[11px] font-extrabold text-[#4332C8] inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition"
                >
                  <Sparkles className="w-3 h-3 text-[#F5B526]" />
                  <span>{preset.name}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Add New Repeating Slot Form */}
        {showAddForm && (
          <form
            id="add-routine-slot-form"
            onSubmit={handleAddSubmit}
            className="rounded-[22px] bg-[#FAF9FF] border-2 border-[#DCD6FF] p-4 space-y-3"
          >
            <div className="text-xs font-extrabold text-[#4332C8]">New Daily Timetable Slot</div>

            {error && (
              <div
                role="alert"
                className="rounded-xl bg-[#FDECEC] border border-[#F5C6C6] px-3 py-2 text-xs font-bold text-[#C63636]"
              >
                {error}
              </div>
            )}

            <div>
              <label htmlFor="routine-title" className="block text-[11px] font-bold text-[#52546E] mb-1">
                Activity name
              </label>
              <input
                id="routine-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Morning Workout or Music Production"
                className="w-full rounded-xl bg-white border border-[#DED9FA] focus:border-[#5B4BE7] px-3 py-2.5 text-sm font-semibold text-[#1A1B2E] outline-none"
              />
            </div>

            <div>
              <span className="block text-[11px] font-bold text-[#52546E] mb-1.5">Category</span>
              <div className="flex flex-wrap gap-1.5">
                {CATEGORY_LIST.map((cat) => {
                  const meta = ROUTINE_CATEGORY_META[cat];
                  const active = category === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategory(cat)}
                      className={`min-h-[32px] px-2.5 py-1 rounded-full text-[11px] font-extrabold inline-flex items-center gap-1.5 transition border ${
                        active
                          ? 'bg-[#5B4BE7] text-white border-[#5B4BE7]'
                          : 'bg-white text-[#52546E] border-[#E4DFF8]'
                      }`}
                    >
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{ backgroundColor: active ? '#FBC94A' : meta.color }}
                      />
                      <span>{meta.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label htmlFor="routine-start-time" className="block text-[11px] font-bold text-[#52546E] mb-1">
                  Start time
                </label>
                <input
                  id="routine-start-time"
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="w-full rounded-xl bg-white border border-[#DED9FA] px-3 py-2 text-xs font-extrabold text-[#1A1B2E] tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="routine-duration" className="block text-[11px] font-bold text-[#52546E] mb-1">
                  Duration
                </label>
                <select
                  id="routine-duration"
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(Number(e.target.value))}
                  className="w-full rounded-xl bg-white border border-[#DED9FA] px-3 py-2 text-xs font-extrabold text-[#1A1B2E]"
                >
                  {DURATION_OPTIONS.map((m) => (
                    <option key={m} value={m}>
                      {formatDurationHuman(m)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-[#52546E]">Repeat days</span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setDaysOfWeek([0, 1, 2, 3, 4, 5, 6])}
                    className="text-[10px] font-extrabold text-[#5B4BE7] px-2 py-0.5 rounded-full bg-[#ECE9FF]"
                  >
                    Every day
                  </button>
                  <button
                    type="button"
                    onClick={() => setDaysOfWeek([1, 2, 3, 4, 5])}
                    className="text-[10px] font-extrabold text-[#52546E] px-2 py-0.5 rounded-full bg-white border border-[#E4DFF8]"
                  >
                    Weekdays
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-7 gap-1">
                {DAY_BUTTONS.map((d) => {
                  const active = daysOfWeek.includes(d.day);
                  return (
                    <button
                      key={d.day}
                      type="button"
                      aria-label={d.label}
                      aria-pressed={active}
                      onClick={() => toggleDay(d.day)}
                      className={`h-8 rounded-xl text-[11px] font-extrabold transition ${
                        active
                          ? 'bg-[#5B4BE7] text-white'
                          : 'bg-white border border-[#E4DFF8] text-[#767894]'
                      }`}
                    >
                      {d.short}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between rounded-xl bg-white border border-[#E4DFF8] px-3 py-2">
              <span className="text-xs font-bold text-[#1A1B2E] inline-flex items-center gap-1.5">
                <Bell className="w-3.5 h-3.5 text-[#5B4BE7]" />
                <span>Ping alarm when this starts</span>
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={alarmEnabled}
                onClick={() => setAlarmEnabled((v) => !v)}
                className={`w-10 h-6 rounded-full p-0.5 transition-colors flex items-center ${
                  alarmEnabled ? 'bg-[#5B4BE7] justify-end' : 'bg-[#DCD8F0] justify-start'
                }`}
              >
                <span className="w-5 h-5 rounded-full bg-white shadow-xs block" />
              </button>
            </div>
          </form>
        )}

        {/* Current Repeating Slots List */}
        {sortedRoutines.length === 0 ? (
          <div className="rounded-2xl bg-[#F7F6FF] border border-dashed border-[#D3CCF8] p-5 text-center space-y-1.5">
            <div className="text-sm font-extrabold text-[#1A1B2E]">No repeating timetable yet</div>
            <p className="text-xs text-[#52546E]">
              Tap a quick template above or add your own morning-to-night slots.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {sortedRoutines.map((slot) => {
              const meta = ROUTINE_CATEGORY_META[slot.category] ?? ROUTINE_CATEGORY_META.OTHER;
              const endMins = (slot.startMinutes + slot.durationMinutes) % 1440;
              return (
                <div
                  key={slot.id}
                  className={`rounded-2xl border p-3 flex items-center justify-between gap-2.5 transition ${
                    slot.isActive
                      ? 'bg-white border-[#E6E2F8]'
                      : 'bg-[#F8F8FC] border-[#ECEAF6] opacity-65'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <span
                      className="w-2.5 h-10 rounded-full shrink-0"
                      style={{ backgroundColor: meta.color }}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-extrabold text-[#1A1B2E] truncate">
                          {slot.title}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-semibold text-[#52546E] mt-0.5 tabular-nums">
                        <span className="inline-flex items-center gap-1 text-[#4332C8] font-bold">
                          <Clock className="w-3 h-3" />
                          {formatMinutesTo12h(slot.startMinutes)} - {formatMinutesTo12h(endMins)}
                        </span>
                        <span>· {formatDurationHuman(slot.durationMinutes)}</span>
                        <span>· {formatRepeatDaysLabel(slot.daysOfWeek)}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={!isOnline}
                      onClick={() =>
                        onUpdateRoutine(slot.id, { alarmEnabled: !slot.alarmEnabled })
                      }
                      aria-label={
                        slot.alarmEnabled
                          ? `Mute alarm for ${slot.title}`
                          : `Enable alarm for ${slot.title}`
                      }
                      className={`w-8 h-8 rounded-xl flex items-center justify-center transition ${
                        slot.alarmEnabled
                          ? 'bg-[#FFF5DC] text-[#B86E14]'
                          : 'bg-[#F4F3FA] text-[#8E90AA]'
                      }`}
                    >
                      {slot.alarmEnabled ? (
                        <Bell className="w-3.5 h-3.5" />
                      ) : (
                        <BellOff className="w-3.5 h-3.5" />
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={!isOnline}
                      onClick={() => onDeleteRoutine(slot.id)}
                      aria-label={`Delete ${slot.title}`}
                      className="w-8 h-8 rounded-xl bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#C63636] flex items-center justify-center transition"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </BottomSheet>
  );
};
