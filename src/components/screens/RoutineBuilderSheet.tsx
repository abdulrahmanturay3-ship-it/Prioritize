import React, { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  BellOff,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  ListChecks,
  Pencil,
  Plus,
  Repeat,
  RotateCcw,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type {
  FocusSessionRecord,
  Habit,
  HabitLog,
  RoutineCategory,
  RoutineDayOverride,
  RoutineSlot,
} from '../../domain/types';
import type {
  ExecutionLearningSummary,
  TaskFeedbackEntry,
} from '../../domain/executionLearning';
import {
  analyzeRoutineDifficultyAndPrepSteps,
  mergePrepSteps,
} from '../../domain/routinePrepSteps';
import {
  LIFE_TIMETABLE_PRESETS,
  ROUTINE_CATEGORY_META,
  SHORT_DAY_NAMES,
  formatRepeatDaysLabel,
  type LifeTimetablePreset,
} from '../../domain/routineEngine';
import {
  detectLearnedRoutineSuggestions,
  type LearnedRoutineSuggestion,
} from '../../domain/patternLearning';
import {
  formatMinutesTo12h,
  formatMinutesToHHMM,
  parseHHMMToMinutes,
} from '../../domain/blueprint';
import { formatDurationHuman, formatLocalDateKey } from '../../domain/scheduler';
import { BottomSheet } from '../primitives/BottomSheet';

export interface RoutineBuilderContentProps {
  routines: RoutineSlot[];
  isOnline: boolean;
  feedbackEntries: TaskFeedbackEntry[];
  learningSummary: ExecutionLearningSummary;
  habits?: Habit[];
  habitLogs?: HabitLog[];
  focusSessions?: FocusSessionRecord[];
  wakeMinutes?: number;
  todayKey?: string;
  embedded?: boolean;
  onCreateRoutine: (slot: Omit<RoutineSlot, 'id'>) => Promise<void>;
  onUpdateRoutine: (id: string, updates: Partial<Omit<RoutineSlot, 'id'>>) => Promise<void>;
  onDeleteRoutine: (id: string) => Promise<void>;
  onApplyPreset: (presetId: LifeTimetablePreset['id']) => Promise<void>;
}

interface RoutineBuilderSheetProps extends RoutineBuilderContentProps {
  open: boolean;
  onClose: () => void;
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

export const RoutineBuilderContent: React.FC<RoutineBuilderContentProps> = ({
  routines,
  isOnline,
  feedbackEntries,
  learningSummary,
  habits = [],
  habitLogs = [],
  focusSessions = [],
  wakeMinutes = 450,
  todayKey,
  embedded = false,
  onCreateRoutine,
  onUpdateRoutine,
  onDeleteRoutine,
  onApplyPreset,
}) => {
  const [showAddForm, setShowAddForm] = useState(false);
  const [dismissedSuggestionIds, setDismissedSuggestionIds] = useState<string[]>([]);
  const [editingRoutineId, setEditingRoutineId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<RoutineCategory>('DEEP_WORK');
  const [startTime, setStartTime] = useState('08:00');
  const [durationMinutes, setDurationMinutes] = useState(60);
  const [daysOfWeek, setDaysOfWeek] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]);
  const [dayOverridesDraft, setDayOverridesDraft] = useState<Record<number, RoutineDayOverride>>({});
  const [showPerDayTimes, setShowPerDayTimes] = useState(false);
  const [alarmEnabled, setAlarmEnabled] = useState(true);
  const [prepSteps, setPrepSteps] = useState<string[]>([]);
  const [customPrepInput, setCustomPrepInput] = useState('');
  const [userEditedPrepSteps, setUserEditedPrepSteps] = useState(false);
  const [expandedRoutineId, setExpandedRoutineId] = useState<string | null>(null);
  const [inlinePrepDrafts, setInlinePrepDrafts] = useState<Record<string, string>>({});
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

  const effectiveTodayKey = todayKey || formatLocalDateKey(Date.now());

  const learnedSuggestions = useMemo(
    () =>
      detectLearnedRoutineSuggestions({
        habits,
        habitLogs,
        focusSessions,
        existingRoutines: routines,
        wakeMinutes,
        todayKey: effectiveTodayKey,
      }).filter((s) => !dismissedSuggestionIds.includes(s.id)),
    [habits, habitLogs, focusSessions, routines, wakeMinutes, effectiveTodayKey, dismissedSuggestionIds]
  );

  const handleLockLearnedRoutine = async (suggestion: LearnedRoutineSuggestion) => {
    if (!isOnline || saving) return;
    setSaving(true);
    try {
      await onCreateRoutine({
        title: suggestion.title,
        kind: suggestion.kind,
        category: suggestion.category,
        startMinutes: suggestion.startMinutes,
        durationMinutes: suggestion.durationMinutes,
        daysOfWeek: suggestion.daysOfWeek,
        alarmEnabled: suggestion.kind === 'TASK',
        warnBeforeMinutes: 5,
        isActive: true,
        sortOrder: routines.length,
      });
      setDismissedSuggestionIds((prev) => [...prev, suggestion.id]);
    } finally {
      setSaving(false);
    }
  };

  // Live execution-learning analysis for the new routine being drafted
  const draftAnalysis = useMemo(() => {
    const startMins = parseHHMMToMinutes(startTime);
    return analyzeRoutineDifficultyAndPrepSteps(
      {
        title: title.trim() || ROUTINE_CATEGORY_META[category].label,
        category,
        durationMinutes,
        startMinutes: startMins,
      },
      feedbackEntries,
      learningSummary
    );
  }, [title, category, durationMinutes, startTime, feedbackEntries, learningSummary]);

  // Auto-populate prep-steps for high-difficulty routines unless the user explicitly edited them
  useEffect(() => {
    if (!showAddForm || userEditedPrepSteps) return;
    if (draftAnalysis.shouldAutoPopulate) {
      setPrepSteps(draftAnalysis.suggestedSteps.map((s) => s.title));
    } else {
      setPrepSteps([]);
    }
  }, [showAddForm, userEditedPrepSteps, draftAnalysis]);

  // Pre-compute analysis for each saved routine in the list
  const routineAnalyses = useMemo(() => {
    const map = new Map<string, ReturnType<typeof analyzeRoutineDifficultyAndPrepSteps>>();
    for (const slot of sortedRoutines) {
      map.set(
        slot.id,
        analyzeRoutineDifficultyAndPrepSteps(slot, feedbackEntries, learningSummary)
      );
    }
    return map;
  }, [sortedRoutines, feedbackEntries, learningSummary]);

  const highDifficultyWithoutPrep = useMemo(
    () =>
      sortedRoutines.filter((slot) => {
        const analysis = routineAnalyses.get(slot.id);
        return (
          slot.isActive &&
          analysis?.shouldAutoPopulate &&
          (!slot.prepSteps || slot.prepSteps.length === 0)
        );
      }),
    [sortedRoutines, routineAnalyses]
  );

  const remainingDraftSuggestions = useMemo(() => {
    const existing = new Set(prepSteps.map((s) => s.trim().toLowerCase()));
    return draftAnalysis.suggestedSteps.filter(
      (s) => !existing.has(s.title.trim().toLowerCase())
    );
  }, [draftAnalysis.suggestedSteps, prepSteps]);

  const resetAddForm = () => {
    setEditingRoutineId(null);
    setTitle('');
    setCategory('DEEP_WORK');
    setStartTime('08:00');
    setDurationMinutes(60);
    setDaysOfWeek([0, 1, 2, 3, 4, 5, 6]);
    setDayOverridesDraft({});
    setShowPerDayTimes(false);
    setAlarmEnabled(true);
    setPrepSteps([]);
    setCustomPrepInput('');
    setUserEditedPrepSteps(false);
    setError(null);
  };

  const openEditRoutine = (slot: RoutineSlot) => {
    setEditingRoutineId(slot.id);
    setTitle(slot.title);
    setCategory(slot.category);
    setStartTime(formatMinutesToHHMM(slot.startMinutes));
    setDurationMinutes(slot.durationMinutes);
    setDaysOfWeek([...slot.daysOfWeek]);
    const existingOverrides = slot.dayOverrides ? { ...slot.dayOverrides } : {};
    setDayOverridesDraft(existingOverrides);
    setShowPerDayTimes(Object.keys(existingOverrides).length > 0);
    setAlarmEnabled(slot.alarmEnabled);
    setPrepSteps(slot.prepSteps ? [...slot.prepSteps] : []);
    setCustomPrepInput('');
    setUserEditedPrepSteps(true);
    setError(null);
    setShowAddForm(true);
  };

  const toggleDay = (d: number) => {
    setDaysOfWeek((prev) => {
      if (prev.includes(d)) {
        if (prev.length <= 1) return prev;
        setDayOverridesDraft((ov) => {
          if (!ov[d]) return ov;
          const next = { ...ov };
          delete next[d];
          return next;
        });
        return prev.filter((x) => x !== d);
      }
      return [...prev, d].sort((a, b) => a - b);
    });
  };

  const handleSetDayCustomTime = (day: number, hhmm: string) => {
    const mins = parseHHMMToMinutes(hhmm);
    const defaultMins = parseHHMMToMinutes(startTime);
    setDayOverridesDraft((prev) => {
      const next = { ...prev };
      if (mins === defaultMins) {
        delete next[day];
      } else {
        next[day] = { startMinutes: mins };
      }
      return next;
    });
  };

  const handleAddDraftPrepStep = (stepTitle?: string) => {
    const candidate = (stepTitle ?? customPrepInput).trim();
    if (!candidate) return;
    setUserEditedPrepSteps(true);
    setPrepSteps((prev) => mergePrepSteps(prev, [candidate]));
    if (!stepTitle) setCustomPrepInput('');
  };

  const handleRemoveDraftPrepStep = (stepTitle: string) => {
    setUserEditedPrepSteps(true);
    setPrepSteps((prev) => prev.filter((s) => s !== stepTitle));
  };

  const handleApplyAllDraftSuggestions = () => {
    setUserEditedPrepSteps(true);
    setPrepSteps((prev) =>
      mergePrepSteps(
        prev,
        draftAnalysis.suggestedSteps.map((s) => s.title)
      )
    );
  };

  const handleAutoPopulateAllHighDifficulty = async () => {
    if (highDifficultyWithoutPrep.length === 0) return;
    setSaving(true);
    try {
      for (const slot of highDifficultyWithoutPrep) {
        const analysis = routineAnalyses.get(slot.id);
        if (!analysis) continue;
        await onUpdateRoutine(slot.id, {
          prepSteps: analysis.suggestedSteps.map((s) => s.title),
        });
      }
    } finally {
      setSaving(false);
    }
  };

  const handleAddInlinePrepStep = async (slot: RoutineSlot, stepTitle: string) => {
    const cleaned = stepTitle.trim();
    if (!cleaned) return;
    const nextSteps = mergePrepSteps(slot.prepSteps ?? [], [cleaned]);
    await onUpdateRoutine(slot.id, { prepSteps: nextSteps });
    setInlinePrepDrafts((prev) => ({ ...prev, [slot.id]: '' }));
  };

  const handleRemoveInlinePrepStep = async (slot: RoutineSlot, stepTitle: string) => {
    const nextSteps = (slot.prepSteps ?? []).filter((s) => s !== stepTitle);
    await onUpdateRoutine(slot.id, { prepSteps: nextSteps });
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
      const cleanedPrep = mergePrepSteps([], prepSteps);
      const baseStartMinutes = parseHHMMToMinutes(startTime);
      const cleanedOverrides: Record<number, RoutineDayOverride> = {};
      for (const d of daysOfWeek) {
        const ov = dayOverridesDraft[d];
        if (ov && ov.startMinutes !== baseStartMinutes) {
          cleanedOverrides[d] = { startMinutes: ov.startMinutes };
        }
      }
      const nextDayOverrides =
        Object.keys(cleanedOverrides).length > 0 ? cleanedOverrides : undefined;

      if (editingRoutineId) {
        await onUpdateRoutine(editingRoutineId, {
          title: title.trim(),
          kind: meta.defaultKind,
          category,
          startMinutes: baseStartMinutes,
          durationMinutes,
          daysOfWeek,
          dayOverrides: nextDayOverrides,
          alarmEnabled,
          prepSteps: cleanedPrep,
        });
      } else {
        await onCreateRoutine({
          title: title.trim(),
          kind: meta.defaultKind,
          category,
          startMinutes: baseStartMinutes,
          durationMinutes,
          daysOfWeek,
          dayOverrides: nextDayOverrides,
          alarmEnabled,
          warnBeforeMinutes: 5,
          isActive: true,
          sortOrder: routines.length,
          prepSteps: cleanedPrep.length > 0 ? cleanedPrep : undefined,
        });
      }
      resetAddForm();
      setShowAddForm(false);
    } catch (err) {
      setError((err as Error).message || 'Could not save routine slot.');
    } finally {
      setSaving(false);
    }
  };

  const actionBar = showAddForm ? (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={() => {
          setShowAddForm(false);
          resetAddForm();
        }}
        className="min-h-[44px] px-4 rounded-2xl bg-[#F4F2FF] text-[#52546E] text-xs font-extrabold transition cursor-pointer"
      >
        Cancel
      </button>
      <button
        type="submit"
        form="add-routine-slot-form"
        disabled={saving || !isOnline}
        className="flex-1 min-h-[44px] rounded-2xl bg-[#FBC94A] hover:bg-[#F5BE32] disabled:opacity-50 text-[#1A1B2E] text-sm font-extrabold border-b-[3px] border-[#D49D1F] transition cursor-pointer"
      >
        {saving ? 'Saving...' : editingRoutineId ? 'Save Changes' : 'Save to Timetable'}
      </button>
    </div>
  ) : (
    <button
      type="button"
      disabled={!isOnline}
      onClick={() => {
        resetAddForm();
        setShowAddForm(true);
      }}
      className="w-full min-h-[44px] rounded-2xl bg-[#FBC94A] hover:bg-[#F5BE32] active:scale-[0.98] disabled:opacity-50 text-[#1A1B2E] text-sm font-extrabold border-b-[3px] border-[#D49D1F] inline-flex items-center justify-center gap-2 transition cursor-pointer"
    >
      <Plus className="w-4 h-4" strokeWidth={2.5} />
      <span>Add Repeating Slot</span>
    </button>
  );

  return (
      <div className="space-y-4">
        {/* Learned Routines from Charlie Blue */}
        {learnedSuggestions.length > 0 && (
          <div
            data-testid="learned-routines-panel"
            className="rounded-2xl bg-linear-to-br from-[#EEF6FF] via-[#F5F3FF] to-[#FFF9EB] border-2 border-[#C8D8FF] p-3.5 space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#1E3A8A]">
                <Sparkles className="w-3.5 h-3.5 text-[#5B4BE7]" />
                <span>Charlie noticed a pattern</span>
              </div>
              <span className="text-[10px] font-extrabold text-[#4332C8] bg-white px-2 py-0.5 rounded-full border border-[#DCD6FA]">
                1-tap lock
              </span>
            </div>

            <div className="space-y-2">
              {learnedSuggestions.map((s) => (
                <div
                  key={s.id}
                  data-testid="learned-routine-card"
                  className="rounded-xl bg-white border border-[#E2DCFB] p-3 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-[#1A1B2E]">{s.title}</div>
                      <p className="text-[11px] text-[#52546E] mt-0.5 leading-snug">{s.reason}</p>
                    </div>
                    <span className="text-[10px] font-bold text-[#1E7A4F] bg-[#E6F6EE] px-2 py-0.5 rounded-full shrink-0 whitespace-nowrap">
                      {s.confidenceLabel}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={!isOnline || saving}
                      data-testid={`lock-learned-routine-${s.id}`}
                      onClick={() => void handleLockLearnedRoutine(s)}
                      className="min-h-[34px] px-3 rounded-xl bg-[#5B4BE7] hover:bg-[#4938D6] disabled:opacity-50 text-white text-[11px] font-extrabold inline-flex items-center gap-1 transition cursor-pointer"
                    >
                      <Repeat className="w-3 h-3" />
                      <span>Lock as Daily Routine</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDismissedSuggestionIds((prev) => [...prev, s.id])}
                      className="min-h-[34px] px-2.5 rounded-xl text-[11px] font-bold text-[#6A6C89] hover:text-[#1A1B2E] transition cursor-pointer"
                    >
                      Not now
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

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
            Set your workouts, deep work, meals, personal practice, and wind-down once. High-difficulty
            slots automatically get tailored prep-steps from your past check-ins.
          </p>

          {learningSummary.totalCheckIns > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#E6E0FA]">
              <span className="text-[11px] font-semibold text-[#4332C8] tabular-nums">
                Learning from {learningSummary.totalCheckIns}{' '}
                {learningSummary.totalCheckIns === 1 ? 'check-in' : 'check-ins'}
                {learningSummary.topDifficultyLabel
                  ? ` · Top friction: ${learningSummary.topDifficultyLabel}`
                  : ''}
              </span>
              {highDifficultyWithoutPrep.length > 0 && (
                <button
                  type="button"
                  disabled={!isOnline || saving}
                  onClick={() => void handleAutoPopulateAllHighDifficulty()}
                  className="text-[11px] font-extrabold text-[#5B4BE7] hover:text-[#4332C8] underline underline-offset-2 cursor-pointer disabled:opacity-50"
                >
                  Auto-fill {highDifficultyWithoutPrep.length} high-difficulty{' '}
                  {highDifficultyWithoutPrep.length === 1 ? 'slot' : 'slots'}
                </button>
              )}
            </div>
          )}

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
                  className="min-h-[34px] px-3 py-1.5 rounded-full bg-white hover:bg-[#ECE9FF] border border-[#DDD7FB] text-[11px] font-extrabold text-[#4332C8] inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition cursor-pointer"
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
            <div className="text-xs font-extrabold text-[#4332C8]">
              {editingRoutineId ? 'Edit Timetable Slot' : 'New Daily Timetable Slot'}
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-xl bg-[#FDECEC] border border-[#F5C6C6] px-3 py-2 text-xs font-bold text-[#C63636]"
              >
                {error}
              </div>
            )}

            <div>
              <label
                htmlFor="routine-title"
                className="block text-[11px] font-bold text-[#52546E] mb-1"
              >
                Activity name
              </label>
              <input
                id="routine-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Morning Workout or Deep Work Sprint"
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
                      className={`min-h-[32px] px-2.5 py-1 rounded-full text-[11px] font-extrabold inline-flex items-center gap-1.5 transition border cursor-pointer ${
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
                <label
                  htmlFor="routine-start-time"
                  className="block text-[11px] font-bold text-[#52546E] mb-1"
                >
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
                <label
                  htmlFor="routine-duration"
                  className="block text-[11px] font-bold text-[#52546E] mb-1"
                >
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
                    className="text-[10px] font-extrabold text-[#5B4BE7] px-2 py-0.5 rounded-full bg-[#ECE9FF] cursor-pointer"
                  >
                    Every day
                  </button>
                  <button
                    type="button"
                    onClick={() => setDaysOfWeek([1, 2, 3, 4, 5])}
                    className="text-[10px] font-extrabold text-[#52546E] px-2 py-0.5 rounded-full bg-white border border-[#E4DFF8] cursor-pointer"
                  >
                    Weekdays
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-7 gap-1">
                {DAY_BUTTONS.map((d) => {
                  const active = daysOfWeek.includes(d.day);
                  const hasCustomTime = Boolean(dayOverridesDraft[d.day]);
                  return (
                    <button
                      key={d.day}
                      type="button"
                      aria-label={d.label}
                      aria-pressed={active}
                      onClick={() => toggleDay(d.day)}
                      className={`relative h-8 rounded-xl text-[11px] font-extrabold transition cursor-pointer ${
                        active
                          ? 'bg-[#5B4BE7] text-white'
                          : 'bg-white border border-[#E4DFF8] text-[#767894]'
                      }`}
                    >
                      {d.short}
                      {active && hasCustomTime && (
                        <span
                          aria-hidden="true"
                          className="absolute bottom-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-[#FBC94A]"
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Per-day custom time overrides */}
              {daysOfWeek.length > 1 && (
                <div className="pt-1">
                  <button
                    type="button"
                    data-testid="toggle-per-day-times-btn"
                    onClick={() => setShowPerDayTimes((v) => !v)}
                    className="w-full min-h-[34px] px-3 rounded-xl bg-white border border-[#E4DFF8] hover:border-[#5B4BE7] flex items-center justify-between text-[11px] font-extrabold text-[#4332C8] transition cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5" />
                      <span>
                        Different times on specific days
                        {Object.keys(dayOverridesDraft).length > 0
                          ? ` (${Object.keys(dayOverridesDraft).length} custom)`
                          : ''}
                      </span>
                    </span>
                    {showPerDayTimes ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </button>

                  {showPerDayTimes && (
                    <div
                      data-testid="per-day-times-panel"
                      className="mt-2 rounded-xl bg-white border border-[#E4DFF8] p-2.5 space-y-2"
                    >
                      <p className="text-[11px] text-[#52546E]">
                        Customize any day (e.g. Thursday at 5:00 PM or weekends in the morning).
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {DAY_BUTTONS.filter((d) => daysOfWeek.includes(d.day)).map((d) => {
                          const ov = dayOverridesDraft[d.day];
                          const effectiveHHMM = ov
                            ? formatMinutesToHHMM(ov.startMinutes)
                            : startTime;
                          const isCustom = Boolean(ov);
                          return (
                            <div
                              key={d.day}
                              className={`flex items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 border ${
                                isCustom
                                  ? 'bg-[#F4F1FF] border-[#CFC6FA]'
                                  : 'bg-[#FAF9FF] border-[#ECE9FA]'
                              }`}
                            >
                              <div className="min-w-0">
                                <span className="text-xs font-extrabold text-[#1A1B2E]">
                                  {d.label}
                                </span>
                                {isCustom && (
                                  <button
                                    type="button"
                                    onClick={() => handleSetDayCustomTime(d.day, startTime)}
                                    className="ml-1.5 text-[10px] font-bold text-[#5B4BE7] hover:underline cursor-pointer"
                                  >
                                    Reset
                                  </button>
                                )}
                              </div>
                              <input
                                type="time"
                                aria-label={`${d.label} start time`}
                                value={effectiveHHMM}
                                onChange={(e) =>
                                  e.target.value && handleSetDayCustomTime(d.day, e.target.value)
                                }
                                className="rounded-lg bg-white border border-[#DED9FA] px-2 py-1 text-[11px] font-extrabold text-[#1A1B2E] tabular-nums"
                              />
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Smart Execution-Learning Prep-Steps Section */}
            <div className="rounded-xl bg-white border border-[#E4DFF8] p-3 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#1A1B2E]">
                    <ListChecks className="w-3.5 h-3.5 text-[#5B4BE7] shrink-0" />
                    <span>Prep-Steps &amp; Subtasks</span>
                  </div>
                  <div className="text-[11px] font-semibold mt-0.5 text-[#52546E]">
                    {draftAnalysis.difficultyLevel === 'HIGH' ? (
                      <span className="text-[#B86E14] font-bold">
                        High-difficulty routine · Auto-populated from your check-ins
                      </span>
                    ) : draftAnalysis.difficultyLevel === 'MODERATE' ? (
                      <span>Moderate effort · Tap any suggested step below to include it</span>
                    ) : (
                      <span>Low friction · Optional prep checklist for Focus mode</span>
                    )}
                  </div>
                </div>
                {userEditedPrepSteps && draftAnalysis.suggestedSteps.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setUserEditedPrepSteps(false);
                      setPrepSteps(draftAnalysis.suggestedSteps.map((s) => s.title));
                    }}
                    className="text-[11px] font-bold text-[#5B4BE7] hover:text-[#4332C8] inline-flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reset</span>
                  </button>
                )}
              </div>

              {draftAnalysis.reasons.length > 0 && (
                <p className="text-[11px] text-[#52546E] leading-relaxed bg-[#F7F6FF] rounded-lg px-2.5 py-1.5 border border-[#ECE9FF]">
                  {draftAnalysis.reasons.join(' · ')}
                </p>
              )}

              {/* Active prep-steps that will be saved onto the routine */}
              {prepSteps.length > 0 && (
                <ul className="space-y-1.5" aria-label="Selected routine prep-steps">
                  {prepSteps.map((step) => (
                    <li
                      key={step}
                      className="flex items-center justify-between gap-2 rounded-lg bg-[#FAF9FF] border border-[#E6E2F8] px-2.5 py-1.5"
                    >
                      <span className="inline-flex items-center gap-2 text-xs font-semibold text-[#1A1B2E] min-w-0">
                        <Check className="w-3.5 h-3.5 text-[#5B4BE7] shrink-0" />
                        <span className="truncate">{step}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemoveDraftPrepStep(step)}
                        aria-label={`Remove prep-step ${step}`}
                        className="w-6 h-6 rounded-lg text-[#767894] hover:text-[#C63636] hover:bg-[#FEF2F2] flex items-center justify-center shrink-0 transition cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              {/* Quick-add remaining suggested prep-steps */}
              {remainingDraftSuggestions.length > 0 && (
                <div className="space-y-1.5 pt-0.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#767894]">
                      Suggested from execution insights
                    </span>
                    <button
                      type="button"
                      onClick={handleApplyAllDraftSuggestions}
                      className="text-[11px] font-extrabold text-[#5B4BE7] hover:text-[#4332C8] cursor-pointer"
                    >
                      Add all ({remainingDraftSuggestions.length})
                    </button>
                  </div>
                  <div className="space-y-1">
                    {remainingDraftSuggestions.map((suggestion) => (
                      <button
                        key={suggestion.id}
                        type="button"
                        onClick={() => handleAddDraftPrepStep(suggestion.title)}
                        className="w-full text-left rounded-lg border border-dashed border-[#D3CCF8] hover:border-[#5B4BE7] hover:bg-[#F7F6FF] px-2.5 py-1.5 flex items-center justify-between gap-2 transition cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[#1A1B2E] truncate">
                            + {suggestion.title}
                          </div>
                          <div className="text-[10px] text-[#767894] truncate">
                            {suggestion.reason}
                          </div>
                        </div>
                        <Plus className="w-3.5 h-3.5 text-[#5B4BE7] shrink-0" />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Custom prep-step input */}
              <div className="flex items-center gap-1.5 pt-0.5">
                <input
                  type="text"
                  value={customPrepInput}
                  onChange={(e) => setCustomPrepInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddDraftPrepStep();
                    }
                  }}
                  placeholder="Add a custom prep-step..."
                  aria-label="Custom prep-step"
                  className="flex-1 min-w-0 rounded-lg bg-[#FAF9FF] border border-[#DED9FA] focus:border-[#5B4BE7] px-2.5 py-1.5 text-xs font-semibold text-[#1A1B2E] outline-none"
                />
                <button
                  type="button"
                  onClick={() => handleAddDraftPrepStep()}
                  disabled={!customPrepInput.trim()}
                  className="min-h-[32px] px-3 rounded-lg bg-[#ECE9FF] hover:bg-[#E0DAFF] disabled:opacity-40 text-[#4332C8] text-xs font-extrabold transition cursor-pointer shrink-0"
                >
                  Add
                </button>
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
                className={`w-10 h-6 rounded-full p-0.5 transition-colors flex items-center cursor-pointer ${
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
              const analysis = routineAnalyses.get(slot.id);
              const existingSteps = slot.prepSteps ?? [];
              const isExpanded = expandedRoutineId === slot.id;
              const needsAutoPrep =
                Boolean(analysis?.shouldAutoPopulate) && existingSteps.length === 0;
              const missingSuggestions = (analysis?.suggestedSteps ?? []).filter(
                (s) =>
                  !existingSteps.some(
                    (existing) => existing.trim().toLowerCase() === s.title.trim().toLowerCase()
                  )
              );

              return (
                <div
                  key={slot.id}
                  className={`rounded-2xl border p-3 space-y-2.5 transition ${
                    slot.isActive
                      ? 'bg-white border-[#E6E2F8]'
                      : 'bg-[#F8F8FC] border-[#ECEAF6] opacity-65'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2.5">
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
                          {existingSteps.length > 0 && (
                            <span className="text-[#4332C8] font-bold">
                              · {existingSteps.length}{' '}
                              {existingSteps.length === 1 ? 'prep-step' : 'prep-steps'}
                            </span>
                          )}
                          {analysis?.difficultyLevel === 'HIGH' && (
                            <span className="text-[#B86E14] font-bold">· High difficulty</span>
                          )}
                        </div>
                        {slot.dayOverrides && Object.keys(slot.dayOverrides).length > 0 && (
                          <div className="text-[11px] font-bold text-[#5B4BE7] mt-1 tabular-nums">
                            Custom times:{' '}
                            {Object.entries(slot.dayOverrides)
                              .sort(([a], [b]) => Number(a) - Number(b))
                              .map(
                                ([dayKey, ov]) =>
                                  `${SHORT_DAY_NAMES[Number(dayKey)]} ${formatMinutesTo12h(ov.startMinutes)}`
                              )
                              .join(', ')}
                          </div>
                        )}
                        {slot.excludedDates && slot.excludedDates.length > 0 && (
                          <div className="flex items-center gap-2 text-[11px] font-semibold text-[#767894] mt-1">
                            <span>
                              Skipped on {slot.excludedDates.length}{' '}
                              {slot.excludedDates.length === 1 ? 'date' : 'dates'}
                            </span>
                            <button
                              type="button"
                              disabled={!isOnline}
                              onClick={() =>
                                void onUpdateRoutine(slot.id, { excludedDates: undefined })
                              }
                              className="font-extrabold text-[#5B4BE7] hover:underline cursor-pointer"
                            >
                              Restore
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={!isOnline}
                        onClick={() => openEditRoutine(slot)}
                        data-testid={`edit-routine-btn-${slot.id}`}
                        aria-label={`Edit ${slot.title}`}
                        className="w-8 h-8 rounded-xl bg-[#ECE9FF] hover:bg-[#DDD7FF] text-[#4332C8] flex items-center justify-center transition cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setExpandedRoutineId((prev) => (prev === slot.id ? null : slot.id))
                        }
                        aria-expanded={isExpanded}
                        aria-label={`Manage prep-steps for ${slot.title}`}
                        className={`h-8 px-2 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 transition cursor-pointer ${
                          isExpanded || existingSteps.length > 0
                            ? 'bg-[#ECE9FF] text-[#4332C8]'
                            : 'bg-[#F4F3FA] text-[#52546E]'
                        }`}
                      >
                        <ListChecks className="w-3.5 h-3.5" />
                        {isExpanded ? (
                          <ChevronUp className="w-3 h-3" />
                        ) : (
                          <ChevronDown className="w-3 h-3" />
                        )}
                      </button>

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
                        className={`w-8 h-8 rounded-xl flex items-center justify-center transition cursor-pointer ${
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
                        className="w-8 h-8 rounded-xl bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#C63636] flex items-center justify-center transition cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Quick 1-tap auto-populate prompt on high-difficulty routines without prep-steps */}
                  {needsAutoPrep && !isExpanded && analysis && (
                    <div className="flex items-center justify-between gap-2 rounded-xl bg-[#FAF9FF] border border-[#E6E2F8] px-2.5 py-2">
                      <span className="text-[11px] font-semibold text-[#52546E] truncate">
                        {analysis.reasons[0] ?? 'High-difficulty block detected from your history'}
                      </span>
                      <button
                        type="button"
                        disabled={!isOnline}
                        onClick={() =>
                          void onUpdateRoutine(slot.id, {
                            prepSteps: analysis.suggestedSteps.map((s) => s.title),
                          })
                        }
                        className="text-[11px] font-extrabold text-[#4332C8] hover:text-[#2D219E] whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        + Auto-add {analysis.suggestedSteps.length} prep-steps
                      </button>
                    </div>
                  )}

                  {/* Expanded inline prep-steps editor */}
                  {isExpanded && analysis && (
                    <div className="pt-2 border-t border-[#F0EFFA] space-y-2">
                      {analysis.reasons.length > 0 && (
                        <p className="text-[11px] text-[#52546E] leading-relaxed">
                          Insight: {analysis.reasons.join(' · ')}
                        </p>
                      )}

                      {existingSteps.length > 0 ? (
                        <ul className="space-y-1">
                          {existingSteps.map((step) => (
                            <li
                              key={step}
                              className="flex items-center justify-between gap-2 rounded-lg bg-[#FAF9FF] border border-[#ECE9FF] px-2.5 py-1.5"
                            >
                              <span className="inline-flex items-center gap-2 text-xs font-semibold text-[#1A1B2E] min-w-0">
                                <Check className="w-3.5 h-3.5 text-[#5B4BE7] shrink-0" />
                                <span className="truncate">{step}</span>
                              </span>
                              <button
                                type="button"
                                disabled={!isOnline}
                                onClick={() => void handleRemoveInlinePrepStep(slot, step)}
                                aria-label={`Remove ${step}`}
                                className="w-6 h-6 rounded-lg text-[#767894] hover:text-[#C63636] flex items-center justify-center shrink-0 cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <div className="text-[11px] text-[#767894]">
                          No prep-steps attached yet. Add suggested steps below so they auto-load
                          when this routine starts.
                        </div>
                      )}

                      {missingSuggestions.length > 0 && (
                        <div className="space-y-1">
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#767894]">
                              Suggested prep-steps
                            </span>
                            <button
                              type="button"
                              disabled={!isOnline}
                              onClick={() =>
                                void onUpdateRoutine(slot.id, {
                                  prepSteps: mergePrepSteps(
                                    existingSteps,
                                    missingSuggestions.map((s) => s.title)
                                  ),
                                })
                              }
                              className="text-[11px] font-extrabold text-[#5B4BE7] hover:text-[#4332C8] cursor-pointer"
                            >
                              Add all
                            </button>
                          </div>
                          {missingSuggestions.map((s) => (
                            <button
                              key={s.id}
                              type="button"
                              disabled={!isOnline}
                              onClick={() => void handleAddInlinePrepStep(slot, s.title)}
                              className="w-full text-left rounded-lg border border-dashed border-[#D3CCF8] hover:border-[#5B4BE7] hover:bg-[#F7F6FF] px-2.5 py-1.5 flex items-center justify-between gap-2 text-xs font-semibold text-[#1A1B2E] transition cursor-pointer"
                            >
                              <span className="truncate">+ {s.title}</span>
                              <Plus className="w-3.5 h-3.5 text-[#5B4BE7] shrink-0" />
                            </button>
                          ))}
                        </div>
                      )}

                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={inlinePrepDrafts[slot.id] ?? ''}
                          onChange={(e) =>
                            setInlinePrepDrafts((prev) => ({
                              ...prev,
                              [slot.id]: e.target.value,
                            }))
                          }
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              void handleAddInlinePrepStep(slot, inlinePrepDrafts[slot.id] ?? '');
                            }
                          }}
                          placeholder="Add prep-step for this routine..."
                          aria-label={`Add prep-step for ${slot.title}`}
                          className="flex-1 min-w-0 rounded-lg bg-[#FAF9FF] border border-[#DED9FA] focus:border-[#5B4BE7] px-2.5 py-1.5 text-xs font-semibold text-[#1A1B2E] outline-none"
                        />
                        <button
                          type="button"
                          disabled={!isOnline || !(inlinePrepDrafts[slot.id] ?? '').trim()}
                          onClick={() =>
                            void handleAddInlinePrepStep(slot, inlinePrepDrafts[slot.id] ?? '')
                          }
                          className="min-h-[32px] px-3 rounded-lg bg-[#ECE9FF] hover:bg-[#E0DAFF] disabled:opacity-40 text-[#4332C8] text-xs font-extrabold transition cursor-pointer shrink-0"
                        >
                          Add
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {embedded && <div className="pt-1">{actionBar}</div>}
        {!embedded && (
          <div className="sticky bottom-0 pt-2 bg-white/95 backdrop-blur-xs">{actionBar}</div>
        )}
      </div>
  );
};

export const RoutineBuilderSheet: React.FC<RoutineBuilderSheetProps> = ({
  open,
  onClose,
  ...contentProps
}) => {
  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="My Life Timetable"
      maxWidthClass="lg:max-w-[680px]"
    >
      <RoutineBuilderContent {...contentProps} />
    </BottomSheet>
  );
};
