import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Bell,
  Calendar,
  CalendarClock,
  CheckSquare,
  Clock,
  Flag,
  FolderKanban,
  ListChecks,
  Mic,
  MicOff,
  Minus,
  Plus,
  Repeat,
  X,
} from 'lucide-react';
import type { DeadlineKind, EventCategory, Priority, Project } from '../../domain/types';
import { parseNaturalCapture } from '../../domain/nlpCapture';
import { formatMinutesTo12h, parseHHMMToMinutes } from '../../domain/blueprint';
import { addDaysToDateKey, formatDurationHuman } from '../../domain/scheduler';
import { parseChecklistSteps, type CaptureEntryKind } from '../../domain/charlieBehavior';
import { computeNextQuarterHourHHMM } from '../../domain/timelineHelpers';
import { SPRING_BOUNCE, SPRING_SNAPPY, triggerHaptic } from '../../lib/microInteractions';
import { playSfx } from '../../lib/appSfx';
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
  defaultKind?: CaptureEntryKind;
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
    subtasks?: string[];
  }) => Promise<void>;
  onCreateEvent: (payload: {
    title: string;
    category: EventCategory;
    dateKey: string;
    startTime: string;
    durationMinutes: number;
    notes?: string;
  }) => Promise<void>;
}

type RepeatChoice = 'ONCE' | 'DAILY' | 'WEEKDAYS' | 'WEEKENDS';

const ENTRY_MODES: Array<{
  id: 'TASK' | 'EVENT';
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'TASK', label: 'Task', Icon: CheckSquare },
  { id: 'EVENT', label: 'Fixed Event', Icon: CalendarClock },
];

const EVENT_CATEGORIES: Array<{ id: EventCategory; label: string }> = [
  { id: 'MEETING', label: 'Appointment' },
  { id: 'CLASS_WORK', label: 'Class / Work' },
  { id: 'LUNCH', label: 'Meal' },
  { id: 'BREAK', label: 'Break' },
  { id: 'OTHER', label: 'Personal' },
];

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
  defaultKind = 'TASK',
  onCreateTask,
  onCreateEvent,
}) => {
  const inboxProject = projects.find((p) => p.isInbox) ?? projects[0];
  const customLists = useMemo(() => projects.filter((p) => !p.isInbox), [projects]);

  const [entryKind, setEntryKind] = useState<'TASK' | 'EVENT'>(
    defaultKind === 'EVENT' ? 'EVENT' : 'TASK'
  );
  const [showChecklist, setShowChecklist] = useState(defaultKind === 'TODO_LIST');
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [estimateMinutes, setEstimateMinutes] = useState(30);
  const [showCustomDuration, setShowCustomDuration] = useState(false);
  const [priority, setPriority] = useState<Priority>('MEDIUM');
  const [eventCategory, setEventCategory] = useState<EventCategory>('MEETING');
  const [projectId, setProjectId] = useState(defaultProjectId || inboxProject?.id || '');
  const [taskDate, setTaskDate] = useState(defaultDateKey || todayKey);
  const [useExactStartTime, setUseExactStartTime] = useState(
    Boolean(defaultStartTime) || defaultKind === 'REMINDER' || defaultKind === 'EVENT'
  );
  const [taskStartTime, setTaskStartTime] = useState(
    () => defaultStartTime || computeNextQuarterHourHHMM()
  );
  const [scheduleNow, setScheduleNow] = useState(defaultKind !== 'TODO_LIST');
  const [alertEnabled, setAlertEnabled] = useState(true);
  const [repeatChoice, setRepeatChoice] = useState<RepeatChoice>('ONCE');

  // Optional inline checklist steps for Task mode
  const [checklistItems, setChecklistItems] = useState<string[]>(['']);
  const [newStepDraft, setNewStepDraft] = useState('');

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    const justOpened = open && !wasOpenRef.current;
    wasOpenRef.current = open;
    if (!justOpened) return;

    const normalizedMode: 'TASK' | 'EVENT' = defaultKind === 'EVENT' ? 'EVENT' : 'TASK';
    setEntryKind(normalizedMode);
    setShowChecklist(defaultKind === 'TODO_LIST');
    setTaskDate(defaultDateKey || todayKey);
    setProjectId(defaultProjectId || inboxProject?.id || '');
    if (defaultStartTime || defaultKind === 'EVENT' || defaultKind === 'REMINDER') {
      setUseExactStartTime(true);
      setTaskStartTime(defaultStartTime || computeNextQuarterHourHHMM());
      setScheduleNow(true);
    } else {
      setTaskStartTime(computeNextQuarterHourHHMM());
      setScheduleNow(defaultKind !== 'TODO_LIST');
    }
    setError(null);
  }, [open, todayKey, defaultProjectId, defaultDateKey, defaultStartTime, defaultKind, inboxProject?.id]);

  const handleSwitchMode = (nextMode: 'TASK' | 'EVENT') => {
    triggerHaptic('select');
    playSfx('tap');
    setEntryKind(nextMode);
    setError(null);
    if (nextMode === 'EVENT') {
      setUseExactStartTime(true);
      setScheduleNow(true);
      setShowChecklist(false);
      if (estimateMinutes < 30) setEstimateMinutes(60);
    } else {
      setScheduleNow(true);
    }
  };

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
    setEventCategory('MEETING');
    setUseExactStartTime(false);
    setScheduleNow(true);
    setAlertEnabled(true);
    setRepeatChoice('ONCE');
    setShowChecklist(false);
    setChecklistItems(['']);
    setNewStepDraft('');
    setError(null);
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOnline) {
      setError('You are offline. Reconnect to save items.');
      return;
    }
    const raw = title.trim();
    if (!raw) {
      setError(
        entryKind === 'EVENT'
          ? 'Please enter an event or appointment title.'
          : 'Please enter a task name.'
      );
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

      if (entryKind === 'EVENT') {
        await onCreateEvent({
          title: finalTitle,
          category: eventCategory,
          dateKey: finalDate,
          startTime: finalStartTime || taskStartTime || '10:00',
          durationMinutes: Math.max(15, estimateMinutes),
          notes: notes.trim() || undefined,
        });
        triggerHaptic('success');
        resetAndClose();
        return;
      }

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

      const parsedSteps = showChecklist
        ? parseChecklistSteps([...checklistItems, newStepDraft])
        : undefined;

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
        subtasks: parsedSteps && parsedSteps.length > 0 ? parsedSteps : undefined,
      });
      triggerHaptic('success');
      resetAndClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save item.');
    } finally {
      setSubmitting(false);
    }
  };

  const tomorrowKey = addDaysToDateKey(todayKey, 1);

  const sheetTitle = entryKind === 'EVENT' ? 'Add Fixed Event' : 'Add Task';

  const sheetSubtitle =
    entryKind === 'EVENT'
      ? 'Lock a meeting, appointment, or fixed time on your calendar.'
      : 'Add a task to your timeline or Inbox with optional time, alarm, and steps.';

  const ctaLabel = submitting
    ? 'Saving...'
    : entryKind === 'EVENT'
      ? 'Save Event'
      : 'Add Task';

  const placeholderText =
    entryKind === 'EVENT'
      ? 'e.g. Client meeting, Doctor appointment, Board call'
      : 'e.g. Review Q4 roadmap at 2 PM (45m)';

  return (
    <BottomSheet
      open={open}
      onClose={resetAndClose}
      title={sheetTitle}
      subtitle={sheetSubtitle}
      footer={
        <motion.button
          type="submit"
          form="quick-capture-form"
          whileHover={{ y: -1 }}
          whileTap={{ scale: 0.97 }}
          transition={SPRING_BOUNCE}
          disabled={submitting || !title.trim()}
          className="w-full min-h-[48px] rounded-2xl bg-[#5B4BE7] hover:bg-[#4938D6] disabled:opacity-50 text-white text-sm font-extrabold border-b-[3px] border-[#3C2EC0] shadow-lg shadow-[#5B4BE7]/22 transition cursor-pointer"
        >
          {ctaLabel}
        </motion.button>
      }
    >
      <form id="quick-capture-form" onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        {/* Clean 2-Mode Executive Selector: Task | Fixed Event */}
        <div
          role="tablist"
          aria-label="Item type"
          className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-[#F2F0FC] border border-[#E4DFF8]"
        >
          {ENTRY_MODES.map(({ id, label, Icon }) => {
            const active = entryKind === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => handleSwitchMode(id)}
                className={`relative min-h-[42px] px-2 py-1.5 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  active ? 'text-[#1A1B2E]' : 'text-[#6A6C89] hover:text-[#1A1B2E]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="capture-mode-active-bg"
                    transition={SPRING_SNAPPY}
                    className="absolute inset-0 rounded-xl bg-white shadow-xs border border-[#E2DDF8]"
                  />
                )}
                <Icon
                  className={`relative z-10 w-3.5 h-3.5 shrink-0 ${
                    active ? 'text-[#5B4BE7]' : 'text-[#8486A1]'
                  }`}
                />
                <span className="relative z-10 whitespace-nowrap leading-none">{label}</span>
              </button>
            );
          })}
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-xl bg-[#FDECEC] border border-[#F5C2C2] px-3 py-2 text-xs font-bold text-[#C63636]"
          >
            {error}
          </div>
        )}

        {/* Title Input + Voice Mic */}
        <div className="space-y-1.5">
          <label htmlFor="quick-task-title" className="block text-xs font-extrabold text-[#1A1B2E]">
            {entryKind === 'EVENT' ? 'Event or appointment' : 'Task name'}
          </label>
          <div className="flex items-center gap-2">
            <input
              id="quick-task-title"
              type="text"
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={placeholderText}
              className="flex-1 min-w-0 min-h-[46px] rounded-2xl bg-[#F7F6FF] border border-[#E4DFF8] focus:border-[#5B4BE7] px-4 text-sm font-semibold text-[#1A1B2E] outline-none"
            />
            <motion.button
              type="button"
              whileTap={{ scale: 0.9 }}
              onClick={toggleVoiceCapture}
              aria-label={listening ? 'Stop voice input' : 'Speak item'}
              className={`w-11 h-11 rounded-2xl border flex items-center justify-center shrink-0 transition cursor-pointer ${
                listening
                  ? 'bg-[#E55353] border-[#E55353] text-white'
                  : 'bg-[#F7F6FF] border-[#E4DFF8] text-[#5B4BE7] hover:bg-[#ECE9FF]'
              }`}
            >
              {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </motion.button>
          </div>
        </div>

        {/* Event Category Selector (Event Mode Only) */}
        <AnimatePresence initial={false}>
          {entryKind === 'EVENT' && (
            <motion.div
              key="event-categories"
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={SPRING_SNAPPY}
              className="space-y-1.5"
            >
              <span className="text-xs font-extrabold text-[#1A1B2E]">Event type</span>
              <div className="flex flex-wrap gap-1.5">
                {EVENT_CATEGORIES.map((cat) => {
                  const active = eventCategory === cat.id;
                  return (
                    <motion.button
                      key={cat.id}
                      type="button"
                      whileTap={{ scale: 0.95 }}
                      onClick={() => setEventCategory(cat.id)}
                      className={`min-h-[36px] px-3 rounded-xl text-xs font-extrabold border transition cursor-pointer ${
                        active
                          ? 'bg-[#5B4BE7] text-white border-[#5B4BE7]'
                          : 'bg-white text-[#52546E] border-[#E8E6F5]'
                      }`}
                    >
                      {cat.label}
                    </motion.button>
                  );
                })}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Optional Inline Multi-Step Checklist Builder (Task Mode) */}
        {entryKind === 'TASK' && (
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => setShowChecklist((v) => !v)}
              aria-expanded={showChecklist}
              className="min-h-[40px] px-3 rounded-xl bg-[#F7F6FF] hover:bg-[#ECE9FF] border border-[#E7E3FA] text-xs font-extrabold text-[#5B4BE7] hover:text-[#4332C8] inline-flex items-center gap-1.5 transition cursor-pointer"
            >
              <ListChecks className="w-4 h-4" />
              <span>{showChecklist ? 'Hide checklist steps' : 'Add checklist steps'}</span>
            </button>

            <AnimatePresence initial={false}>
              {showChecklist && (
                <motion.div
                  key="todo-steps"
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={SPRING_SNAPPY}
                  className="rounded-2xl bg-[#F7F6FF] border border-[#E7E3FA] p-3.5 space-y-2.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold text-[#1A1B2E]">Checklist steps</span>
                    <span className="text-[11px] font-semibold text-[#6A6C89]">
                      {parseChecklistSteps([...checklistItems, newStepDraft]).length} steps
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    {checklistItems.map((stepVal, idx) => (
                      <div key={idx} className="flex items-center gap-1.5">
                        <span
                          aria-hidden="true"
                          className="w-4 h-4 rounded-md border-2 border-[#C7C1EC] shrink-0"
                        />
                        <input
                          type="text"
                          value={stepVal}
                          onChange={(e) => {
                            const next = [...checklistItems];
                            next[idx] = e.target.value;
                            setChecklistItems(next);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              if (stepVal.trim()) {
                                setChecklistItems((prev) => [...prev, '']);
                              }
                            }
                          }}
                          placeholder={`Step ${idx + 1}...`}
                          aria-label={`Checklist step ${idx + 1}`}
                          className="flex-1 min-w-0 min-h-[36px] rounded-xl bg-white border border-[#E6E2F8] focus:border-[#5B4BE7] px-3 text-xs font-semibold text-[#1A1B2E] outline-none"
                        />
                        {checklistItems.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setChecklistItems((prev) => prev.filter((_, i) => i !== idx))
                            }
                            aria-label={`Remove step ${idx + 1}`}
                            className="w-8 h-8 rounded-lg text-[#8486A1] hover:text-[#C63636] hover:bg-[#FDECEC] flex items-center justify-center shrink-0 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>

                  <div className="flex items-center gap-1.5 pt-0.5">
                    <input
                      type="text"
                      value={newStepDraft}
                      onChange={(e) => setNewStepDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          if (newStepDraft.trim()) {
                            setChecklistItems((prev) => [...prev, newStepDraft.trim()]);
                            setNewStepDraft('');
                          }
                        }
                      }}
                      placeholder="Add another step..."
                      aria-label="Add another checklist step"
                      className="flex-1 min-w-0 min-h-[36px] rounded-xl bg-white border border-[#E6E2F8] focus:border-[#5B4BE7] px-3 text-xs font-semibold text-[#1A1B2E] outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (newStepDraft.trim()) {
                          setChecklistItems((prev) => [...prev, newStepDraft.trim()]);
                          setNewStepDraft('');
                        } else {
                          setChecklistItems((prev) => [...prev, '']);
                        }
                      }}
                      className="min-h-[36px] px-3 rounded-xl bg-[#ECE9FF] hover:bg-[#DFDAFF] text-[#4332C8] text-xs font-extrabold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Step</span>
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}

        {/* Date & Timeline Placement */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-[#1A1B2E] inline-flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-[#5B4BE7] shrink-0" />
              <span>When</span>
            </span>
            {entryKind !== 'EVENT' && (
              <button
                type="button"
                onClick={() => setScheduleNow((v) => !v)}
                className={`min-h-[36px] px-3 rounded-xl text-[11px] font-extrabold shrink-0 border transition cursor-pointer ${
                  scheduleNow
                    ? 'bg-[#F3F1FF] border-[#DED9FA] text-[#5B4BE7]'
                    : 'bg-[#F7F6FF] border-[#E8E6F5] text-[#52546E]'
                }`}
              >
                {scheduleNow ? 'Place on timeline' : 'Save to Inbox'}
              </button>
            )}
          </div>

          {(scheduleNow || entryKind === 'EVENT') && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                onClick={() => setTaskDate(todayKey)}
                className={`min-h-[38px] rounded-xl text-xs font-extrabold border transition cursor-pointer ${
                  taskDate === todayKey
                    ? 'bg-[#5B4BE7] text-white border-[#5B4BE7]'
                    : 'bg-white text-[#52546E] border-[#E8E6F5]'
                }`}
              >
                Today
              </motion.button>
              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                onClick={() => setTaskDate(tomorrowKey)}
                className={`min-h-[38px] rounded-xl text-xs font-extrabold border transition cursor-pointer ${
                  taskDate === tomorrowKey
                    ? 'bg-[#5B4BE7] text-white border-[#5B4BE7]'
                    : 'bg-white text-[#52546E] border-[#E8E6F5]'
                }`}
              >
                Tomorrow
              </motion.button>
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
        {(scheduleNow || entryKind === 'EVENT') && (
          <div className="rounded-2xl bg-[#F7F6FF] border border-[#E7E3FA] p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#1A1B2E]">
                <Clock className="w-3.5 h-3.5 text-[#5B4BE7]" />
                <span>{entryKind === 'EVENT' ? 'Event start time' : 'Start time'}</span>
              </div>
              {entryKind !== 'EVENT' && (
                <div className="inline-flex rounded-xl bg-white p-0.5 border border-[#E7E3FA]">
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.94 }}
                    transition={SPRING_SNAPPY}
                    onClick={() => {
                      triggerHaptic('select');
                      setUseExactStartTime(false);
                    }}
                    className={`min-h-[36px] px-3 py-1.5 rounded-lg text-[11px] font-extrabold transition-colors cursor-pointer ${
                      !useExactStartTime ? 'bg-[#5B4BE7] text-white shadow-2xs' : 'text-[#52546E]'
                    }`}
                  >
                    Auto
                  </motion.button>
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.94 }}
                    transition={SPRING_SNAPPY}
                    onClick={() => {
                      triggerHaptic('select');
                      setUseExactStartTime(true);
                    }}
                    className={`min-h-[36px] px-3 py-1.5 rounded-lg text-[11px] font-extrabold transition-colors cursor-pointer ${
                      useExactStartTime ? 'bg-[#5B4BE7] text-white shadow-2xs' : 'text-[#52546E]'
                    }`}
                  >
                    Pick time
                  </motion.button>
                </div>
              )}
            </div>

            {(useExactStartTime || entryKind === 'EVENT') && (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <TimePicker12h
                  value={taskStartTime}
                  onChange={(nextHHMM) => setTaskStartTime(nextHHMM)}
                  ariaLabelPrefix="Start time"
                />
                <span className="text-xs font-extrabold text-[#4332C8] tabular-nums whitespace-nowrap">
                  {formatMinutesTo12h(parseHHMMToMinutes(taskStartTime))}
                </span>
              </div>
            )}

            {entryKind !== 'EVENT' && (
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
                    alertEnabled
                      ? 'bg-[#5B4BE7] justify-end'
                      : 'bg-[#D6D3EA] justify-start'
                  }`}
                >
                  <motion.span
                    layout
                    transition={SPRING_SNAPPY}
                    className="w-5 h-5 rounded-full bg-white shadow-xs block"
                  />
                </button>
              </div>
            )}
          </div>
        )}

        {/* Duration */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold text-[#1A1B2E]">How long?</span>
            <button
              type="button"
              onClick={() => setShowCustomDuration((v) => !v)}
              className="min-h-[36px] px-3 rounded-xl bg-[#F7F6FF] hover:bg-[#ECE9FF] border border-[#E7E3FA] text-[11px] font-extrabold text-[#5B4BE7] transition cursor-pointer"
            >
              {showCustomDuration ? 'Quick times' : `Custom (${formatDurationHuman(estimateMinutes)})`}
            </button>
          </div>

          {!showCustomDuration ? (
            <div className="grid grid-cols-4 gap-1.5">
              {DURATION_PRESETS.map((mins) => {
                const active = estimateMinutes === mins;
                return (
                  <motion.button
                    key={mins}
                    type="button"
                    whileTap={{ scale: 0.95 }}
                    onClick={() => setEstimateMinutes(mins)}
                    className={`min-h-[38px] rounded-xl text-xs font-extrabold tabular-nums border transition cursor-pointer ${
                      active
                        ? 'bg-[#5B4BE7] text-white border-[#5B4BE7]'
                        : 'bg-white text-[#52546E] border-[#E8E6F5]'
                    }`}
                  >
                    {formatDurationHuman(mins)}
                  </motion.button>
                );
              })}
            </div>
          ) : (
            <div className="flex items-center justify-between rounded-xl bg-[#F7F6FF] border border-[#E7E3FA] px-3 py-2">
              <button
                type="button"
                onClick={() => setEstimateMinutes((m) => Math.max(15, m - 15))}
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

        {/* Repeat (Task mode) */}
        {entryKind === 'TASK' && (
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
        )}

        {/* Priority & Optional List (Task mode) */}
        {entryKind === 'TASK' && (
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
        )}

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
            placeholder="Add location, link, or extra details..."
            className="w-full rounded-2xl bg-[#F7F6FF] border border-[#E4DFF8] focus:border-[#5B4BE7] px-3.5 py-2.5 text-xs font-semibold text-[#1A1B2E] outline-none resize-none"
          />
        </div>
      </form>
    </BottomSheet>
  );
};
