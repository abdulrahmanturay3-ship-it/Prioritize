import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  Bell,
  CalendarDays,
  Check,
  Clock,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import type { Priority, Project, ScheduleBlock, Task } from '../../domain/types';
import {
  addDaysToDateKey,
  dateKeyToDayStartMs,
  formatDurationHuman,
  formatLocalDateKey,
  formatTimeShort,
} from '../../domain/scheduler';
import { formatMinutesToHHMM, parseHHMMToMinutes } from '../../domain/blueprint';
import { computeNextQuarterHourHHMM } from '../../domain/timelineHelpers';
import type { RichTaskMeta } from '../../domain/taskMeta';
import { canStartTimelineItem, getTimelineItemPhase } from '../../domain/timelineExecution';
import type { QuickMovePreset } from '../../domain/quickReschedule';
import { SPRING_SNAPPY, triggerHaptic } from '../../lib/microInteractions';
import { BottomSheet } from '../primitives/BottomSheet';
import { TimePicker12h } from '../primitives/TimePicker12h';

export interface TaskEditPayload {
  title: string;
  priority: Priority;
  estimateMinutes: number;
  notes: string;
  scheduledDateKey?: string;
  startHHMM?: string;
  blockId?: string;
}

interface TaskDetailSheetProps {
  open: boolean;
  onClose: () => void;
  task: Task | null;
  block: ScheduleBlock | null;
  project: Project | null;
  meta: RichTaskMeta | null;
  nowMs?: number;
  isOnline: boolean;
  onSaveMeta: (taskId: string, nextMeta: RichTaskMeta) => void;
  onUpdateNotes: (taskId: string, notes: string) => void;
  onEditTask?: (taskId: string, payload: TaskEditPayload) => Promise<void> | void;
  onQuickReschedule?: (
    taskId: string,
    preset: QuickMovePreset,
    blockId?: string
  ) => Promise<void> | void;
  onToggleSubtask: (taskId: string, subtaskId: string, nextCompleted: boolean) => void;
  onAddSubtask: (taskId: string, title: string) => void;
  onStartFocus: (blockId: string) => void;
  onNeedMoreTime: (taskId: string) => void;
  onClearFromTimeline?: (taskId: string, blockId?: string) => void;
  onDeleteTask?: (taskId: string) => void;
}

const DURATION_OPTIONS = [15, 30, 45, 60, 90, 120] as const;

const PRIORITY_OPTIONS: Array<{ id: Priority; label: string }> = [
  { id: 'LOW', label: 'Low' },
  { id: 'MEDIUM', label: 'Medium' },
  { id: 'HIGH', label: 'High' },
];

export const TaskDetailSheet: React.FC<TaskDetailSheetProps> = ({
  open,
  onClose,
  task,
  block,
  project,
  meta,
  nowMs,
  isOnline,
  onSaveMeta,
  onUpdateNotes,
  onEditTask,
  onQuickReschedule,
  onToggleSubtask,
  onAddSubtask,
  onStartFocus,
  onNeedMoreTime,
  onClearFromTimeline,
  onDeleteTask,
}) => {
  const todayKey = useMemo(() => formatLocalDateKey(Date.now()), []);
  const tomorrowKey = useMemo(() => addDaysToDateKey(todayKey, 1), [todayKey]);

  const initialDateKey = useMemo(() => {
    if (block) return formatLocalDateKey(new Date(block.startAt).getTime());
    return task?.dueLocalDate || todayKey;
  }, [block, task?.dueLocalDate, todayKey]);

  const initialStartHHMM = useMemo(() => {
    if (block) {
      const d = new Date(block.startAt);
      return formatMinutesToHHMM(d.getHours() * 60 + d.getMinutes());
    }
    return computeNextQuarterHourHHMM(new Date(nowMs ?? Date.now()));
  }, [block, nowMs]);

  const [editing, setEditing] = useState(false);
  const [titleDraft, setTitleDraft] = useState(task?.title ?? '');
  const [priorityDraft, setPriorityDraft] = useState<Priority>(task?.priority ?? 'MEDIUM');
  const [durationDraft, setDurationDraft] = useState(task?.estimateMinutes ?? 30);
  const [dateKeyDraft, setDateKeyDraft] = useState(initialDateKey);
  const [startTimeDraft, setStartTimeDraft] = useState(initialStartHHMM);
  const [notesDraft, setNotesDraft] = useState(task?.notes ?? '');
  const [newStep, setNewStep] = useState('');
  const [saving, setSaving] = useState(false);
  const wasOpenRef = React.useRef(false);
  const loadedTaskIdRef = React.useRef<string | null>(null);

  React.useEffect(() => {
    const justOpened = open && !wasOpenRef.current;
    const taskChanged = open && task?.id && task.id !== loadedTaskIdRef.current;
    wasOpenRef.current = open;
    if (!open) {
      loadedTaskIdRef.current = null;
      return;
    }
    if (!justOpened && !taskChanged) return;

    loadedTaskIdRef.current = task?.id ?? null;
    setEditing(false);
    setTitleDraft(task?.title ?? '');
    setPriorityDraft(task?.priority ?? 'MEDIUM');
    setDurationDraft(task?.estimateMinutes ?? 30);
    setDateKeyDraft(initialDateKey);
    setStartTimeDraft(initialStartHHMM);
    setNotesDraft(task?.notes ?? '');
    setNewStep('');
  }, [task?.id, task?.title, task?.priority, task?.estimateMinutes, task?.notes, initialDateKey, initialStartHHMM, open]);

  if (!task || !meta) return null;

  const handleToggleAlert = () => {
    triggerHaptic('select');
    onSaveMeta(task.id, { alertEnabled: !meta.alertEnabled });
  };

  const handleSubmitStep = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newStep.trim();
    if (!clean) return;
    triggerHaptic('tap');
    onAddSubtask(task.id, clean);
    setNewStep('');
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = titleDraft.trim();
    if (!cleanTitle || !onEditTask) return;
    setSaving(true);
    try {
      triggerHaptic('success');
      await onEditTask(task.id, {
        title: cleanTitle,
        priority: priorityDraft,
        estimateMinutes: Math.max(5, Math.min(480, Math.round(durationDraft || 30))),
        notes: notesDraft.trim(),
        scheduledDateKey: dateKeyDraft,
        startHHMM: task.status !== 'COMPLETED' ? startTimeDraft : undefined,
        blockId: block?.id,
      });
      setEditing(false);
    } finally {
      setSaving(false);
    }
  };

  const completedSteps = task.subtasks.filter((s) => s.isCompleted).length;

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={editing ? 'Edit Task' : task.title}
      subtitle={`${project?.name ?? 'Inbox'} · ${formatDurationHuman(task.estimateMinutes)}${
        block ? ` · ${formatTimeShort(block.startAt)} - ${formatTimeShort(block.endAt)}` : ''
      }`}
    >
      {editing ? (
        <form onSubmit={(e) => void handleSaveEdit(e)} className="space-y-4" data-testid="task-edit-form">
          <div className="space-y-1.5">
            <label htmlFor="edit-task-title" className="block text-xs font-extrabold text-[#1A1B2E]">
              Task name
            </label>
            <input
              id="edit-task-title"
              type="text"
              required
              value={titleDraft}
              onChange={(e) => setTitleDraft(e.target.value)}
              className="w-full min-h-[44px] rounded-2xl bg-[#F7F6FF] border border-[#E5E2F5] focus:border-[#5B4BE7] focus:bg-white px-3.5 text-sm font-bold text-[#1A1B2E] outline-none transition"
            />
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs font-extrabold text-[#1A1B2E]">How long?</span>
            <div className="flex flex-wrap gap-1.5">
              {DURATION_OPTIONS.map((mins) => {
                const active = durationDraft === mins;
                return (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => {
                      triggerHaptic('select');
                      setDurationDraft(mins);
                    }}
                    className={`min-h-[34px] px-3 rounded-xl text-xs font-extrabold tabular-nums transition cursor-pointer ${
                      active
                        ? 'bg-[#5B4BE7] text-white shadow-2xs'
                        : 'bg-[#F4F3FB] text-[#52546E] hover:bg-[#EAE7FB]'
                    }`}
                  >
                    {formatDurationHuman(mins)}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs font-extrabold text-[#1A1B2E]">Priority</span>
            <div className="grid grid-cols-3 gap-1.5">
              {PRIORITY_OPTIONS.map((opt) => {
                const active = priorityDraft === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      triggerHaptic('select');
                      setPriorityDraft(opt.id);
                    }}
                    className={`min-h-[36px] rounded-xl text-xs font-extrabold border transition cursor-pointer ${
                      active
                        ? 'bg-[#FFF5D9] border-[#FBC94A] text-[#1A1B2E]'
                        : 'bg-[#F7F6FF] border-transparent text-[#52546E] hover:border-[#DCD6FA]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {task.status !== 'COMPLETED' && (() => {
            const previewStartMs =
              dateKeyToDayStartMs(dateKeyDraft || todayKey) +
              parseHHMMToMinutes(startTimeDraft) * 60_000;
            const previewEndMs =
              previewStartMs + Math.max(5, Math.min(480, Math.round(durationDraft || 30))) * 60_000;
            const currentNow = nowMs ?? Date.now();
            const isPreviewLiveNow = currentNow >= previewStartMs && currentNow < previewEndMs;

            return (
              <div className="rounded-2xl bg-[#F7F6FF] border border-[#E8E6F5] p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-xs font-extrabold text-[#1A1B2E] inline-flex items-center gap-1.5">
                    <CalendarDays className="w-3.5 h-3.5 text-[#5B4BE7]" />
                    <span>Date &amp; Start Time</span>
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setDateKeyDraft(todayKey)}
                      className={`min-h-[28px] px-2.5 rounded-lg text-[11px] font-extrabold transition cursor-pointer ${
                        dateKeyDraft === todayKey
                          ? 'bg-[#5B4BE7] text-white'
                          : 'bg-white text-[#52546E]'
                      }`}
                    >
                      Today
                    </button>
                    <button
                      type="button"
                      onClick={() => setDateKeyDraft(tomorrowKey)}
                      className={`min-h-[28px] px-2.5 rounded-lg text-[11px] font-extrabold transition cursor-pointer ${
                        dateKeyDraft === tomorrowKey
                          ? 'bg-[#5B4BE7] text-white'
                          : 'bg-white text-[#52546E]'
                      }`}
                    >
                      Tomorrow
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-center">
                  <input
                    type="date"
                    aria-label="Scheduled date"
                    value={dateKeyDraft}
                    onChange={(e) => e.target.value && setDateKeyDraft(e.target.value)}
                    className="w-full min-h-[38px] rounded-xl bg-white border border-[#E6E2F8] px-3 text-xs font-bold text-[#1A1B2E] tabular-nums outline-none"
                  />
                  <TimePicker12h
                    value={startTimeDraft}
                    onChange={setStartTimeDraft}
                    ariaLabelPrefix="Edited start time"
                  />
                </div>

                <div
                  data-testid="task-edit-range-preview"
                  className="flex items-center justify-between gap-2 text-[11px] font-bold text-[#52546E] tabular-nums"
                >
                  <span>
                    Time: {formatTimeShort(previewStartMs)} – {formatTimeShort(previewEndMs)}
                  </span>
                  {isPreviewLiveNow && (
                    <span className="text-[#4332C8] font-extrabold">
                      Active right now
                    </span>
                  )}
                </div>
              </div>
            );
          })()}

          <div className="space-y-1.5">
            <label htmlFor="edit-task-notes" className="block text-xs font-extrabold text-[#1A1B2E]">
              Notes
            </label>
            <textarea
              id="edit-task-notes"
              rows={2}
              value={notesDraft}
              onChange={(e) => setNotesDraft(e.target.value)}
              placeholder="Optional note or link..."
              className="w-full rounded-2xl bg-[#F7F6FF] border border-[#E6E3F4] focus:border-[#5B4BE7] focus:bg-white p-3 text-xs font-medium text-[#1A1B2E] outline-none resize-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="min-h-[44px] rounded-2xl bg-[#F4F3FB] hover:bg-[#EAE7F8] text-[#52546E] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>Cancel</span>
            </button>
            <motion.button
              type="submit"
              whileTap={{ scale: 0.97 }}
              transition={SPRING_SNAPPY}
              disabled={!titleDraft.trim() || saving || !isOnline}
              className="min-h-[44px] rounded-2xl bg-[#5B4BE7] hover:bg-[#4938D6] disabled:opacity-50 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shadow-sm transition cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" strokeWidth={3} />
              <span>{saving ? 'Saving...' : 'Save Changes'}</span>
            </motion.button>
          </div>
        </form>
      ) : (
        <div className="space-y-4">
          {/* Primary Action Row */}
          {(() => {
            const currentNowMs = nowMs ?? Date.now();
            const blockStartMs = block ? new Date(block.startAt).getTime() : 0;
            const blockEndMs = block ? new Date(block.endAt).getTime() : 0;
            const blockPhase = block
              ? getTimelineItemPhase(
                  {
                    startMs: blockStartMs,
                    endMs: blockEndMs,
                    isCompleted: task.status === 'COMPLETED' || block.status === 'COMPLETED',
                    isMissed: block.status === 'MISSED',
                  },
                  currentNowMs
                )
              : null;
            const canStartNow = block
              ? canStartTimelineItem(
                  {
                    startMs: blockStartMs,
                    endMs: blockEndMs,
                    isCompleted: task.status === 'COMPLETED' || block.status === 'COMPLETED',
                    isMissed: block.status === 'MISSED',
                  },
                  currentNowMs
                )
              : false;

            return (
              <div className="space-y-2">
                {block && blockPhase === 'UPCOMING' && (
                  <div
                    data-testid="task-detail-scheduled-notice"
                    className="rounded-2xl bg-[#F4F1FF] border border-[#DFDAFF] px-3.5 py-2.5 flex items-center gap-2 text-xs font-bold text-[#4332C8]"
                  >
                    <Bell className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      Scheduled for {formatTimeShort(blockStartMs)} · Starts automatically when due
                    </span>
                  </div>
                )}

                {block && blockPhase === 'MISSED' && (
                  <div
                    data-testid="task-detail-missed-notice"
                    className="rounded-2xl bg-[#FFF6DF] border border-[#F3E2B5] px-3.5 py-2.5 flex items-center gap-2 text-xs font-bold text-[#9A5B0F]"
                  >
                    <Clock className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      Skipped earlier · Tap Change time to put it back on today&apos;s plan
                    </span>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  {block && canStartNow && (
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.97 }}
                      transition={SPRING_SNAPPY}
                      onClick={() => {
                        triggerHaptic('tap');
                        onClose();
                        onStartFocus(block.id);
                      }}
                      className="flex-1 min-w-[130px] min-h-[44px] px-3 rounded-2xl bg-[#5B4BE7] hover:bg-[#4B3CD6] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shadow-sm transition cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5 fill-current shrink-0" />
                      <span>Open Focus</span>
                    </motion.button>
                  )}
                  {onEditTask && (
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.97 }}
                      transition={SPRING_SNAPPY}
                      onClick={() => {
                        triggerHaptic('tap');
                        if (blockPhase === 'MISSED') {
                          setDateKeyDraft(todayKey);
                        }
                        setEditing(true);
                      }}
                      data-testid="task-detail-edit-btn"
                      className={`${
                        !canStartNow ? 'flex-1' : ''
                      } min-h-[44px] px-3.5 rounded-2xl ${
                        blockPhase === 'MISSED'
                          ? 'bg-[#5B4BE7] hover:bg-[#4938D6] text-white shadow-sm'
                          : 'bg-[#ECE9FF] hover:bg-[#DFDAFF] text-[#4332C8]'
                      } text-xs font-extrabold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition cursor-pointer`}
                    >
                      <Pencil className="w-3.5 h-3.5 shrink-0" />
                      <span>{blockPhase === 'MISSED' ? 'Change time' : 'Edit'}</span>
                    </motion.button>
                  )}
                  {task.status !== 'COMPLETED' && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onNeedMoreTime(task.id);
                      }}
                      className="min-h-[44px] px-3.5 rounded-2xl bg-[#FFF5DC] hover:bg-[#FDEBA8] text-[#9A5B0F] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                      <span>Fix my day</span>
                    </button>
                  )}
                </div>

                {task.status !== 'COMPLETED' && onQuickReschedule && (
                  <div
                    data-testid="task-quick-move-row"
                    className="grid grid-cols-3 gap-1.5 pt-0.5"
                  >
                    {(
                      [
                        { preset: 'NEXT_OPEN' as const, label: 'Next open' },
                        { preset: 'PLUS_60M' as const, label: '+1 hour' },
                        { preset: 'TOMORROW' as const, label: 'Tomorrow' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.preset}
                        type="button"
                        disabled={!isOnline}
                        onClick={() => {
                          triggerHaptic('select');
                          void onQuickReschedule(task.id, opt.preset, block?.id);
                          onClose();
                        }}
                        className="min-h-[34px] px-2 rounded-xl bg-[#F4F2FF] hover:bg-[#E7E2FF] disabled:opacity-45 text-[#4332C8] text-[11px] font-extrabold transition cursor-pointer truncate"
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })()}

          {/* Time & Reminder Row */}
          <div className="rounded-2xl bg-[#F7F6FF] border border-[#E8E6F5] p-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-9 h-9 rounded-xl bg-white border border-[#E8E6F5] text-[#5B4BE7] flex items-center justify-center shrink-0">
                <Clock className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <div className="text-xs font-extrabold text-[#1A1B2E]">
                  {block
                    ? `${formatTimeShort(block.startAt)} - ${formatTimeShort(block.endAt)}`
                    : 'No time picked'}
                </div>
                <div className="text-[11px] font-semibold text-[#6A6C89]">
                  {meta.alertEnabled ? 'Alarm rings when due' : 'Reminder muted'}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleToggleAlert}
              className={`min-h-[36px] px-3 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap transition cursor-pointer ${
                meta.alertEnabled
                  ? 'bg-[#5B4BE7] text-white'
                  : 'bg-white border border-[#E0DCF5] text-[#6A6C89]'
              }`}
            >
              <Bell className="w-3.5 h-3.5 shrink-0" />
              <span>{meta.alertEnabled ? 'Alarm On' : 'Muted'}</span>
            </button>
          </div>

          {/* Small Steps Checklist */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-extrabold text-[#1A1B2E]">
                Small Steps ({completedSteps}/{task.subtasks.length})
              </h3>
            </div>

            {task.subtasks.length > 0 && (
              <div className="space-y-1.5">
                {task.subtasks.map((step) => (
                  <button
                    key={step.id}
                    type="button"
                    onClick={() => onToggleSubtask(task.id, step.id, !step.isCompleted)}
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-white border border-[#ECEAF7] hover:border-[#CFC8FA] flex items-center gap-2.5 text-left transition cursor-pointer"
                  >
                    <span
                      className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 transition ${
                        step.isCompleted
                          ? 'bg-[#1E7A4F] text-white'
                          : 'border-2 border-[#C7C2E5] bg-white'
                      }`}
                    >
                      {step.isCompleted && <Check className="w-3 h-3" strokeWidth={3} />}
                    </span>
                    <span
                      className={`text-xs font-bold flex-1 ${
                        step.isCompleted ? 'line-through text-[#8E90AA]' : 'text-[#1A1B2E]'
                      }`}
                    >
                      {step.title}
                    </span>
                  </button>
                ))}
              </div>
            )}

            <form onSubmit={handleSubmitStep} className="flex items-center gap-2">
              <input
                type="text"
                value={newStep}
                onChange={(e) => setNewStep(e.target.value)}
                placeholder="Add a small step..."
                className="flex-1 min-w-0 min-h-[42px] rounded-xl bg-[#F7F6FF] border border-[#E6E3F4] focus:border-[#5B4BE7] focus:bg-white px-3 text-xs font-semibold text-[#1A1B2E] outline-none"
              />
              <button
                type="submit"
                disabled={!newStep.trim()}
                aria-label="Add step"
                className="w-11 h-11 rounded-xl bg-[#ECE9FF] hover:bg-[#DFDAFF] disabled:opacity-45 text-[#4332C8] flex items-center justify-center shrink-0 transition cursor-pointer"
              >
                <Plus className="w-4 h-4" />
              </button>
            </form>
          </div>

          {/* Notes */}
          <div className="space-y-1.5">
            <label htmlFor="task-detail-notes" className="text-xs font-extrabold text-[#1A1B2E]">
              Notes
            </label>
            <textarea
              id="task-detail-notes"
              rows={3}
              value={notesDraft}
              onChange={(e) => setNotesDraft(e.target.value)}
              onBlur={() => {
                if (notesDraft.trim() !== (task.notes ?? '').trim()) {
                  onUpdateNotes(task.id, notesDraft.trim());
                }
              }}
              placeholder="Write a quick reminder or link for yourself..."
              className="w-full rounded-2xl bg-[#F7F6FF] border border-[#E6E3F4] focus:border-[#5B4BE7] focus:bg-white p-3 text-xs font-medium text-[#1A1B2E] outline-none resize-none"
            />
          </div>

          {/* Clear from Timeline & Delete Task */}
          {(onClearFromTimeline || onDeleteTask) && (
            <div className="pt-2 border-t border-[#F0EFFA] space-y-2">
              <div className={`grid gap-2 ${block && onClearFromTimeline && onDeleteTask ? 'grid-cols-2' : 'grid-cols-1'}`}>
                {block && onClearFromTimeline && task.status !== 'COMPLETED' && (
                  <button
                    type="button"
                    data-testid="task-detail-clear-timeline-btn"
                    disabled={!isOnline}
                    onClick={() => {
                      triggerHaptic('select');
                      onClearFromTimeline(task.id, block.id);
                      onClose();
                    }}
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#F4F2FF] hover:bg-[#E7E2FF] text-xs font-extrabold text-[#4332C8] disabled:opacity-45 inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5 shrink-0" />
                    <span>Take off today&apos;s plan</span>
                  </button>
                )}
                {onDeleteTask && (
                  <button
                    type="button"
                    data-testid="task-detail-delete-btn"
                    disabled={!isOnline}
                    onClick={() => {
                      onDeleteTask(task.id);
                      onClose();
                    }}
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#FEF2F2] hover:bg-[#FDE2E2] text-xs font-extrabold text-[#C63636] disabled:opacity-45 inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5 shrink-0" />
                    <span>Delete Task</span>
                  </button>
                )}
              </div>
              {block && onClearFromTimeline && task.status !== 'COMPLETED' && (
                <p className="text-[11px] text-[#767894] text-center">
                  This moves the task back to your waiting list without deleting it.
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </BottomSheet>
  );
};
