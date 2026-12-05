import React, { useMemo, useState } from 'react';
import { Award, Check, Flame, Plus, Sparkles, Trash2 } from 'lucide-react';
import type { Habit, HabitCategory, HabitLog } from '../../domain/types';
import {
  HABIT_CATEGORY_META,
  computeHabitStreak,
  isHabitScheduledOnDate,
} from '../../domain/habitEngine';
import { dateKeyToDayStartMs } from '../../domain/scheduler';
import { BottomSheet } from '../primitives/BottomSheet';

interface HabitsProSheetProps {
  open: boolean;
  onClose: () => void;
  todayKey: string;
  habits: Habit[];
  habitLogs: HabitLog[];
  isOnline: boolean;
  onCreateHabit: (payload: {
    title: string;
    category: HabitCategory;
    daysOfWeek: number[];
    targetPerDay: number;
  }) => Promise<void>;
  onToggleHabitToday: (habitId: string, nextDone: boolean, dateKey?: string) => Promise<void>;
  onDeleteHabit: (habitId: string) => Promise<void>;
}

const CATEGORIES: HabitCategory[] = ['HEALTH', 'FOCUS', 'FITNESS', 'MINDFUL', 'CREATIVE', 'OTHER'];

type FrequencyPreset = 'DAILY' | 'WEEKDAYS' | 'THREE_X';
const FREQUENCY_PRESETS: Array<{ id: FrequencyPreset; label: string; days: number[] }> = [
  { id: 'DAILY', label: 'Every day', days: [0, 1, 2, 3, 4, 5, 6] },
  { id: 'WEEKDAYS', label: 'Weekdays', days: [1, 2, 3, 4, 5] },
  { id: 'THREE_X', label: '3x / week', days: [1, 3, 5] },
];

const STARTER_HABITS: Array<{
  title: string;
  category: HabitCategory;
  daysOfWeek: number[];
}> = [
  { title: 'Drink 2L water', category: 'HEALTH', daysOfWeek: [0, 1, 2, 3, 4, 5, 6] },
  { title: 'Workout 30m', category: 'FITNESS', daysOfWeek: [1, 2, 3, 4, 5, 6] },
  { title: 'Read 20 pages', category: 'FOCUS', daysOfWeek: [0, 1, 2, 3, 4, 5, 6] },
  { title: 'No phone before bed', category: 'MINDFUL', daysOfWeek: [0, 1, 2, 3, 4, 5, 6] },
  { title: 'Journal 5 minutes', category: 'CREATIVE', daysOfWeek: [0, 1, 2, 3, 4, 5, 6] },
];

const SHORT_WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

function getShortDayLetter(dateKey: string): string {
  const dow = new Date(dateKeyToDayStartMs(dateKey)).getDay();
  return SHORT_WEEKDAYS[dow] ?? 'D';
}

export const HabitsProSheet: React.FC<HabitsProSheetProps> = ({
  open,
  onClose,
  todayKey,
  habits,
  habitLogs,
  isOnline,
  onCreateHabit,
  onToggleHabitToday,
  onDeleteHabit,
}) => {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<HabitCategory>('HEALTH');
  const [frequency, setFrequency] = useState<FrequencyPreset>('DAILY');
  const [saving, setSaving] = useState(false);

  const activeHabits = useMemo(() => habits.filter((h) => h.isActive), [habits]);

  const habitStats = useMemo(
    () => activeHabits.map((h) => computeHabitStreak(h, habitLogs, todayKey)),
    [activeHabits, habitLogs, todayKey]
  );

  const summary = useMemo(() => {
    const dueToday = habitStats.filter((s) => isHabitScheduledOnDate(s.habit, todayKey));
    const doneToday = dueToday.filter((s) => s.completedToday).length;
    const totalDue = dueToday.length;
    const todayPct = totalDue === 0 ? 0 : Math.round((doneToday / totalDue) * 100);
    const bestActiveStreak = habitStats.reduce((m, s) => Math.max(m, s.currentStreak), 0);
    const avg7d =
      habitStats.length === 0
        ? 0
        : Math.round(
            habitStats.reduce((sum, s) => sum + s.completionRate7d, 0) / habitStats.length
          );
    return { doneToday, totalDue, todayPct, bestActiveStreak, avg7d };
  }, [habitStats, todayKey]);

  const existingTitleSet = useMemo(
    () => new Set(activeHabits.map((h) => h.title.trim().toLowerCase())),
    [activeHabits]
  );

  const availableStarters = useMemo(
    () => STARTER_HABITS.filter((s) => !existingTitleSet.has(s.title.toLowerCase())),
    [existingTitleSet]
  );

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = title.trim();
    if (!clean || !isOnline || saving) return;
    const preset = FREQUENCY_PRESETS.find((p) => p.id === frequency) ?? FREQUENCY_PRESETS[0];
    setSaving(true);
    try {
      await onCreateHabit({
        title: clean,
        category,
        daysOfWeek: preset.days,
        targetPerDay: 1,
      });
      setTitle('');
    } finally {
      setSaving(false);
    }
  };

  const handleAddStarter = async (starter: (typeof STARTER_HABITS)[number]) => {
    if (!isOnline || saving) return;
    setSaving(true);
    try {
      await onCreateHabit({
        title: starter.title,
        category: starter.category,
        daysOfWeek: starter.daysOfWeek,
        targetPerDay: 1,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Daily Habits & Streaks"
      subtitle="Tap today or any of the last 7 days to build effortless consistency."
      badgeText="Pro"
      maxWidthClass="lg:max-w-[680px]"
    >
      <div className="space-y-4">
        {/* Top Consistency Overview Card */}
        {activeHabits.length > 0 && (
          <div
            data-testid="habits-summary-card"
            className="rounded-2xl bg-linear-to-br from-[#4734CE] via-[#5B4BE7] to-[#7460F5] text-white p-4 space-y-3 shadow-sm"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-[11px] font-bold text-[#FFE49B]">Today&apos;s habits</div>
                <div className="text-lg font-extrabold tabular-nums mt-0.5">
                  {summary.doneToday} of {summary.totalDue} done
                </div>
              </div>
              <div className="flex items-center gap-3 text-right">
                <div>
                  <div className="text-[10px] font-semibold text-white/75">Top streak</div>
                  <div className="text-sm font-extrabold text-[#FBC94A] inline-flex items-center gap-1 tabular-nums">
                    <Flame className="w-3.5 h-3.5 fill-current" />
                    <span>{summary.bestActiveStreak}d</span>
                  </div>
                </div>
                <div className="h-7 w-px bg-white/20" />
                <div>
                  <div className="text-[10px] font-semibold text-white/75">7-day avg</div>
                  <div className="text-sm font-extrabold text-white tabular-nums">
                    {summary.avg7d}%
                  </div>
                </div>
              </div>
            </div>

            <div className="h-2 rounded-full bg-white/20 overflow-hidden">
              <div
                className="h-full rounded-full bg-[#FBC94A] transition-all duration-300"
                style={{ width: `${summary.todayPct}%` }}
              />
            </div>
          </div>
        )}

        {/* Quick Add Habit Form */}
        <form onSubmit={(e) => void handleAdd(e)} className="space-y-2.5">
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              disabled={!isOnline}
              placeholder="e.g., Drink 2L water, Read 20 pages"
              aria-label="New habit name"
              className="flex-1 min-w-0 min-h-[44px] rounded-xl bg-[#F7F6FF] border border-[#E4DFF8] focus:border-[#5B4BE7] focus:bg-white px-3.5 text-sm font-semibold text-[#1A1B2E] outline-none"
            />
            <button
              type="submit"
              disabled={!isOnline || saving || !title.trim()}
              className="min-h-[44px] px-4 rounded-xl bg-[#FBC94A] hover:bg-[#F5BE32] disabled:opacity-45 text-[#1A1B2E] border-b-2 border-[#D49D1F] text-xs font-extrabold inline-flex items-center gap-1 shrink-0 cursor-pointer transition"
            >
              <Plus className="w-4 h-4" />
              <span>Add</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1">
              {CATEGORIES.map((cat) => {
                const meta = HABIT_CATEGORY_META[cat];
                const active = category === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`min-h-[28px] px-2.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                      active
                        ? 'bg-[#5B4BE7] text-white'
                        : 'bg-[#F4F3FB] text-[#52546E] hover:bg-[#EAE7FA]'
                    }`}
                  >
                    {meta.label}
                  </button>
                );
              })}
            </div>

            <div className="inline-flex items-center rounded-lg bg-[#F4F3FB] p-0.5">
              {FREQUENCY_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setFrequency(preset.id)}
                  className={`px-2 py-1 rounded-md text-[10px] font-extrabold transition cursor-pointer ${
                    frequency === preset.id
                      ? 'bg-white text-[#4332C8] shadow-2xs'
                      : 'text-[#6A6C89]'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>
        </form>

        {/* Active Habits List with Interactive 7-Day Check-In Grid */}
        {habitStats.length === 0 ? (
          <div className="rounded-2xl bg-[#FAF9FF] border border-[#EAE7F8] p-5 text-center space-y-3">
            <div className="space-y-1">
              <div className="text-sm font-extrabold text-[#1A1B2E]">Start your habit stack</div>
              <p className="text-xs text-[#6A6C89]">
                Pick a starter habit below or add your own to track daily streaks and 7-day consistency.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              {STARTER_HABITS.map((starter) => (
                <button
                  key={starter.title}
                  type="button"
                  disabled={!isOnline || saving}
                  onClick={() => void handleAddStarter(starter)}
                  className="min-h-[34px] px-3 rounded-xl bg-white hover:bg-[#ECE9FF] border border-[#DED8FA] text-xs font-bold text-[#4332C8] inline-flex items-center gap-1.5 transition cursor-pointer"
                >
                  <Sparkles className="w-3 h-3 text-[#F5B526]" />
                  <span>{starter.title}</span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-2.5">
            {habitStats.map((stat) => {
              const { habit, completedToday, currentStreak, bestStreak, last7Days, completionRate7d } =
                stat;
              const dueToday = isHabitScheduledOnDate(habit, todayKey);
              const meta = HABIT_CATEGORY_META[habit.category];

              return (
                <div
                  key={habit.id}
                  data-testid="habit-tracker-row"
                  className="rounded-2xl border border-[#EAE7F8] bg-white p-3.5 space-y-3 shadow-2xs"
                >
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      disabled={!isOnline}
                      aria-label={`${completedToday ? 'Uncheck' : 'Complete'} ${habit.title} today`}
                      onClick={() => void onToggleHabitToday(habit.id, !completedToday, todayKey)}
                      className={`w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0 transition cursor-pointer ${
                        completedToday
                          ? 'bg-[#1E7A4F] border-[#1E7A4F] text-white'
                          : 'border-[#CBC6EE] hover:border-[#5B4BE7] bg-white'
                      }`}
                    >
                      {completedToday && <Check className="w-3.5 h-3.5" strokeWidth={3} />}
                    </button>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`text-sm font-extrabold truncate ${
                            completedToday ? 'line-through text-[#8D8FA7]' : 'text-[#1A1B2E]'
                          }`}
                        >
                          {habit.title}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-semibold text-[#6A6C89] mt-0.5 tabular-nums">
                        <span style={{ color: meta.text }} className="font-bold">
                          {meta.label}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-0.5 text-[#B86E14] font-extrabold">
                          <Flame className="w-3 h-3" />
                          {currentStreak}d
                        </span>
                        {bestStreak > currentStreak && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-0.5 text-[#5B4BE7]">
                              <Award className="w-3 h-3" />
                              Best {bestStreak}d
                            </span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span>{completionRate7d}% (7d)</span>
                        {!dueToday && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>Rest day</span>
                          </>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={!isOnline}
                      aria-label={`Delete habit ${habit.title}`}
                      onClick={() => void onDeleteHabit(habit.id)}
                      className="w-7 h-7 rounded-full text-[#9A9BB5] hover:text-[#C63636] hover:bg-[#FDECEC] flex items-center justify-center shrink-0 transition cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Interactive 7-Day Rolling Check-In Strip */}
                  <div className="grid grid-cols-7 gap-1 pt-1 border-t border-[#F4F2FC]">
                    {last7Days.map((day) => {
                      const isToday = day.dateKey === todayKey;
                      const letter = getShortDayLetter(day.dateKey);
                      return (
                        <button
                          key={day.dateKey}
                          type="button"
                          disabled={!isOnline}
                          aria-label={`${habit.title} on ${day.dateKey}: ${day.done ? 'completed' : 'not completed'}`}
                          aria-pressed={day.done}
                          onClick={() => void onToggleHabitToday(habit.id, !day.done, day.dateKey)}
                          className="flex flex-col items-center gap-1 py-0.5 rounded-lg hover:bg-[#F7F6FF] transition cursor-pointer"
                        >
                          <span
                            className={`text-[10px] font-bold ${
                              isToday ? 'text-[#5B4BE7]' : 'text-[#8E90AA]'
                            }`}
                          >
                            {letter}
                          </span>
                          <span
                            className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-extrabold transition ${
                              day.done
                                ? 'bg-[#5B4BE7] text-white shadow-2xs'
                                : isToday
                                  ? 'bg-[#FFF5D6] border-2 border-[#FBC94A] text-[#9E5B08]'
                                  : day.scheduled
                                    ? 'bg-[#F4F3FB] border border-[#E2DDF8] text-transparent'
                                    : 'bg-[#FAFAFD] border border-dashed border-[#E8E6F5] text-transparent'
                            }`}
                          >
                            {day.done ? <Check className="w-3 h-3" strokeWidth={3} /> : '·'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}

            {availableStarters.length > 0 && (
              <div className="pt-1 flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#8E90AA] mr-1">
                  Quick add:
                </span>
                {availableStarters.slice(0, 3).map((starter) => (
                  <button
                    key={starter.title}
                    type="button"
                    disabled={!isOnline || saving}
                    onClick={() => void handleAddStarter(starter)}
                    className="min-h-[28px] px-2.5 rounded-lg bg-[#F7F6FF] hover:bg-[#ECE9FF] border border-[#E5E0FA] text-[11px] font-bold text-[#4332C8] inline-flex items-center gap-1 transition cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>{starter.title}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </BottomSheet>
  );
};
