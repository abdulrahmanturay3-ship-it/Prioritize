import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  CalendarPlus,
  Check,
  Clock,
  FolderKanban,
  Inbox,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type {
  DeadlineKind,
  Priority,
  Project,
  ScheduleBlock,
  Task,
} from '../../domain/types';
import { formatDurationHuman, formatTimeShort } from '../../domain/scheduler';
import { BottomSheet } from '../primitives/BottomSheet';

export type PlanSegment = 'INBOX' | 'LISTS';

interface PlanViewProps {
  projects: Project[];
  tasks: Task[];
  blocks: ScheduleBlock[];
  todayKey: string;
  isOnline: boolean;
  initialSegment?: PlanSegment;
  embedded?: boolean;
  onPlanTaskToday: (taskId: string) => void;
  onCompleteTask: (taskId: string) => void;
  onClearTaskFromTimeline?: (taskId: string, blockId?: string) => void;
  onDeleteTask: (taskId: string) => void;
  onCreateProject: (name: string, colorToken: Project['colorToken']) => Promise<void>;
  onDeleteProject: (projectId: string) => Promise<void>;
  onCreateQuickTask: (payload: {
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
  }) => Promise<void>;
  onOpenTaskDetail: (taskId: string, blockId?: string) => void;
  onOpenCapture: (defaultProjectId?: string) => void;
}

const COLOR_TOKENS: Array<{ id: Project['colorToken']; label: string; dot: string }> = [
  { id: 'periwinkle', label: 'Indigo', dot: 'bg-[#5B4BE7]' },
  { id: 'cream', label: 'Amber', dot: 'bg-[#E5A926]' },
  { id: 'lavender', label: 'Violet', dot: 'bg-[#8B6CE8]' },
  { id: 'white', label: 'Slate', dot: 'bg-[#64748B]' },
];

export const PlanView: React.FC<PlanViewProps> = ({
  projects,
  tasks,
  blocks,
  todayKey,
  isOnline,
  initialSegment = 'INBOX',
  embedded = false,
  onPlanTaskToday,
  onCompleteTask,
  onClearTaskFromTimeline,
  onDeleteTask,
  onCreateProject,
  onDeleteProject,
  onCreateQuickTask,
  onOpenTaskDetail,
  onOpenCapture,
}) => {
  const [segment, setSegment] = useState<PlanSegment>(initialSegment);
  const [selectedListId, setSelectedListId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  // Quick inline task capture
  const [quickTitle, setQuickTitle] = useState('');
  const [quickMins, setQuickMins] = useState(30);
  const [quickSaving, setQuickSaving] = useState(false);

  // Create custom list modal
  const [showNewListModal, setShowNewListModal] = useState(false);
  const [newListName, setNewListName] = useState('');
  const [newListColor, setNewListColor] = useState<Project['colorToken']>('periwinkle');
  const [creatingList, setCreatingList] = useState(false);
  const [confirmDeleteListId, setConfirmDeleteListId] = useState<string | null>(null);

  const inboxProject = projects.find((p) => p.isInbox) ?? projects[0];
  const customLists = useMemo(
    () => projects.filter((p) => !p.isInbox),
    [projects]
  );

  const activeBlockByTaskId = useMemo(() => {
    const map = new Map<string, ScheduleBlock>();
    for (const blk of blocks) {
      if (blk.status === 'SCHEDULED' || blk.status === 'IN_PROGRESS') {
        map.set(blk.taskId, blk);
      }
    }
    return map;
  }, [blocks]);

  const unscheduledTasks = useMemo(() => {
    return tasks
      .filter(
        (t) =>
          t.status !== 'COMPLETED' &&
          t.status !== 'ARCHIVED' &&
          !activeBlockByTaskId.has(t.id)
      )
      .sort((a, b) => {
        const rank = { HIGH: 0, MEDIUM: 1, LOW: 2 };
        return rank[a.priority] - rank[b.priority];
      });
  }, [tasks, activeBlockByTaskId]);

  const scheduledTasks = useMemo(
    () =>
      tasks.filter(
        (t) =>
          t.status !== 'COMPLETED' &&
          t.status !== 'ARCHIVED' &&
          activeBlockByTaskId.has(t.id)
      ),
    [tasks, activeBlockByTaskId]
  );

  const completedTasksCount = useMemo(
    () => tasks.filter((t) => t.status === 'COMPLETED').length,
    [tasks]
  );

  const enrichedLists = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return customLists
      .map((list) => {
        const listTasks = tasks.filter(
          (t) => t.projectId === list.id && t.status !== 'ARCHIVED'
        );
        const openTasks = listTasks.filter((t) => t.status !== 'COMPLETED');
        const doneTasks = listTasks.filter((t) => t.status === 'COMPLETED');
        const pct =
          listTasks.length === 0
            ? 0
            : Math.round((doneTasks.length / listTasks.length) * 100);
        return { list, listTasks, openTasks, doneTasks, pct };
      })
      .filter((item) => {
        if (!q) return true;
        return (
          item.list.name.toLowerCase().includes(q) ||
          item.openTasks.some((t) => t.title.toLowerCase().includes(q))
        );
      });
  }, [customLists, tasks, searchQuery]);

  const handleQuickAdd = async (e: React.FormEvent, targetProjectId: string) => {
    e.preventDefault();
    const clean = quickTitle.trim();
    if (!clean || !isOnline) return;
    setQuickSaving(true);
    try {
      await onCreateQuickTask({
        title: clean,
        notes: '',
        projectId: targetProjectId,
        priority: 'MEDIUM',
        estimateMinutes: quickMins,
        splittable: false,
        deadlineKind: 'NONE',
        scheduleNow: false,
        scheduledDateKey: todayKey,
        alertEnabled: true,
      });
      setQuickTitle('');
    } finally {
      setQuickSaving(false);
    }
  };

  const handleCreateList = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newListName.trim();
    if (!clean || !isOnline) return;
    setCreatingList(true);
    try {
      await onCreateProject(clean, newListColor);
      setNewListName('');
      setShowNewListModal(false);
    } finally {
      setCreatingList(false);
    }
  };

  // Drill-down inside a custom list
  const selectedList = selectedListId
    ? projects.find((p) => p.id === selectedListId) ?? null
    : null;

  if (selectedList) {
    const listTasks = tasks.filter(
      (t) => t.projectId === selectedList.id && t.status !== 'ARCHIVED'
    );
    const openListTasks = listTasks.filter((t) => t.status !== 'COMPLETED');
    const doneListTasks = listTasks.filter((t) => t.status === 'COMPLETED');

    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setSelectedListId(null)}
              aria-label="Back to lists"
              className="w-10 h-10 rounded-full bg-white border border-[#E8E6F5] text-[#1A1B2E] flex items-center justify-center shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <h1 className="text-xl font-extrabold text-[#1A1B2E] truncate">
                {selectedList.name}
              </h1>
              <p className="text-xs text-[#6A6C89] tabular-nums">
                {openListTasks.length} open · {doneListTasks.length} done
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={!isOnline}
              onClick={() => onOpenCapture(selectedList.id)}
              className="min-h-[38px] px-3.5 rounded-full bg-[#5B4BE7] hover:bg-[#4938D6] disabled:opacity-50 text-white text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Task</span>
            </button>
            {!selectedList.isInbox && (
              <button
                type="button"
                disabled={!isOnline}
                aria-label={`Delete list ${selectedList.name}`}
                onClick={async () => {
                  await onDeleteProject(selectedList.id);
                  setSelectedListId(null);
                }}
                className="min-h-[38px] px-3 rounded-full bg-[#FDECEC] hover:bg-[#FAD6D6] text-[#C63636] text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete</span>
              </button>
            )}
          </div>
        </div>

        {/* Inline add inside list */}
        <form
          onSubmit={(e) => void handleQuickAdd(e, selectedList.id)}
          className="rounded-[22px] bg-white border border-[#E6E2F8] p-3 flex items-center gap-2"
        >
          <input
            type="text"
            value={quickTitle}
            onChange={(e) => setQuickTitle(e.target.value)}
            disabled={!isOnline}
            placeholder={`Add a task to ${selectedList.name}...`}
            aria-label={`Add a task to ${selectedList.name}`}
            className="flex-1 min-w-0 rounded-xl bg-[#F7F6FF] border border-[#E4DFF8] focus:border-[#5B4BE7] px-3.5 py-2.5 text-xs font-semibold text-[#1A1B2E] outline-none"
          />
          <button
            type="submit"
            disabled={!isOnline || quickSaving || !quickTitle.trim()}
            className="min-h-[40px] px-4 rounded-xl bg-[#FBC94A] hover:bg-[#F5BE32] disabled:opacity-45 text-[#1A1B2E] text-xs font-extrabold shrink-0 cursor-pointer"
          >
            Add
          </button>
        </form>

        {listTasks.length === 0 ? (
          <div className="rounded-[22px] bg-white border border-dashed border-[#D8D3F8] p-8 text-center space-y-2">
            <p className="text-sm font-extrabold text-[#1A1B2E]">No tasks in this list yet</p>
            <p className="text-xs text-[#6A6C89]">Type above to add your first task.</p>
          </div>
        ) : (
          <div className="space-y-2">
            {listTasks.map((t) => {
              const blk = activeBlockByTaskId.get(t.id);
              const isDone = t.status === 'COMPLETED';
              return (
                <div
                  key={t.id}
                  className="rounded-2xl bg-white border border-[#E8E6F5] px-3.5 py-3 flex items-center justify-between gap-2.5"
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <button
                      type="button"
                      disabled={isDone}
                      aria-label={`Complete ${t.title}`}
                      onClick={() => onCompleteTask(t.id)}
                      className="w-10 h-10 -ml-2 rounded-full flex items-center justify-center shrink-0 transition cursor-pointer disabled:cursor-default group"
                    >
                      <span
                        className={`w-6 h-6 rounded-full border-2 flex items-center justify-center transition ${
                          isDone
                            ? 'bg-[#1E7A4F] border-[#1E7A4F] text-white'
                            : 'border-[#CFCBE8] group-hover:border-[#5B4BE7] text-transparent group-hover:text-[#5B4BE7]'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" strokeWidth={3} />
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenTaskDetail(t.id, blk?.id)}
                      className="min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <div
                        className={`text-sm font-bold truncate ${
                          isDone ? 'line-through text-[#8486A1]' : 'text-[#1A1B2E]'
                        }`}
                      >
                        {t.title}
                      </div>
                      <div className="text-[11px] font-semibold text-[#6A6C89] tabular-nums">
                        {formatDurationHuman(t.estimateMinutes)}
                        {blk ? ` · Today at ${formatTimeShort(blk.startAt)}` : ''}
                      </div>
                    </button>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {!isDone && !blk && (
                      <button
                        type="button"
                        disabled={!isOnline}
                        onClick={() => onPlanTaskToday(t.id)}
                        className="min-h-[32px] px-2.5 rounded-xl bg-[#ECE9FF] hover:bg-[#DDD7FF] text-[#4332C8] text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <CalendarPlus className="w-3 h-3" />
                        <span>Today</span>
                      </button>
                    )}
                    {!isDone && blk && onClearTaskFromTimeline && (
                      <button
                        type="button"
                        disabled={!isOnline}
                        aria-label={`Clear ${t.title} from timeline`}
                        title="Clear from timeline"
                        onClick={() => onClearTaskFromTimeline(t.id, blk.id)}
                        className="min-h-[32px] px-2.5 rounded-xl bg-[#F4F2FF] hover:bg-[#E7E2FF] text-[#4332C8] text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                        <span>Clear</span>
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={!isOnline}
                      aria-label={`Edit ${t.title}`}
                      onClick={() => onOpenTaskDetail(t.id, blk?.id)}
                      className="w-8 h-8 rounded-full text-[#767894] hover:text-[#4332C8] hover:bg-[#ECE9FF] flex items-center justify-center transition cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={!isOnline}
                      aria-label={`Delete ${t.title}`}
                      onClick={() => onDeleteTask(t.id)}
                      className="w-8 h-8 rounded-full text-[#767894] hover:text-[#C63636] hover:bg-[#FDECEC] flex items-center justify-center transition cursor-pointer"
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
    );
  }

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0 flex-1">
          {embedded ? (
            <h2 className="text-base font-extrabold text-[#1A1B2E] tracking-tight">
              Inbox &amp; Lists
            </h2>
          ) : (
            <h1 className="text-2xl font-extrabold text-[#1A1B2E] tracking-tight">Tasks</h1>
          )}
          <p className="text-xs text-[#52546E] mt-0.5 tabular-nums truncate">
            {unscheduledTasks.length} in inbox · {scheduledTasks.length} scheduled · {completedTasksCount} done
          </p>
        </div>

        {(!embedded || segment === 'LISTS') && (
          <button
            type="button"
            disabled={!isOnline}
            onClick={() => {
              if (segment === 'LISTS') setShowNewListModal(true);
              else onOpenCapture();
            }}
            className="min-h-[38px] bg-[#5B4BE7] hover:bg-[#4938D6] disabled:opacity-50 text-white text-xs font-extrabold px-3.5 py-2 rounded-xl inline-flex items-center gap-1.5 shadow-xs transition cursor-pointer shrink-0 whitespace-nowrap"
          >
            <Plus className="w-4 h-4 shrink-0" strokeWidth={2.5} />
            <span>{segment === 'LISTS' ? 'New List' : 'Add Task'}</span>
          </button>
        )}
      </div>

      {/* 2 Clean Tabs: Inbox | Lists */}
      <div
        role="tablist"
        aria-label="Task views"
        className="grid grid-cols-2 bg-[#EFEFFA] p-1 rounded-2xl gap-1"
      >
        {(
          [
            { id: 'INBOX', label: `Inbox (${unscheduledTasks.length})` },
            { id: 'LISTS', label: `Lists (${customLists.length})` },
          ] as const
        ).map((tab) => {
          const active = segment === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSegment(tab.id)}
              className={`min-h-[38px] rounded-xl text-xs font-extrabold transition px-3 truncate cursor-pointer ${
                active
                  ? 'bg-white text-[#4332C8] shadow-xs'
                  : 'text-[#52546E] hover:text-[#1A1B2E]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: INBOX & ALL TASKS */}
      {segment === 'INBOX' && (
        <div className="space-y-4">
          {inboxProject && (
            <form
              onSubmit={(e) => void handleQuickAdd(e, inboxProject.id)}
              className="rounded-[22px] bg-white border border-[#E6E2F8] p-3.5 space-y-2.5 shadow-2xs"
            >
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={quickTitle}
                  onChange={(e) => setQuickTitle(e.target.value)}
                  disabled={!isOnline}
                  placeholder="Add a task to your inbox..."
                  aria-label="Add a task to your inbox"
                  className="flex-1 min-w-0 rounded-xl bg-[#F7F6FF] border border-[#E4DFF8] focus:border-[#5B4BE7] px-3.5 py-2.5 text-xs font-semibold text-[#1A1B2E] outline-none"
                />
                <button
                  type="submit"
                  disabled={!isOnline || quickSaving || !quickTitle.trim()}
                  className="min-h-[40px] px-4 rounded-xl bg-[#FBC94A] hover:bg-[#F5BE32] disabled:opacity-45 text-[#1A1B2E] text-xs font-extrabold shrink-0 transition cursor-pointer"
                >
                  Add
                </button>
              </div>
              <div className="flex items-center gap-1.5 flex-wrap">
                {[15, 30, 60, 120].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setQuickMins(m)}
                    className={`min-h-[36px] min-w-[44px] px-3 rounded-full text-xs font-extrabold tabular-nums transition cursor-pointer ${
                      quickMins === m
                        ? 'bg-[#5B4BE7] text-white'
                        : 'bg-[#F7F6FF] text-[#52546E]'
                    }`}
                  >
                    {formatDurationHuman(m)}
                  </button>
                ))}
              </div>
            </form>
          )}

          {/* Waiting List Tasks */}
          <div className="space-y-2">
            <h2 className="text-xs font-extrabold text-[#52546E] px-1">
              No time picked yet ({unscheduledTasks.length})
            </h2>

            {unscheduledTasks.length === 0 ? (
              <div className="rounded-[22px] bg-white border border-[#E8E6F5] p-6 text-center space-y-1.5">
                <Inbox className="w-6 h-6 text-[#A3A1C2] mx-auto" />
                <div className="text-sm font-extrabold text-[#1A1B2E]">Inbox is clear</div>
                <p className="text-xs text-[#6A6C89]">
                  Drop any task above and move it onto Today whenever you are ready.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {unscheduledTasks.map((t) => {
                  const proj = projects.find((p) => p.id === t.projectId);
                  return (
                    <div
                      key={t.id}
                      className="rounded-2xl bg-white border border-[#E8E6F5] px-3.5 py-3 flex items-center justify-between gap-2.5"
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <button
                          type="button"
                          aria-label={`Complete ${t.title}`}
                          onClick={() => onCompleteTask(t.id)}
                          className="w-10 h-10 -ml-2 rounded-full flex items-center justify-center shrink-0 transition cursor-pointer group"
                        >
                          <span className="w-6 h-6 rounded-full border-2 border-[#CFCBE8] group-hover:border-[#5B4BE7] text-transparent group-hover:text-[#5B4BE7] flex items-center justify-center transition">
                            <Check className="w-3.5 h-3.5" strokeWidth={3} />
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenTaskDetail(t.id)}
                          className="min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <div className="text-sm font-bold text-[#1A1B2E] truncate">{t.title}</div>
                          <div className="text-[11px] font-semibold text-[#6A6C89] tabular-nums">
                            {formatDurationHuman(t.estimateMinutes)}
                            {proj && !proj.isInbox ? ` · ${proj.name}` : ''}
                          </div>
                        </button>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={!isOnline}
                          onClick={() => onPlanTaskToday(t.id)}
                          className="min-h-[38px] px-3 rounded-xl bg-[#ECE9FF] hover:bg-[#DDD7FF] text-[#4332C8] text-[11px] font-extrabold inline-flex items-center gap-1 transition cursor-pointer"
                        >
                          <CalendarPlus className="w-3.5 h-3.5" />
                          <span>Today</span>
                        </button>
                        <button
                          type="button"
                          disabled={!isOnline}
                          aria-label={`Delete ${t.title}`}
                          onClick={() => onDeleteTask(t.id)}
                          className="w-10 h-10 rounded-full text-[#767894] hover:text-[#C63636] hover:bg-[#FDECEC] flex items-center justify-center transition cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Currently Scheduled Tasks */}
          {scheduledTasks.length > 0 && (
            <div className="space-y-2 pt-1">
              <h2 className="text-xs font-extrabold text-[#52546E] px-1">
                On Today&apos;s Plan ({scheduledTasks.length})
              </h2>
              <div className="space-y-2">
                {scheduledTasks.map((t) => {
                  const blk = activeBlockByTaskId.get(t.id);
                  return (
                    <div
                      key={t.id}
                      className="rounded-2xl bg-white border border-[#E8E6F5] px-3.5 py-3 flex items-center justify-between gap-2.5"
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <button
                          type="button"
                          aria-label={`Complete ${t.title}`}
                          onClick={() => onCompleteTask(t.id)}
                          className="w-10 h-10 -ml-2 rounded-full flex items-center justify-center shrink-0 transition cursor-pointer group"
                        >
                          <span className="w-6 h-6 rounded-full border-2 border-[#CFCBE8] group-hover:border-[#5B4BE7] text-transparent group-hover:text-[#5B4BE7] flex items-center justify-center transition">
                            <Check className="w-3.5 h-3.5" strokeWidth={3} />
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenTaskDetail(t.id, blk?.id)}
                          className="min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <div className="text-sm font-bold text-[#1A1B2E] truncate">{t.title}</div>
                          <div className="text-[11px] font-semibold text-[#5B4BE7] flex items-center gap-1 tabular-nums min-w-0">
                            <Clock className="w-3 h-3 shrink-0" />
                            <span className="truncate">
                              {blk ? `${formatTimeShort(blk.startAt)} · ` : ''}
                              {formatDurationHuman(t.estimateMinutes)}
                            </span>
                          </div>
                        </button>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {blk && onClearTaskFromTimeline && (
                          <button
                            type="button"
                            disabled={!isOnline}
                            aria-label={`Take ${t.title} off today's plan`}
                            title="Move back to waiting list"
                            onClick={() => onClearTaskFromTimeline(t.id, blk.id)}
                            className="min-h-[38px] px-3 rounded-xl bg-[#F4F2FF] hover:bg-[#E7E2FF] text-[#4332C8] text-[11px] font-extrabold inline-flex items-center gap-1 transition cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                            <span>Clear</span>
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={!isOnline}
                          aria-label={`Delete ${t.title}`}
                          onClick={() => onDeleteTask(t.id)}
                          className="w-8 h-8 rounded-full text-[#767894] hover:text-[#C63636] hover:bg-[#FDECEC] flex items-center justify-center transition cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: USER-CREATED LISTS ONLY */}
      {segment === 'LISTS' && (
        <div className="space-y-3.5">
          {customLists.length > 0 && (
            <div className="relative">
              <Search className="w-4 h-4 text-[#8486A1] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search lists..."
                aria-label="Search lists"
                className="w-full min-h-[42px] rounded-2xl bg-white border border-[#E8E6F5] focus:border-[#5B4BE7] pl-10 pr-4 text-xs font-semibold text-[#1A1B2E] outline-none"
              />
            </div>
          )}

          {customLists.length === 0 ? (
            <div className="rounded-[24px] bg-white border border-dashed border-[#D8D3F8] p-8 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-[#F1EEFF] text-[#5B4BE7] flex items-center justify-center mx-auto">
                <FolderKanban className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h2 className="text-base font-extrabold text-[#1A1B2E]">No lists yet</h2>
                <p className="text-xs text-[#52546E] max-w-xs mx-auto leading-relaxed">
                  Only lists you create appear here. Group tasks into Work, Personal, or Groceries whenever you want.
                </p>
              </div>
              <button
                type="button"
                disabled={!isOnline}
                onClick={() => setShowNewListModal(true)}
                className="min-h-[44px] px-5 rounded-2xl bg-[#5B4BE7] hover:bg-[#4938D6] disabled:opacity-50 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-sm transition cursor-pointer"
              >
                <Plus className="w-4 h-4" strokeWidth={2.5} />
                <span>Create List</span>
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {enrichedLists.map(({ list, openTasks, doneTasks, pct }) => {
                const isConfirming = confirmDeleteListId === list.id;
                return (
                  <div
                    key={list.id}
                    className="rounded-[22px] bg-white border border-[#E8E6F5] p-4 space-y-3 shadow-2xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedListId(list.id)}
                        className="min-w-0 flex-1 text-left cursor-pointer"
                      >
                        <div className="flex items-center gap-2">
                          <FolderKanban className="w-4 h-4 text-[#5B4BE7] shrink-0" />
                          <span className="text-sm font-extrabold text-[#1A1B2E] truncate">
                            {list.name}
                          </span>
                        </div>
                        <div className="text-xs text-[#6A6C89] mt-0.5 tabular-nums">
                          {openTasks.length === 0 && doneTasks.length === 0
                            ? 'No tasks yet'
                            : `${openTasks.length} open · ${doneTasks.length} done`}
                        </div>
                      </button>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-xs font-extrabold text-[#4332C8] tabular-nums">
                          {pct}%
                        </span>
                        {isConfirming ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={async () => {
                                await onDeleteProject(list.id);
                                setConfirmDeleteListId(null);
                              }}
                              className="min-h-[30px] px-2.5 rounded-lg bg-[#C63636] text-white text-[11px] font-extrabold cursor-pointer"
                            >
                              Remove
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteListId(null)}
                              className="min-h-[30px] px-2 rounded-lg bg-[#F2F0FA] text-[#52546E] text-[11px] font-bold cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={!isOnline}
                            aria-label={`Delete list ${list.name}`}
                            onClick={() => {
                              if (openTasks.length === 0 && doneTasks.length === 0) {
                                void onDeleteProject(list.id);
                              } else {
                                setConfirmDeleteListId(list.id);
                              }
                            }}
                            className="w-8 h-8 rounded-full text-[#767894] hover:text-[#C63636] hover:bg-[#FDECEC] flex items-center justify-center transition cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="h-1.5 rounded-full bg-[#EFEFFA] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#5B4BE7] transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <span className="text-xs text-[#6A6C89] truncate">
                        {openTasks[0] ? `Next: ${openTasks[0].title}` : 'No open tasks yet.'}
                      </span>
                      <button
                        type="button"
                        disabled={!isOnline}
                        onClick={() => onOpenCapture(list.id)}
                        className="min-h-[32px] px-3 rounded-full bg-[#F3F1FF] hover:bg-[#E7E2FF] text-[#4332C8] text-[11px] font-extrabold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Add</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Create New List Sheet */}
      <BottomSheet
        open={showNewListModal}
        onClose={() => setShowNewListModal(false)}
        title="New List"
        subtitle="Organize related tasks in one clean place."
      >
        <form onSubmit={(e) => void handleCreateList(e)} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="new-list-name" className="block text-xs font-extrabold text-[#1A1B2E]">
              List name
            </label>
            <input
              id="new-list-name"
              type="text"
              required
              autoFocus
              value={newListName}
              onChange={(e) => setNewListName(e.target.value)}
              placeholder="e.g. Work, Errands, Study"
              className="w-full min-h-[46px] rounded-2xl bg-[#F7F6FF] border border-[#E4DFF8] focus:border-[#5B4BE7] px-4 text-sm font-semibold text-[#1A1B2E] outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <div className="text-xs font-extrabold text-[#1A1B2E]">Color</div>
            <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
              {COLOR_TOKENS.map((c) => {
                const active = newListColor === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setNewListColor(c.id)}
                    className={`min-h-[40px] px-1.5 rounded-xl border text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                      active
                        ? 'border-[#5B4BE7] bg-[#F4F1FF] text-[#4332C8]'
                        : 'border-[#E8E6F5] bg-white text-[#52546E]'
                    }`}
                  >
                    <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${c.dot}`} />
                    <span className="truncate">{c.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="submit"
            disabled={creatingList || !newListName.trim()}
            className="w-full min-h-[48px] rounded-2xl bg-[#5B4BE7] hover:bg-[#4938D6] disabled:opacity-50 text-white text-sm font-extrabold transition cursor-pointer"
          >
            {creatingList ? 'Creating...' : 'Create List'}
          </button>
        </form>
      </BottomSheet>
    </div>
  );
};
