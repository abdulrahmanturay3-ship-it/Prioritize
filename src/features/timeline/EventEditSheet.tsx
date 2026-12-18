import React, { useEffect, useRef, useState } from 'react';
import { CalendarDays, Check, Trash2, X } from 'lucide-react';
import type { EventCategory, FixedEvent } from '../../domain/types';
import {
  addDaysToDateKey,
  dateKeyToDayStartMs,
  formatDurationHuman,
  formatLocalDateKey,
  formatTimeShort,
} from '../../domain/scheduler';
import { formatMinutesToHHMM, parseHHMMToMinutes } from '../../domain/blueprint';
import { BottomSheet } from '../../components/primitives/BottomSheet';
import { TimePicker12h } from '../../components/primitives/TimePicker12h';
import { triggerHaptic } from '../../lib/microInteractions';

export interface EventEditPayload {
  title: string;
  category: EventCategory;
  dateKey: string;
  startHHMM: string;
  durationMinutes: number;
}

interface EventEditSheetProps {
  open: boolean;
  onClose: () => void;
  event: FixedEvent | null;
  todayKey: string;
  isOnline: boolean;
  isCompleted?: boolean;
  onSave: (eventId: string, payload: EventEditPayload) => Promise<void> | void;
  onComplete?: (eventId: string, title: string, durationMinutes: number) => void;
  onDelete?: (eventId: string) => void;
}

const EVENT_CATEGORY_OPTIONS: Array<{ id: EventCategory; label: string }> = [
  { id: 'MEETING', label: 'Meeting' },
  { id: 'CLASS_WORK', label: 'Class / Work' },
  { id: 'LUNCH', label: 'Meal' },
  { id: 'BREAK', label: 'Break' },
  { id: 'OTHER', label: 'Personal' },
];

const DURATION_OPTIONS = [15, 30, 45, 60, 90, 120, 180] as const;

export const EventEditSheet: React.FC<EventEditSheetProps> = ({
  open,
  onClose,
  event,
  todayKey,
  isOnline,
  isCompleted = false,
  onSave,
  onComplete,
  onDelete,
}) => {
  const tomorrowKey = addDaysToDateKey(todayKey, 1);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<EventCategory>('MEETING');
  const [dateKey, setDateKey] = useState(todayKey);
  const [startHHMM, setStartHHMM] = useState('10:00');
  const [durationMinutes, setDurationMinutes] = useState(60);
  const [saving, setSaving] = useState(false);
  const wasOpenRef = useRef(false);
  const loadedEventIdRef = useRef<string | null>(null);

  useEffect(() => {
    const justOpened = open && !wasOpenRef.current;
    const switchedEvent = open && event !== null && loadedEventIdRef.current !== event.id;
    wasOpenRef.current = open;
    if (!open) {
      loadedEventIdRef.current = null;
      return;
    }
    if (!event || (!justOpened && !switchedEvent)) return;
    loadedEventIdRef.current = event.id;
    const startMs = new Date(event.startAt).getTime();
    const endMs = new Date(event.endAt).getTime();
    const startDate = new Date(startMs);
    setTitle(event.title);
    setCategory(event.category);
    setDateKey(formatLocalDateKey(startMs));
    setStartHHMM(formatMinutesToHHMM(startDate.getHours() * 60 + startDate.getMinutes()));
    setDurationMinutes(Math.max(15, Math.min(480, Math.round((endMs - startMs) / 60_000) || 60)));
  }, [open, event]);

  if (!event) return null;

  const previewStartMs =
    dateKeyToDayStartMs(dateKey || todayKey) + parseHHMMToMinutes(startHHMM) * 60_000;
  const previewEndMs = previewStartMs + durationMinutes * 60_000;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = title.trim();
    if (!clean) return;
    setSaving(true);
    try {
      triggerHaptic('success');
      await onSave(event.id, {
        title: clean,
        category,
        dateKey,
        startHHMM,
        durationMinutes,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Edit Event"
      subtitle={`${formatTimeShort(previewStartMs)} – ${formatTimeShort(previewEndMs)} · ${formatDurationHuman(durationMinutes)}`}
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4" data-testid="event-edit-form">
        <div className="space-y-1.5">
          <label htmlFor="edit-event-title" className="block text-xs font-extrabold text-[#1A1B2E]">
            Event name
          </label>
          <input
            id="edit-event-title"
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full min-h-[44px] rounded-2xl bg-[#F7F6FF] border border-[#E5E2F5] focus:border-[#5B4BE7] focus:bg-white px-3.5 text-sm font-bold text-[#1A1B2E] outline-none transition"
          />
        </div>

        <div className="space-y-1.5">
          <span className="block text-xs font-extrabold text-[#1A1B2E]">Category</span>
          <div className="flex flex-wrap gap-1.5">
            {EVENT_CATEGORY_OPTIONS.map((opt) => {
              const active = category === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    triggerHaptic('select');
                    setCategory(opt.id);
                  }}
                  className={`min-h-[34px] px-3 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                    active
                      ? 'bg-[#5B4BE7] text-white shadow-2xs'
                      : 'bg-[#F4F3FB] text-[#52546E] hover:bg-[#EAE7FB]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="rounded-2xl bg-[#F7F6FF] border border-[#E8E6F5] p-3.5 space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-xs font-extrabold text-[#1A1B2E] inline-flex items-center gap-1.5">
              <CalendarDays className="w-3.5 h-3.5 text-[#5B4BE7]" />
              <span>Date &amp; Time</span>
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setDateKey(todayKey)}
                className={`min-h-[28px] px-2.5 rounded-lg text-[11px] font-extrabold transition cursor-pointer ${
                  dateKey === todayKey ? 'bg-[#5B4BE7] text-white' : 'bg-white text-[#52546E]'
                }`}
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => setDateKey(tomorrowKey)}
                className={`min-h-[28px] px-2.5 rounded-lg text-[11px] font-extrabold transition cursor-pointer ${
                  dateKey === tomorrowKey ? 'bg-[#5B4BE7] text-white' : 'bg-white text-[#52546E]'
                }`}
              >
                Tomorrow
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-center">
            <input
              type="date"
              aria-label="Event date"
              value={dateKey}
              onChange={(e) => e.target.value && setDateKey(e.target.value)}
              className="w-full min-h-[38px] rounded-xl bg-white border border-[#E6E2F8] px-3 text-xs font-bold text-[#1A1B2E] tabular-nums outline-none"
            />
            <TimePicker12h
              value={startHHMM}
              onChange={setStartHHMM}
              ariaLabelPrefix="Event start time"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <span className="block text-xs font-extrabold text-[#1A1B2E]">How long?</span>
          <div className="flex flex-wrap gap-1.5">
            {DURATION_OPTIONS.map((mins) => {
              const active = durationMinutes === mins;
              return (
                <button
                  key={mins}
                  type="button"
                  onClick={() => {
                    triggerHaptic('select');
                    setDurationMinutes(mins);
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

        <div className="grid grid-cols-2 gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-2xl bg-[#F4F3FB] hover:bg-[#EAE7F8] text-[#52546E] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            <span>Cancel</span>
          </button>
          <button
            type="submit"
            disabled={!title.trim() || saving || !isOnline}
            data-testid="event-edit-save-btn"
            className="min-h-[44px] rounded-2xl bg-[#5B4BE7] hover:bg-[#4938D6] disabled:opacity-50 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shadow-sm transition cursor-pointer"
          >
            <Check className="w-3.5 h-3.5" strokeWidth={3} />
            <span>{saving ? 'Saving...' : 'Save Event'}</span>
          </button>
        </div>

        <div className="pt-2 border-t border-[#F0EFFA] flex items-center gap-2">
          {!isCompleted && onComplete && (
            <button
              type="button"
              onClick={() => {
                onComplete(event.id, event.title, durationMinutes);
                onClose();
              }}
              className="flex-1 min-h-[40px] rounded-xl bg-[#E7F7EE] hover:bg-[#D5F0E1] text-[#1E7A4F] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" strokeWidth={3} />
              <span>Mark Done</span>
            </button>
          )}
          {onDelete && (
            <button
              type="button"
              disabled={!isOnline}
              onClick={() => {
                onDelete(event.id);
                onClose();
              }}
              className="flex-1 min-h-[40px] rounded-xl text-xs font-extrabold text-[#C63636] hover:bg-[#FDECEC] disabled:opacity-45 inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete Event</span>
            </button>
          )}
        </div>
      </form>
    </BottomSheet>
  );
};
