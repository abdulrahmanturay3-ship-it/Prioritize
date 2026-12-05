import React, { useState } from 'react';
import {
  Bell,
  Check,
  Clock,
  Play,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import type { Project, ScheduleBlock, Task } from '../../domain/types';
import { formatTimeShort } from '../../domain/scheduler';
import type { RichTaskMeta } from '../../domain/taskMeta';
import { BottomSheet } from '../primitives/BottomSheet';

interface TaskDetailSheetProps {
  open: boolean;
  onClose: () => void;
  task: Task | null;
  block: ScheduleBlock | null;
  project: Project | null;
  meta: RichTaskMeta | null;
  isOnline: boolean;
  onSaveMeta: (taskId: string, nextMeta: RichTaskMeta) => void;
  onUpdateNotes: (taskId: string, notes: string) => void;
  onToggleSubtask: (taskId: string, subtaskId: string, nextCompleted: boolean) => void;
  onAddSubtask: (taskId: string, title: string) => void;
  onStartFocus: (blockId: string) => void;
  onNeedMoreTime: (taskId: string) => void;
  onDeleteTask?: (taskId: string) => void;
}

export const TaskDetailSheet: React.FC<TaskDetailSheetProps> = ({
  open,
  onClose,
  task,
  block,
  project,
  meta,
  isOnline,
  onSaveMeta,
  onUpdateNotes,
  onToggleSubtask,
  onAddSubtask,
  onStartFocus,
  onNeedMoreTime,
  onDeleteTask,
}) => {
  const [notesDraft, setNotesDraft] = useState(task?.notes ?? '');
  const [newStep, setNewStep] = useState('');

  React.useEffect(() => {
    setNotesDraft(task?.notes ?? '');
    setNewStep('');
  }, [task?.id, task?.notes, open]);

  if (!task || !meta) return null;

  const handleToggleAlert = () => {
    onSaveMeta(task.id, { alertEnabled: !meta.alertEnabled });
  };

  const handleSubmitStep = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newStep.trim();
    if (!clean) return;
    onAddSubtask(task.id, clean);
    setNewStep('');
  };

  const completedSteps = task.subtasks.filter((s) => s.isCompleted).length;

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={task.title}
      subtitle={`${project?.name ?? 'Inbox'} · ${task.estimateMinutes} min${
        block ? ` · ${formatTimeShort(block.startAt)} - ${formatTimeShort(block.endAt)}` : ''
      }`}
    >
      <div className="space-y-4">
        {/* Primary Action Row */}
        <div className="flex flex-wrap items-center gap-2">
          {block && task.status !== 'COMPLETED' && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onStartFocus(block.id);
              }}
              className="flex-1 min-w-[140px] min-h-[44px] px-3 rounded-2xl bg-[#5B4BE7] hover:bg-[#4B3CD6] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shadow-sm transition cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-current shrink-0" />
              <span>Start Focus Timer</span>
            </button>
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
              <span>Move / More Time</span>
            </button>
          )}
        </div>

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
                  : 'Unscheduled'}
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

        {/* Delete Task */}
        {onDeleteTask && (
          <div className="pt-1 border-t border-[#F0EFFA]">
            <button
              type="button"
              disabled={!isOnline}
              onClick={() => {
                onDeleteTask(task.id);
                onClose();
              }}
              className="w-full min-h-[42px] rounded-xl text-xs font-extrabold text-[#C63636] hover:bg-[#FDECEC] disabled:opacity-45 inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete Task</span>
            </button>
          </div>
        )}
      </div>
    </BottomSheet>
  );
};
