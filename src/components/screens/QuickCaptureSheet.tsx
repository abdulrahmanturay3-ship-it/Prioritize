import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  Calendar,
  Clock,
  Flag,
  FolderKanban,
  Mic,
  MicOff,
  Minus,
  Plus,
  Repeat,
} from 'lucide-react';
import type { DeadlineKind, Priority, Project } from '../../domain/types';
import { parseNaturalCapture } from '../../domain/nlpCapture';
import { formatMinutesTo12h, parseHHMMToMinutes } from '../../domain/blueprint';
import { addDaysToDateKey, formatDurationHuman } from '../../domain/scheduler';
import { BottomSheet } from '../primitives/BottomSheet';
import { TimePicker12h } from '../primitives/TimePicker12h';

interface QuickCaptureSheetProps {
  open: boolean;
  onClose: () => void;
  projects: Project[];
  todayKey: string;
  isOnline: boolean;
  defaultProjectId?: string;
  defaultDateKey?: string;
  defaultStartTime?: string;
  onCreateTask: (payload: {
    title: string;
    notes: string;
    projectId: string;
    priority: Priority;
    estimateMinutes: number;
    splittable: boolean;
    deadlineKind: DeadlineKind;
    scheduleNow: boolean;
    scheduledDateKey?: string;
    preferredStartTime?: string;
    alertEnabled?: boolean;
    repeatDays?: number[];
  }) => Promise<void>;
}

type RepeatChoice = 'ONCE' | 'DAILY' | 'WEEKDAYS' | 'WEEKENDS';

const REPEAT_OPTIONS: Array<{ id: RepeatChoice; label: string; days?: number[] }> = [
  { id: 'ONCE', label: 'Once', days: undefined },
  { id: 'DAILY', label: 'Daily', days: [0, 1, 2, 3, 4, 5, 6] },
  { id: 'WEEKDAYS', label: 'Weekdays', days: [1, 2, 3, 4, 5] },
  { id: 'WEEKENDS', label: 'Weekends', days: [0, 6] },
];

const DURATION_PRESETS = [15, 30, 60, 120];

export const QuickCaptureSheet: React.FC<QuickCaptureSheetProps> = ({
  open,
  onClose,
  projects,
  todayKey,
  isOnline,
  defaultProjectId,
  defaultDateKey,
  defaultStartTime,
  onCreateTask,
}) => {
  const inboxProject = projects.find((p) => p.isInbox) ?? projects[0];
  const customLists = useMemo(() => projects.filter((p) => !p.isInbox), [projects]);

  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [estimateMinutes, setEstimateMinutes] = useState(30);
  const [showCustomDuration, setShowCustomDuration] = useState(false);
  const [priority, setPriority] = useState<Priority>('MEDIUM');
  const [projectId, setProjectId] = useState(defaultProjectId || inboxProject?.id || '');
  const [taskDate, setTaskDate] = useState(defaultDateKey || todayKey);
  const [useExactStartTime, setUseExactStartTime] = useState(Boolean(defaultStartTime));
  const [taskStartTime, setTaskStartTime] = useState(defaultStartTime || '10:00');
  const [scheduleNow, setScheduleNow] = useState(true);
  const [alertEnabled, setAlertEnabled] = useState(true);
  const [repeatChoice, setRepeatChoice] = useState<RepeatChoice>('ONCE');

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);

  useEffect(() => {
    if (open) {
      setTaskDate(defaultDateKey || todayKey);
      setProjectId(defaultProjectId || inboxProject?.id || '');
      if (defaultStartTime) {
        setUseExactStartTime(true);
        setTaskStartTime(defaultStartTime);
        setScheduleNow(true);
      }
      setError(null);
    }
  }, [open, todayKey, defaultProjectId, defaultDateKey, defaultStartTime, inboxProject?.id]);

  const parsedNlp = useMemo(
    () => parseNaturalCapture(title, todayKey, projects),
    [title, todayKey, projects]
  );

  const toggleVoiceCapture = () => {
    if (listening) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore
      }
      setListening(false);
      return;
    }
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        start: () => void;
        stop: () => void;
        onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        start: () => void;
        stop: () => void;
        onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
      };
    };
    const SpeechCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechCtor) return;
    try {
      const rec = new SpeechCtor();
      rec.lang = 'en-US';
      rec.interimResults = false;
      rec.onresult = (event) => {
        const text = event.results?.[0]?.[0]?.transcript?.trim();
        if (text) setTitle(text);
      };
      rec.onerror = () => setListening(false);
      rec.onend = () => setListening(false);
      recognitionRef.current = rec;
      setListening(true);
      rec.start();
    } catch {
      setListening(false);
    }
  };

  const resetAndClose = () => {
    setTitle('');
    setNotes('');
    setEstimateMinutes(30);
    setShowCustomDuration(false);
    setPriority('MEDIUM');
    setUseExactStartTime(false);
    setScheduleNow(true);
    setAlertEnabled(true);
    setRepeatChoice('ONCE');
    setError(null);
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOnline) {
      setError('You are offline. Reconnect to save tasks.');
      return;
    }
    const raw = title.trim();
    if (!raw) {
      setError('Please enter a task name.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const useParsed = parsedNlp.hasSmartTokens;
      const finalTitle = useParsed && parsedNlp.cleanTitle ? parsedNlp.cleanTitle : raw;
      const finalDate =
        useParsed && parsedNlp.dateKey && taskDate === todayKey
          ? parsedNlp.dateKey
          : taskDate;
      const finalStartTime = useExactStartTime
        ? taskStartTime
        : useParsed && parsedNlp.startTime
          ? parsedNlp.startTime
          : undefined;
      const finalDuration =
        useParsed && parsedNlp.durationMinutes && estimateMinutes === 30
          ? parsedNlp.durationMinutes
          : estimateMinutes;
      const finalPriority =
        useParsed && parsedNlp.priority && priority === 'MEDIUM'
          ? parsedNlp.priority
          : priority;
      const finalProjectId =
        useParsed && parsedNlp.matchedProjectId && projectId === (inboxProject?.id ?? '')
          ? parsedNlp.matchedProjectId
          : projectId || inboxProject?.id || '';
      const repeatDays = REPEAT_OPTIONS.find((r) => r.id === repeatChoice)?.days;

      await onCreateTask({
        title: finalTitle,
        notes: notes.trim(),
        projectId: finalProjectId,
        priority: finalPriority,
        estimateMinutes: finalDuration,
        splittable: false,
        deadlineKind: scheduleNow ? 'LOCAL_DATE_EOD' : 'NONE',
        scheduleNow,
        scheduledDateKey: finalDate,
        preferredStartTime: scheduleNow ? finalStartTime : undefined,
        alertEnabled,
        repeatDays,
      });
      resetAndClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save task.');
    } finally {
      setSubmitting(false);
    }
  };

  const tomorrowKey = addDaysToDateKey(todayKey, 1);

  return (
    <BottomSheet
      open={open}
      onClose={resetAndClose}
      title="Add Task"
      subtitle="Set a task, time, duration, and reminder alarm."
      footer={
        <button
          type="submit"
          form="quick-capture-form"
          disabled={submitting || !title.trim()}
          className="w-full min-h-[48px] rounded-2xl bg-[#5B4BE7] hover:bg-[#4938D6] disabled:opacity-50 text-white text-sm font-extrabold shadow-lg shadow-[#5B4BE7]/20 transition cursor-pointer"
        >
          {submitting ? 'Adding Task...' : 'Add Task'}
        </button>
      }
    >
      <form id="quick-capture-form" onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        {error && (
          <div className="rounded-xl bg-[#FDECEC] border border-[#F5C2C2] px-3 py-2 text-xs font-bold text-[#C63636]">
            {error}
          </div>
        )}

        {/* Task Title Input + Optional Voice Mic */}
        <div className="space-y-1.5">
          <label htmlFor="quick-task-title" className="block text-xs font-extrabold text-[#1A1B2E]">
            Task name
          </label>
          <div className="flex items-center gap-2">
            <input
              id="quick-task-title"
              type="text"
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Call dentist at 2pm (30m)"
              className="flex-1 min-w-0 min-h-[46px] rounded-2xl bg-[#F7F6FF] border border-[#E4DFF8] focus:border-[#5B4BE7] px-4 text-sm font-semibold text-[#1A1B2E] outline-none"
            />
            <button
              type="button"
              onClick={toggleVoiceCapture}
              aria-label={listening ? 'Stop voice input' : 'Speak task'}
              className={`w-11 h-11 rounded-2xl border flex items-center justify-center shrink-0 transition cursor-pointer ${
                listening
                  ? 'bg-[#E55353] border-[#E55353] text-white'
                  : 'bg-[#F7F6FF] border-[#E4DFF8] text-[#5B4BE7] hover:bg-[#ECE9FF]'
              }`}
            >
              {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Date & Timeline Placement */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-[#1A1B2E] inline-flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-[#5B4BE7] shrink-0" />
              <span>When</span>
            </span>
            <button
              type="button"
              onClick={() => setScheduleNow((v) => !v)}
              className={`text-[11px] font-extrabold shrink-0 cursor-pointer ${
                scheduleNow ? 'text-[#5B4BE7]' : 'text-[#767894]'
              }`}
            >
              {scheduleNow ? 'Place on timeline' : 'Save to Inbox only'}
            </button>
          </div>

          {scheduleNow && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => setTaskDate(todayKey)}
                className={`min-h-[38px] rounded-xl text-xs font-extrabold border transition cursor-pointer ${
                  taskDate === todayKey
                    ? 'bg-[#5B4BE7] text-white border-[#5B4BE7]'
                    : 'bg-white text-[#52546E] border-[#E8E6F5]'
                }`}
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => setTaskDate(tomorrowKey)}
                className={`min-h-[38px] rounded-xl text-xs font-extrabold border transition cursor-pointer ${
                  taskDate === tomorrowKey
                    ? 'bg-[#5B4BE7] text-white border-[#5B4BE7]'
                    : 'bg-white text-[#52546E] border-[#E8E6F5]'
                }`}
              >
                Tomorrow
              </button>
              <input
                type="date"
                value={taskDate}
                onChange={(e) => setTaskDate(e.target.value || todayKey)}
                aria-label="Pick custom date"
                className="col-span-2 sm:col-span-1 w-full min-h-[38px] rounded-xl bg-white border border-[#E8E6F5] px-2.5 text-xs font-bold text-[#1A1B2E] outline-none"
              />
            </div>
          )}
        </div>

        {/* Start Time & Reminder Alarm */}
        {scheduleNow && (
          <div className="rounded-2xl bg-[#F7F6FF] border border-[#E7E3FA] p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#1A1B2E]">
                <Clock className="w-3.5 h-3.5 text-[#5B4BE7]" />
                <span>Start time</span>
              </div>
              <div className="inline-flex rounded-xl bg-white p-0.5 border border-[#E7E3FA]">
                <button
                  type="button"
                  onClick={() => setUseExactStartTime(false)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold cursor-pointer ${
                    !useExactStartTime ? 'bg-[#5B4BE7] text-white' : 'text-[#52546E]'
                  }`}
                >
                  Auto
                </button>
                <button
                  type="button"
                  onClick={() => setUseExactStartTime(true)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold cursor-pointer ${
                    useExactStartTime ? 'bg-[#5B4BE7] text-white' : 'text-[#52546E]'
                  }`}
                >
                  Pick time
                </button>
              </div>
            </div>

            {useExactStartTime && (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <TimePicker12h
                  value={taskStartTime}
                  onChange={(nextHHMM) => setTaskStartTime(nextHHMM)}
                  ariaLabelPrefix="Task start time"
                />
                <span className="text-xs font-bold text-[#4332C8] tabular-nums whitespace-nowrap">
                  {formatMinutesTo12h(parseHHMMToMinutes(taskStartTime))}
                </span>
              </div>
            )}

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E9E5FA]">
              <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#1A1B2E]">
                <Bell className="w-3.5 h-3.5 text-[#5B4BE7]" />
                <span>Reminder alarm</span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={alertEnabled}
                aria-label="Toggle reminder alarm"
                onClick={() => setAlertEnabled((v) => !v)}
                className={`w-11 h-6 rounded-full p-0.5 transition-colors flex items-center cursor-pointer ${
                  alertEnabled ? 'bg-[#5B4BE7] justify-end' : 'bg-[#D6D3EA] justify-start'
                }`}
              >
                <span className="w-5 h-5 rounded-full bg-white shadow-xs block" />
              </button>
            </div>
          </div>
        )}

        {/* Duration */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold text-[#1A1B2E]">Duration</span>
            <button
              type="button"
              onClick={() => setShowCustomDuration((v) => !v)}
              className="text-[11px] font-extrabold text-[#5B4BE7] cursor-pointer"
            >
              {showCustomDuration ? 'Use presets' : `Custom (${formatDurationHuman(estimateMinutes)})`}
            </button>
          </div>

          {!showCustomDuration ? (
            <div className="grid grid-cols-4 gap-1.5">
              {DURATION_PRESETS.map((mins) => {
                const active = estimateMinutes === mins;
                return (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => setEstimateMinutes(mins)}
                    className={`min-h-[38px] rounded-xl text-xs font-extrabold tabular-nums border transition cursor-pointer ${
                      active
                        ? 'bg-[#5B4BE7] text-white border-[#5B4BE7]'
                        : 'bg-white text-[#52546E] border-[#E8E6F5]'
                    }`}
                  >
                    {formatDurationHuman(mins)}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="flex items-center justify-between rounded-xl bg-[#F7F6FF] border border-[#E7E3FA] px-3 py-2">
              <button
                type="button"
                onClick={() => setEstimateMinutes((m) => Math.max(5, m - 15))}
                aria-label="Decrease duration"
                className="w-9 h-9 rounded-xl bg-white border border-[#E4DFF8] flex items-center justify-center text-[#1A1B2E] cursor-pointer"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="text-sm font-extrabold text-[#1A1B2E] tabular-nums">
                {formatDurationHuman(estimateMinutes)}
              </span>
              <button
                type="button"
                onClick={() => setEstimateMinutes((m) => Math.min(360, m + 15))}
                aria-label="Increase duration"
                className="w-9 h-9 rounded-xl bg-white border border-[#E4DFF8] flex items-center justify-center text-[#1A1B2E] cursor-pointer"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        {/* Repeat */}
        <div className="space-y-1.5">
          <span className="text-xs font-extrabold text-[#1A1B2E] inline-flex items-center gap-1.5">
            <Repeat className="w-3.5 h-3.5 text-[#5B4BE7]" />
            <span>Repeat</span>
          </span>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
            {REPEAT_OPTIONS.map((opt) => {
              const active = repeatChoice === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setRepeatChoice(opt.id)}
                  className={`min-h-[36px] px-2 rounded-xl text-[11px] font-extrabold border truncate transition cursor-pointer ${
                    active
                      ? 'bg-[#ECE9FF] text-[#4332C8] border-[#5B4BE7]'
                      : 'bg-white text-[#52546E] border-[#E8E6F5]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Priority & Optional List */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <span className="text-xs font-extrabold text-[#1A1B2E] inline-flex items-center gap-1.5">
              <Flag className="w-3.5 h-3.5 text-[#5B4BE7]" />
              <span>Priority</span>
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {(['LOW', 'MEDIUM', 'HIGH'] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPriority(p)}
                  className={`min-h-[36px] rounded-xl text-[11px] font-extrabold border transition cursor-pointer ${
                    priority === p
                      ? 'bg-[#5B4BE7] text-white border-[#5B4BE7]'
                      : 'bg-white text-[#52546E] border-[#E8E6F5]'
                  }`}
                >
                  {p.charAt(0) + p.slice(1).toLowerCase()}
                </button>
              ))}
            </div>
          </div>

          {customLists.length > 0 && (
            <div className="space-y-1.5">
              <label
                htmlFor="quick-task-list"
                className="text-xs font-extrabold text-[#1A1B2E] inline-flex items-center gap-1.5"
              >
                <FolderKanban className="w-3.5 h-3.5 text-[#5B4BE7]" />
                <span>List</span>
              </label>
              <select
                id="quick-task-list"
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                className="w-full min-h-[36px] rounded-xl bg-white border border-[#E8E6F5] px-3 text-xs font-bold text-[#1A1B2E] outline-none"
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Optional Notes */}
        <div className="space-y-1.5">
          <label htmlFor="quick-task-notes" className="block text-xs font-extrabold text-[#1A1B2E]">
            Notes (optional)
          </label>
          <textarea
            id="quick-task-notes"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Add details or checklist context..."
            className="w-full rounded-2xl bg-[#F7F6FF] border border-[#E4DFF8] focus:border-[#5B4BE7] px-3.5 py-2.5 text-xs font-semibold text-[#1A1B2E] outline-none resize-none"
          />
        </div>
      </form>
    </BottomSheet>
  );
};
