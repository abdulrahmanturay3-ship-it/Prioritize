import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  CalendarClock,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  FastForward,
  MessageSquarePlus,
  Pencil,
  RotateCcw,
  X,
} from 'lucide-react';
import { MISSED_CHECKIN_REASONS } from '../domain/timelineExecution';
import { formatDurationHuman, formatTimeShort } from '../domain/scheduler';
import type { QuickMovePreset } from '../domain/quickReschedule';
import { extractMinutesFromHHMM, formatWhileAwayPrompt } from '../domain/rhythmCheckIn';
import { SPRING_SNAPPY, triggerHaptic } from '../lib/microInteractions';
import { playSfx } from '../lib/appSfx';
import { getCheckInSnoozed, setCheckInSnoozed } from '../domain/executionSessionCache';

export interface CheckInQueueItem {
  id: string;
  kind: 'BLOCK' | 'EVENT' | 'REPEAT';
  title: string;
  startMs: number;
  endMs: number;
  durationMinutes: number;
  blockId?: string;
  taskId?: string;
  routineKey?: string;
  routineId?: string;
  isRecharge?: boolean;
}

export interface CheckInEditUpdates {
  title: string;
  startMinutes: number;
}

interface ConversationalCheckInCardProps {
  queue: CheckInQueueItem[];
  dayKey?: string;
  onConfirmDone: (item: CheckInQueueItem) => void;
  onConfirmDoneAtTime?: (item: CheckInQueueItem, actualMinutes: number) => void;
  onConfirmMissed: (
    item: CheckInQueueItem,
    reason: string,
    customNote: string,
    action: 'SET_ASIDE' | 'RESCHEDULE'
  ) => void;
  onQuickMove?: (item: CheckInQueueItem, preset: QuickMovePreset) => void;
  onEditEvent?: (eventId: string) => void;
  onEditItem?: (item: CheckInQueueItem, updates: CheckInEditUpdates) => Promise<void> | void;
  onOpenFullEditor?: (item: CheckInQueueItem) => void;
}

type InlineDrawer = 'NONE' | 'MOVE' | 'WHY' | 'ACTUAL_TIME' | 'EDIT';

function msToHHMM(ms: number): string {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function getLocalTodayKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export const ConversationalCheckInCard: React.FC<ConversationalCheckInCardProps> = ({
  queue,
  dayKey,
  onConfirmDone,
  onConfirmDoneAtTime,
  onConfirmMissed,
  onQuickMove,
  onEditEvent,
  onEditItem,
  onOpenFullEditor,
}) => {
  const current = queue[0] ?? null;
  const effectiveDayKey = dayKey || getLocalTodayKey();
  const [drawer, setDrawer] = useState<InlineDrawer>('NONE');
  const [cardExpanded, setCardExpanded] = useState(false);
  const [listExpanded, setListExpanded] = useState(false);
  const [snoozedForSession, setSnoozedForSessionState] = useState<boolean>(() =>
    getCheckInSnoozed(effectiveDayKey)
  );
  const [selectedReason, setSelectedReason] = useState<string>('');
  const [customNote, setCustomNote] = useState('');
  const [editTarget, setEditTarget] = useState<CheckInQueueItem | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editTimeValue, setEditTimeValue] = useState('09:00');
  const [savingEdit, setSavingEdit] = useState(false);
  const [actualTimeValue, setActualTimeValue] = useState(() => {
    const now = new Date();
    return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  });

  const setSnoozedForSession = (next: boolean) => {
    setSnoozedForSessionState(next);
    setCheckInSnoozed(effectiveDayKey, next);
  };

  useEffect(() => {
    setSnoozedForSessionState(getCheckInSnoozed(effectiveDayKey));
  }, [effectiveDayKey]);

  useEffect(() => {
    setDrawer('NONE');
    setEditTarget(null);
    setSelectedReason('');
    setCustomNote('');
    const now = new Date();
    setActualTimeValue(
      `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
    );
  }, [current?.id]);

  // If the user resolves down to 1 item, collapse the multi-item list automatically
  useEffect(() => {
    if (queue.length <= 1 && listExpanded) {
      setListExpanded(false);
    }
  }, [queue.length, listExpanded]);

  if (!current) return null;

  const remainingCount = queue.length;
  const canEditAny = Boolean(onEditItem || onEditEvent || onOpenFullEditor);

  const handleDone = (item: CheckInQueueItem) => {
    triggerHaptic('success');
    playSfx('complete');
    onConfirmDone(item);
  };

  const handleQuickSkip = (item: CheckInQueueItem, reason = '', note = '') => {
    triggerHaptic('tap');
    onConfirmMissed(item, reason, note.trim(), 'SET_ASIDE');
  };

  const handleMovePreset = (item: CheckInQueueItem, preset: QuickMovePreset) => {
    triggerHaptic('select');
    if (item.kind === 'EVENT' && onEditEvent) {
      onEditEvent(item.id);
      return;
    }
    if (onQuickMove && item.taskId) {
      onQuickMove(item, preset);
      return;
    }
    onConfirmMissed(item, '', '', 'RESCHEDULE');
  };

  const handleRebalance = (item: CheckInQueueItem) => {
    triggerHaptic('select');
    onConfirmMissed(item, selectedReason, customNote.trim(), 'RESCHEDULE');
  };

  const openInlineEdit = (item: CheckInQueueItem) => {
    triggerHaptic('select');
    if (item.kind === 'EVENT' && onEditEvent) {
      onEditEvent(item.id);
      return;
    }
    if (drawer === 'EDIT' && editTarget?.id === item.id) {
      setDrawer('NONE');
      setEditTarget(null);
      return;
    }
    setListExpanded(false);
    setEditTarget(item);
    setEditTitle(item.title);
    setEditTimeValue(msToHHMM(item.startMs));
    setDrawer('EDIT');
  };

  const handleSaveInlineEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = editTarget ?? current;
    const cleanedTitle = editTitle.trim();
    const startMinutes = extractMinutesFromHHMM(editTimeValue);
    if (!cleanedTitle || startMinutes === null) return;

    if (onEditItem) {
      setSavingEdit(true);
      try {
        await onEditItem(target, { title: cleanedTitle, startMinutes });
        triggerHaptic('success');
        setDrawer('NONE');
        setEditTarget(null);
      } finally {
        setSavingEdit(false);
      }
    } else if (onOpenFullEditor) {
      onOpenFullEditor(target);
      setDrawer('NONE');
    }
  };

  // Collapsed quiet recall bar when user taps "Later" — never blocks the timeline
  if (snoozedForSession) {
    return (
      <button
        type="button"
        data-testid="conversational-checkin-collapsed"
        onClick={() => {
          triggerHaptic('select');
          setSnoozedForSession(false);
        }}
        className="w-full rounded-2xl bg-white dark:bg-[#171929] hover:bg-[#FAF9FF] dark:hover:bg-[#1D2034] border border-[#E5E1F8] dark:border-[#2C2F48] px-3.5 py-2.5 flex items-center justify-between gap-3 text-left transition cursor-pointer"
      >
        <span className="min-w-0 flex items-center gap-2 text-xs font-bold text-[#3D405C] dark:text-[#D5D9EE] truncate">
          <Clock className="w-3.5 h-3.5 text-[#5B4BE7] dark:text-[#A9A2FF] shrink-0" />
          <span className="truncate">
            {remainingCount} earlier {remainingCount === 1 ? 'item' : 'items'} to check in
          </span>
        </span>
        <span className="text-xs font-extrabold text-[#5B4BE7] dark:text-[#A9A2FF] whitespace-nowrap shrink-0">
          Review
        </span>
      </button>
    );
  }

  // Ultra-compact single-row check-in bar by default so Today's Habits & Timeline never get shoved down
  if (!cardExpanded) {
    return (
      <div
        data-testid="conversational-checkin-compact"
        className="w-full rounded-2xl bg-white dark:bg-[#171929] border border-[#E2DCFB] dark:border-[#2C2F48] px-3.5 py-2 shadow-2xs flex flex-wrap sm:flex-nowrap items-center justify-between gap-2"
      >
        <button
          type="button"
          onClick={() => {
            triggerHaptic('select');
            setCardExpanded(true);
          }}
          className="min-w-0 flex-1 flex items-center gap-2 text-left cursor-pointer group"
        >
          <span className="w-6 h-6 rounded-lg bg-[#F0EDFF] dark:bg-[#262248] text-[#5B4BE7] dark:text-[#A9A2FF] flex items-center justify-center shrink-0">
            <Clock className="w-3.5 h-3.5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="text-xs font-extrabold text-[#1A1B2E] dark:text-white truncate block group-hover:text-[#5B4BE7] transition">
              {current.title}
            </span>
            <span className="text-[10.5px] font-semibold text-[#646683] dark:text-[#9CA3C4] tabular-nums block">
              Check-in · {formatTimeShort(current.startMs)}
              {remainingCount > 1 ? ` · +${remainingCount - 1} more` : ''}
            </span>
          </span>
        </button>

        <div className="flex items-center gap-1.5 shrink-0 ml-auto">
          <button
            type="button"
            onClick={() => handleDone(current)}
            aria-label={`Mark ${current.title} done`}
            className="min-h-[32px] px-2.5 rounded-xl bg-[#1E7A4F] hover:bg-[#176440] text-white text-[11px] font-extrabold inline-flex items-center gap-1 transition cursor-pointer whitespace-nowrap"
          >
            <Check className="w-3 h-3" strokeWidth={3} />
            <span>Done</span>
          </button>
          <button
            type="button"
            data-testid="checkin-expand-btn"
            onClick={() => {
              triggerHaptic('select');
              setCardExpanded(true);
            }}
            className="min-h-[32px] px-2.5 rounded-xl bg-[#F0EDFF] dark:bg-[#262248] hover:bg-[#E4DFFE] text-[#4C3CD9] dark:text-[#C4BEFF] text-[11px] font-extrabold transition cursor-pointer whitespace-nowrap"
          >
            Review
          </button>
          <button
            type="button"
            onClick={() => {
              triggerHaptic('tap');
              setSnoozedForSession(true);
            }}
            aria-label="Review later"
            className="min-h-[32px] w-7 rounded-xl text-[#6E6F8C] dark:text-[#9CA3C4] hover:bg-[#F4F3FB] dark:hover:bg-[#23263B] inline-flex items-center justify-center transition cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    );
  }

  const promptMeta = formatWhileAwayPrompt({
    title: current.title,
    startLabel: formatTimeShort(current.startMs),
    isRecharge: Boolean(current.isRecharge),
    elapsedCount: remainingCount,
  });

  const activeEditItem = editTarget ?? current;

  return (
    <motion.section
      layout
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -4 }}
      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
      aria-label="Past task check-in"
      data-testid="conversational-checkin-card"
      className="rounded-[20px] bg-white dark:bg-[#171929] border border-[#DED8FF] dark:border-[#2C2F48] px-4 py-3.5 shadow-2xs space-y-2.5 overflow-hidden"
    >
      {/* Responsive Header Metadata + Review All / Later controls (zero overlap at 360px+) */}
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
        <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#5B4BE7] dark:text-[#A9A2FF] min-w-0">
          <span className="whitespace-nowrap">{promptMeta.headerBadge}</span>
          <span aria-hidden="true" className="text-[#C7C1F4] dark:text-[#4F5477]">·</span>
          <span className="tabular-nums text-[#5D607D] dark:text-[#A4ABC9] whitespace-nowrap">
            {formatTimeShort(current.startMs)}
          </span>
        </div>

        <div className="flex items-center gap-2.5 shrink-0 ml-auto">
          {remainingCount > 1 && (
            <button
              type="button"
              onClick={() => {
                triggerHaptic('select');
                setListExpanded((v) => !v);
                setDrawer('NONE');
              }}
              aria-expanded={listExpanded}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-[#5B4BE7] dark:text-[#A9A2FF] hover:opacity-80 whitespace-nowrap cursor-pointer"
            >
              <span>{listExpanded ? 'Focus one' : `Review all (${remainingCount})`}</span>
              {listExpanded ? (
                <ChevronUp className="w-3 h-3" />
              ) : (
                <ChevronDown className="w-3 h-3" />
              )}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              triggerHaptic('tap');
              setCardExpanded(false);
              setDrawer('NONE');
            }}
            aria-label="Collapse check-in"
            className="text-[11px] font-bold text-[#6E6F8C] dark:text-[#9CA3C4] hover:text-[#1A1B2E] dark:hover:text-white whitespace-nowrap cursor-pointer transition"
          >
            Compact
          </button>
          <button
            type="button"
            onClick={() => {
              triggerHaptic('tap');
              setSnoozedForSession(true);
            }}
            aria-label="Review later"
            className="text-[11px] font-bold text-[#6E6F8C] dark:text-[#9CA3C4] hover:text-[#1A1B2E] dark:hover:text-white whitespace-nowrap cursor-pointer transition"
          >
            Later
          </button>
        </div>
      </div>

      {listExpanded && remainingCount > 1 ? (
        /* Fast multi-item batch triage list — stacks cleanly on mobile */
        <div className="divide-y divide-[#EFEDFB] dark:divide-[#262940]">
          {queue.map((item) => (
            <div
              key={item.id}
              className="py-2.5 first:pt-1 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
            >
              <div className="min-w-0 flex-1">
                <div className="text-[13px] font-extrabold text-[#1A1B2E] dark:text-white leading-snug break-words">
                  {item.title}
                </div>
                <div className="text-[11px] font-medium text-[#646683] dark:text-[#9CA3C4] tabular-nums mt-0.5">
                  {formatTimeShort(item.startMs)} – {formatTimeShort(item.endMs)} ·{' '}
                  {formatDurationHuman(item.durationMinutes)}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => handleDone(item)}
                  aria-label={`Mark ${item.title} done`}
                  className="min-h-[34px] px-2.5 rounded-xl bg-[#1E7A4F] hover:bg-[#176440] text-white text-[11px] font-extrabold inline-flex items-center gap-1 transition cursor-pointer whitespace-nowrap"
                >
                  <Check className="w-3 h-3" strokeWidth={3} />
                  <span>Done</span>
                </button>
                {canEditAny && (
                  <button
                    type="button"
                    onClick={() => openInlineEdit(item)}
                    aria-label={`Edit ${item.title}`}
                    className="min-h-[34px] px-2.5 rounded-xl bg-[#F4F3FB] dark:bg-[#23263B] hover:bg-[#E9E6F8] dark:hover:bg-[#2D314B] text-[#3B3D56] dark:text-[#E7E9F7] text-[11px] font-extrabold inline-flex items-center gap-1 transition cursor-pointer whitespace-nowrap"
                  >
                    <Pencil className="w-3 h-3" />
                    <span>Edit</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleMovePreset(item, 'NEXT_OPEN')}
                  aria-label={`Move ${item.title} to next open slot`}
                  className="min-h-[34px] px-2.5 rounded-xl bg-[#F0EDFF] dark:bg-[#262248] hover:bg-[#E4DFFE] dark:hover:bg-[#322C5C] text-[#4C3CD9] dark:text-[#C4BEFF] text-[11px] font-extrabold inline-flex items-center gap-1 transition cursor-pointer whitespace-nowrap"
                >
                  <CalendarClock className="w-3 h-3" />
                  <span>Move</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickSkip(item)}
                  aria-label={`Skip ${item.title} today`}
                  className="min-h-[34px] w-8 rounded-xl bg-[#F4F3FB] dark:bg-[#23263B] hover:bg-[#E9E6F8] dark:hover:bg-[#2D314B] text-[#52546E] dark:text-[#C5CBE3] inline-flex items-center justify-center transition cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        /* Focused single-item check-in */
        <div className="space-y-2.5">
          <div className="space-y-1">
            <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-0.5 sm:gap-3">
              <h3 className="text-[15px] font-extrabold text-[#1A1B2E] dark:text-white leading-snug break-words">
                {current.title}
              </h3>
              <span className="text-[11px] font-semibold text-[#646683] dark:text-[#9CA3C4] tabular-nums whitespace-nowrap shrink-0">
                {formatTimeShort(current.startMs)} – {formatTimeShort(current.endMs)} ·{' '}
                {formatDurationHuman(current.durationMinutes)}
              </span>
            </div>
            <p className="text-xs font-medium text-[#52546E] dark:text-[#A4ABC9] leading-snug">
              {promptMeta.question}
            </p>
          </div>

          {/* 3 Instant Action-First Buttons: Done · Move · Skip */}
          <div className="grid grid-cols-3 gap-2">
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              transition={SPRING_SNAPPY}
              onClick={() => handleDone(current)}
              className="min-h-[40px] px-2.5 rounded-xl bg-[#1E7A4F] hover:bg-[#176440] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap"
            >
              <Check className="w-3.5 h-3.5 shrink-0" strokeWidth={3} />
              <span>Done</span>
            </motion.button>

            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              transition={SPRING_SNAPPY}
              onClick={() => {
                triggerHaptic('select');
                if (current.kind === 'EVENT' && onEditEvent) {
                  onEditEvent(current.id);
                  return;
                }
                setDrawer((prev) => (prev === 'MOVE' ? 'NONE' : 'MOVE'));
              }}
              aria-expanded={drawer === 'MOVE'}
              className={`min-h-[40px] px-2.5 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 border transition cursor-pointer whitespace-nowrap ${
                drawer === 'MOVE'
                  ? 'bg-[#5B4BE7] border-[#5B4BE7] text-white'
                  : 'bg-[#F3F1FF] dark:bg-[#252246] hover:bg-[#E7E2FF] dark:hover:bg-[#312D5C] text-[#4535D1] dark:text-[#C7C1FF] border-[#DFDAFF] dark:border-[#3E3970]'
              }`}
            >
              <CalendarClock className="w-3.5 h-3.5 shrink-0" />
              <span>Move</span>
            </motion.button>

            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              transition={SPRING_SNAPPY}
              onClick={() => handleQuickSkip(current)}
              className="min-h-[40px] px-2.5 rounded-xl bg-[#F4F3FB] dark:bg-[#23263B] hover:bg-[#E9E6F8] dark:hover:bg-[#2D314B] text-[#3B3D56] dark:text-[#E7E9F7] border border-[#E4E1F5] dark:border-[#3A3F60] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap"
            >
              <FastForward className="w-3.5 h-3.5 shrink-0" />
              <span>Skip</span>
            </motion.button>
          </div>

          {/* Direct Edit + Different Time + Quick Note controls (cleanly wrapped) */}
          <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5 pt-0.5">
            {canEditAny && (
              <button
                type="button"
                data-testid="checkin-edit-btn"
                onClick={() => openInlineEdit(current)}
                aria-expanded={drawer === 'EDIT'}
                className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#1A1B2E] dark:text-[#E7E9F7] hover:text-[#5B4BE7] dark:hover:text-[#A9A2FF] transition cursor-pointer whitespace-nowrap"
              >
                <Pencil className="w-3 h-3" />
                <span>{drawer === 'EDIT' ? 'Close edit' : 'Edit'}</span>
              </button>
            )}
            {onConfirmDoneAtTime && (
              <button
                type="button"
                data-testid="checkin-different-time-btn"
                onClick={() => {
                  triggerHaptic('select');
                  setDrawer((prev) => (prev === 'ACTUAL_TIME' ? 'NONE' : 'ACTUAL_TIME'));
                }}
                aria-expanded={drawer === 'ACTUAL_TIME'}
                className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#5B4BE7] dark:text-[#A9A2FF] hover:underline transition cursor-pointer whitespace-nowrap"
              >
                <Clock className="w-3 h-3" />
                <span>
                  {drawer === 'ACTUAL_TIME' ? 'Hide time' : 'Did it at another time'}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                triggerHaptic('select');
                setDrawer((prev) => (prev === 'WHY' ? 'NONE' : 'WHY'));
              }}
              aria-expanded={drawer === 'WHY'}
              className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#646683] dark:text-[#9CA3C4] hover:text-[#5B4BE7] dark:hover:text-[#A9A2FF] transition cursor-pointer whitespace-nowrap"
            >
              <MessageSquarePlus className="w-3 h-3" />
              <span>{drawer === 'WHY' ? 'Hide note' : 'Add a note'}</span>
            </button>
          </div>

          <AnimatePresence initial={false}>
            {drawer === 'EDIT' && (
              <motion.form
                key="edit-drawer"
                data-testid="checkin-edit-drawer"
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.14 }}
                onSubmit={(e) => void handleSaveInlineEdit(e)}
                className="pt-2.5 border-t border-[#EFEDFB] dark:border-[#262940] space-y-2.5"
              >
                <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_auto] gap-2">
                  <div>
                    <label
                      htmlFor="checkin-edit-title-input"
                      className="block text-[10px] font-bold uppercase tracking-wider text-[#646683] dark:text-[#9CA3C4] mb-1"
                    >
                      Name
                    </label>
                    <input
                      id="checkin-edit-title-input"
                      data-testid="checkin-edit-title-input"
                      type="text"
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      placeholder="Activity name"
                      className="w-full min-h-[38px] rounded-xl bg-[#F7F6FF] dark:bg-[#1E2133] border border-[#E4DFF8] dark:border-[#343958] focus:border-[#5B4BE7] focus:bg-white dark:focus:bg-[#23263B] px-3 text-xs font-semibold text-[#1A1B2E] dark:text-white outline-none transition"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="checkin-edit-time-input"
                      className="block text-[10px] font-bold uppercase tracking-wider text-[#646683] dark:text-[#9CA3C4] mb-1"
                    >
                      Time
                    </label>
                    <input
                      id="checkin-edit-time-input"
                      data-testid="checkin-edit-time-input"
                      type="time"
                      value={editTimeValue}
                      onChange={(e) => {
                        if (e.target.value) setEditTimeValue(e.target.value);
                      }}
                      className="w-full sm:w-auto min-h-[38px] rounded-xl bg-[#F7F6FF] dark:bg-[#1E2133] border border-[#E4DFF8] dark:border-[#343958] px-2.5 text-xs font-extrabold tabular-nums text-[#1A1B2E] dark:text-white outline-none focus:border-[#5B4BE7]"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="submit"
                      data-testid="checkin-edit-save-btn"
                      disabled={savingEdit || !editTitle.trim()}
                      className="min-h-[36px] px-3.5 rounded-xl bg-[#5B4BE7] hover:bg-[#4938D6] disabled:opacity-50 text-white text-xs font-extrabold whitespace-nowrap transition cursor-pointer"
                    >
                      {savingEdit ? 'Saving...' : 'Save changes'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDrawer('NONE');
                        setEditTarget(null);
                      }}
                      className="min-h-[36px] px-3 rounded-xl bg-[#F4F3FB] dark:bg-[#23263B] text-[#52546E] dark:text-[#C5CBE3] text-xs font-bold whitespace-nowrap transition cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>

                  {onOpenFullEditor && activeEditItem.taskId && (
                    <button
                      type="button"
                      onClick={() => {
                        onOpenFullEditor(activeEditItem);
                        setDrawer('NONE');
                      }}
                      className="text-[11px] font-bold text-[#5B4BE7] dark:text-[#A9A2FF] hover:underline whitespace-nowrap cursor-pointer"
                    >
                      More options
                    </button>
                  )}
                </div>
              </motion.form>
            )}

            {drawer === 'MOVE' && (
              <motion.div
                key="move-drawer"
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.14 }}
                className="pt-2 border-t border-[#EFEDFB] dark:border-[#262940] flex flex-wrap items-center gap-1.5"
              >
                <button
                  type="button"
                  onClick={() => handleMovePreset(current, 'NEXT_OPEN')}
                  data-testid="checkin-move-next-open-btn"
                  className="min-h-[34px] px-3 rounded-xl bg-[#5B4BE7] hover:bg-[#4938D6] text-white text-[11px] font-extrabold transition cursor-pointer whitespace-nowrap"
                >
                  Next free time
                </button>
                <button
                  type="button"
                  onClick={() => handleMovePreset(current, 'PLUS_60M')}
                  className="min-h-[34px] px-3 rounded-xl bg-[#F4F3FB] dark:bg-[#23263B] hover:bg-[#E9E6F8] dark:hover:bg-[#2D314B] text-[#3B3D56] dark:text-[#E7E9F7] border border-[#E4E1F5] dark:border-[#3A3F60] text-[11px] font-extrabold transition cursor-pointer whitespace-nowrap"
                >
                  +1 hour
                </button>
                <button
                  type="button"
                  onClick={() => handleMovePreset(current, 'TOMORROW')}
                  data-testid="checkin-move-tomorrow-btn"
                  className="min-h-[34px] px-3 rounded-xl bg-[#F4F3FB] dark:bg-[#23263B] hover:bg-[#E9E6F8] dark:hover:bg-[#2D314B] text-[#3B3D56] dark:text-[#E7E9F7] border border-[#E4E1F5] dark:border-[#3A3F60] text-[11px] font-extrabold transition cursor-pointer whitespace-nowrap"
                >
                  Tomorrow
                </button>
                {current.blockId && (
                  <button
                    type="button"
                    onClick={() => handleRebalance(current)}
                    data-testid="checkin-rebalance-day-btn"
                    className="min-h-[34px] px-3 rounded-xl bg-[#FFF5DC] dark:bg-[#3A2F18] hover:bg-[#FDEBA8] dark:hover:bg-[#4C3D1F] text-[#9A5B0F] dark:text-[#FCD36A] text-[11px] font-extrabold inline-flex items-center gap-1 transition cursor-pointer whitespace-nowrap"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Fix my day</span>
                  </button>
                )}
              </motion.div>
            )}

            {drawer === 'WHY' && (
              <motion.div
                key="why-drawer"
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.14 }}
                className="pt-2 border-t border-[#EFEDFB] dark:border-[#262940] space-y-2.5"
              >
                <div
                  className="flex flex-wrap gap-1.5"
                  role="group"
                  aria-label="Reason for skipping"
                >
                  {MISSED_CHECKIN_REASONS.map((reason) => {
                    const active = selectedReason === reason.label;
                    return (
                      <button
                        key={reason.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          triggerHaptic('select');
                          setSelectedReason((prev) =>
                            prev === reason.label ? '' : reason.label
                          );
                        }}
                        className={`min-h-[32px] px-2.5 rounded-xl text-[11px] font-bold border transition cursor-pointer ${
                          active
                            ? 'bg-[#5B4BE7] border-[#5B4BE7] text-white'
                            : 'bg-[#F7F6FF] dark:bg-[#23263B] border-[#E6E2F8] dark:border-[#343958] text-[#4C4E69] dark:text-[#D7DBEE] hover:border-[#C5BDF8] dark:hover:border-[#6A63E6]'
                        }`}
                      >
                        {reason.label}
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                  <label htmlFor="checkin-why-note" className="sr-only">
                    Optional note
                  </label>
                  <input
                    id="checkin-why-note"
                    type="text"
                    value={customNote}
                    onChange={(e) => setCustomNote(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleQuickSkip(current, selectedReason, customNote);
                      }
                    }}
                    placeholder="Add a quick note (optional)..."
                    className="flex-1 min-w-0 min-h-[36px] rounded-xl bg-[#F7F6FF] dark:bg-[#1E2133] border border-[#E4DFF8] dark:border-[#343958] focus:border-[#5B4BE7] focus:bg-white dark:focus:bg-[#23263B] px-3 text-xs font-semibold text-[#1A1B2E] dark:text-white placeholder:text-[#8E90AA] dark:placeholder:text-[#7F86A8] outline-none transition"
                  />
                  <button
                    type="button"
                    onClick={() => handleQuickSkip(current, selectedReason, customNote)}
                    className="min-h-[36px] px-3.5 rounded-xl bg-[#5B4BE7] hover:bg-[#4938D6] text-white text-xs font-extrabold whitespace-nowrap shrink-0 transition cursor-pointer"
                  >
                    Save &amp; Skip
                  </button>
                </div>
              </motion.div>
            )}

            {drawer === 'ACTUAL_TIME' && onConfirmDoneAtTime && (
              <motion.form
                key="actual-time-drawer"
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.14 }}
                onSubmit={(e) => {
                  e.preventDefault();
                  const mins = extractMinutesFromHHMM(actualTimeValue);
                  if (mins === null) return;
                  triggerHaptic('success');
                  playSfx('complete');
                  onConfirmDoneAtTime(current, mins);
                }}
                className="pt-2 border-t border-[#EFEDFB] dark:border-[#262940] flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <label
                  htmlFor="checkin-actual-time-input"
                  className="text-xs font-bold text-[#3D405C] dark:text-[#D5D9EE]"
                >
                  When did you do it?
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="checkin-actual-time-input"
                    data-testid="checkin-actual-time-input"
                    type="time"
                    value={actualTimeValue}
                    onChange={(e) => {
                      if (e.target.value) setActualTimeValue(e.target.value);
                    }}
                    className="min-h-[36px] rounded-xl bg-[#F7F6FF] dark:bg-[#1E2133] border border-[#E4DFF8] dark:border-[#343958] px-2.5 text-xs font-extrabold tabular-nums text-[#1A1B2E] dark:text-white outline-none focus:border-[#5B4BE7]"
                  />
                  <button
                    type="submit"
                    data-testid="checkin-actual-time-submit"
                    className="min-h-[36px] px-3.5 rounded-xl bg-[#5B4BE7] hover:bg-[#4938D6] text-white text-xs font-extrabold whitespace-nowrap transition cursor-pointer"
                  >
                    Save time
                  </button>
                </div>
              </motion.form>
            )}
          </AnimatePresence>
        </div>
      )}
    </motion.section>
  );
};
