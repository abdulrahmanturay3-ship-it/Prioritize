import type {
  DayCapacitySummary,
  Habit,
  HabitCategory,
  Priority,
  RoutineCategory,
  RoutineSlot,
  ScheduleBlock,
  Task,
} from './types';
import { formatDurationHuman, formatLocalDateKey, formatTimeShort } from './scheduler';
import { formatMinutesTo12h } from './blueprint';

export type JarvisProposedAction =
  | {
      type: 'CREATE_TASK';
      summary: string;
      payload: {
        title: string;
        estimateMinutes: number;
        priority: Priority;
        dateKey: string;
        preferredStartTime?: string;
        scheduleNow: boolean;
      };
    }
  | {
      type: 'ADD_ROUTINE';
      summary: string;
      payload: {
        title: string;
        kind: 'TASK' | 'EVENT';
        category: RoutineCategory;
        startMinutes: number;
        durationMinutes: number;
        daysOfWeek: number[];
        alarmEnabled: boolean;
      };
    }
  | {
      type: 'ADD_HABIT';
      summary: string;
      payload: {
        title: string;
        category: HabitCategory;
        daysOfWeek: number[];
        targetPerDay: number;
      };
    }
  | {
      type: 'SAVE_RULE';
      summary: string;
      payload: {
        text: string;
        category: 'RHYTHM' | 'BOUNDARY' | 'FOCUS' | 'GOAL';
      };
    }
  | {
      type: 'TRIGGER_RECOVERY';
      summary: string;
      payload: {
        reason: string;
        extraMinutes: number;
      };
    };

export interface DailyBriefingCard {
  mode: 'MORNING' | 'EVENING' | 'MIDDAY';
  headline: string;
  body: string;
  ctaLabel: string;
  actionKind: 'START_FIRST' | 'RECOVER' | 'OPEN_JARVIS';
}

function parseClockPhraseToMinutes(text: string): number | null {
  const m12 = text.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i);
  if (m12) {
    let h = Number(m12[1]);
    const mins = m12[2] ? Number(m12[2]) : 0;
    const mer = m12[3].toLowerCase();
    if (h >= 1 && h <= 12 && mins >= 0 && mins <= 59) {
      if (mer === 'pm' && h !== 12) h += 12;
      if (mer === 'am' && h === 12) h = 0;
      return h * 60 + mins;
    }
  }
  const m24 = text.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/);
  if (m24) {
    return Number(m24[1]) * 60 + Number(m24[2]);
  }
  return null;
}

function parseDurationPhrase(text: string): number | null {
  const hrMin = text.match(/\b(\d+)\s*(?:h|hr|hrs|hour|hours)\s*(\d+)\s*(?:m|min|mins|minutes?)?\b/i);
  if (hrMin) return Math.min(480, Math.max(10, Number(hrMin[1]) * 60 + Number(hrMin[2])));
  const hrs = text.match(/\b(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hour|hours)\b/i);
  if (hrs) return Math.min(480, Math.max(10, Math.round(Number(hrs[1]) * 60)));
  const mins = text.match(/\b(\d{1,3})\s*(?:m|min|mins|minutes?)\b/i);
  if (mins) return Math.min(480, Math.max(10, Number(mins[1])));
  return null;
}

function inferRoutineCategory(title: string): RoutineCategory {
  const lower = title.toLowerCase();
  if (/workout|gym|run|walk|yoga|exercise|train/.test(lower)) return 'WORKOUT';
  if (/lunch|dinner|supper|breakfast|eat|meal/.test(lower)) return 'MEAL';
  if (/music|write|song|art|design|studio|record|beat/.test(lower)) return 'CREATIVE';
  if (/business|client|sales|call|meeting|sync/.test(lower)) return 'BUSINESS';
  if (/wind down|sleep|relax|read|rest/.test(lower)) return 'WIND_DOWN';
  return 'DEEP_WORK';
}

function inferDaysOfWeek(text: string): number[] | null {
  const lower = text.toLowerCase();
  if (/\b(every\s*day|daily)\b/.test(lower)) return [0, 1, 2, 3, 4, 5, 6];
  if (/\b(weekday|weekdays|mon-fri|workdays)\b/.test(lower)) return [1, 2, 3, 4, 5];
  if (/\b(weekend|weekends|sat-sun)\b/.test(lower)) return [0, 6];
  return null;
}

function cleanActionTitle(raw: string, options?: { keepDuration?: boolean }): string {
  let out = raw
    .replace(/\b(add|create|schedule|put|remind me to|set up|make|track|a|an|my|new)\b/gi, ' ')
    .replace(/\b(habit|routine|timetable|task|rule|remember that|remember to)\b/gi, ' ')
    .replace(/\b(every\s*day|daily|every\s+weekdays?|every\s+weekends?|weekdays?|weekends?|tomorrow|today)\b/gi, ' ')
    .replace(/\b(?:at|from|by)\s+\d{1,2}(?::\d{2})?\s*(?:am|pm)?\b/gi, ' ')
    .replace(/\b\d{1,2}(?::\d{2})?\s*(?:am|pm)\b/gi, ' ');

  if (!options?.keepDuration) {
    out = out
      .replace(
        /\b(?:for\s+)?\d+\s*(?:h|hr|hrs|hour|hours)\s*\d+\s*(?:m|min|mins|minutes?)\b/gi,
        ' '
      )
      .replace(
        /\b(?:for\s+)?\d+(?:\.\d+)?\s*(?:h|hr|hrs|hour|hours|m|min|mins|minutes?)\b/gi,
        ' '
      );
  }

  return out
    .replace(/[:,-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b(for|at|from|on|in|to|every)\s*$/i, '')
    .trim();
}

/**
 * Deterministic instant action parser used for offline/preview quick commands
 * and as a structural helper for Jarvis action cards.
 */
export function parseLocalJarvisCommand(
  rawInput: string,
  todayKey: string
): { reply: string; actions: JarvisProposedAction[] } {
  const input = rawInput.trim();
  const lower = input.toLowerCase();

  // 1. Overrun / Reschedule / Behind schedule
  if (/\b(behind|overslept|late|fix my day|replan|reschedule|overloaded|push back|move everything)\b/.test(lower)) {
    const mins = parseDurationPhrase(input) ?? 30;
    return {
      reply: `Got it. Let us protect your must-do commitments and shift your flexible tasks cleanly (+${mins}m room).`,
      actions: [
        {
          type: 'TRIGGER_RECOVERY',
          summary: `Adjust today's schedule (+${mins}m recovery)`,
          payload: {
            reason: `Jarvis adjustment requested: ${input}`,
            extraMinutes: mins,
          },
        },
      ],
    };
  }

  // 2. Save personal rule
  if (/\b(remember|rule|always|never schedule|don't schedule|keep my)\b/.test(lower)) {
    const ruleText = input.replace(/^(please\s+)?(remember\s*(that|to)?|save rule:?)\s*/i, '').trim() || input;
    return {
      reply: `I will remember that rule and respect it whenever we plan your day.`,
      actions: [
        {
          type: 'SAVE_RULE',
          summary: `Save personal rule: "${ruleText}"`,
          payload: {
            text: ruleText,
            category: /sleep|rest|break|evening|morning/.test(lower) ? 'BOUNDARY' : 'RHYTHM',
          },
        },
      ],
    };
  }

  // 3. Habit creation
  if (/\b(habit|streak|track daily|drink water|read every|meditate)\b/.test(lower) && !parseClockPhraseToMinutes(input)) {
    const title = cleanActionTitle(input, { keepDuration: true }) || 'Daily Habit';
    const daysOfWeek = inferDaysOfWeek(input) ?? [0, 1, 2, 3, 4, 5, 6];
    const category: HabitCategory = /water|sleep|vitamins|eat/.test(lower)
      ? 'HEALTH'
      : /gym|workout|run|walk|stretch/.test(lower)
        ? 'FITNESS'
        : /read|study|code|focus/.test(lower)
          ? 'FOCUS'
          : /music|write|draw/.test(lower)
            ? 'CREATIVE'
            : 'MINDFUL';
    return {
      reply: `Ready to add "${title}" to your Daily Habits so you can check it off in one tap and build a streak.`,
      actions: [
        {
          type: 'ADD_HABIT',
          summary: `Add daily habit: ${title}`,
          payload: {
            title,
            category,
            daysOfWeek,
            targetPerDay: 1,
          },
        },
      ],
    };
  }

  // 4. Repeating routine slot
  const repeatDays = inferDaysOfWeek(input);
  const startMinutes = parseClockPhraseToMinutes(input);
  if (repeatDays || /\b(routine|timetable|every morning|every evening)\b/.test(lower)) {
    const resolvedStart = startMinutes ?? (/evening|night/.test(lower) ? 19 * 60 : 8 * 60);
    const durationMinutes = parseDurationPhrase(input) ?? 45;
    const title = cleanActionTitle(input) || 'Daily Focus Session';
    const category = inferRoutineCategory(title);
    const days = repeatDays ?? [0, 1, 2, 3, 4, 5, 6];
    return {
      reply: `I prepared a repeating timetable slot for "${title}" at ${formatMinutesTo12h(resolvedStart)} (${formatDurationHuman(durationMinutes)}). Tap Apply to lock it in with alarms.`,
      actions: [
        {
          type: 'ADD_ROUTINE',
          summary: `Add routine: ${title} at ${formatMinutesTo12h(resolvedStart)} (${formatDurationHuman(durationMinutes)})`,
          payload: {
            title,
            kind: category === 'MEAL' || category === 'MEETING' ? 'EVENT' : 'TASK',
            category,
            startMinutes: resolvedStart,
            durationMinutes,
            daysOfWeek: days,
            alarmEnabled: true,
          },
        },
      ],
    };
  }

  // 5. One-off scheduled task
  const title = cleanActionTitle(input) || input;
  const durationMinutes = parseDurationPhrase(input) ?? 45;
  const preferredStartTime =
    startMinutes !== null
      ? `${String(Math.floor(startMinutes / 60)).padStart(2, '0')}:${String(startMinutes % 60).padStart(2, '0')}`
      : undefined;
  const targetDateKey = /\btomorrow\b/.test(lower)
    ? (() => {
        const d = new Date(`${todayKey}T12:00:00`);
        d.setDate(d.getDate() + 1);
        return formatLocalDateKey(d.getTime());
      })()
    : todayKey;

  return {
    reply: `I can place "${title}" (${formatDurationHuman(durationMinutes)}) on ${targetDateKey === todayKey ? 'today' : 'tomorrow'}${preferredStartTime ? ` at ${formatMinutesTo12h(startMinutes!)}` : ' in your next open gap'}.`,
    actions: [
      {
        type: 'CREATE_TASK',
        summary: `Schedule "${title}" (${formatDurationHuman(durationMinutes)})`,
        payload: {
          title,
          estimateMinutes: durationMinutes,
          priority: /\b(urgent|important|asap|must|p1)\b/.test(lower) ? 'HIGH' : 'MEDIUM',
          dateKey: targetDateKey,
          preferredStartTime,
          scheduleNow: true,
        },
      },
    ],
  };
}

/**
 * Generates a truthful Morning Kickoff or Evening Shutdown briefing card
 * based on real live time, today's tasks, routines, and habits.
 */
export function buildDailyBriefing(params: {
  nowMs: number;
  todayKey: string;
  firstName: string;
  blocks: ScheduleBlock[];
  tasks: Task[];
  routines: RoutineSlot[];
  habits: Habit[];
  completedHabitsCount: number;
  capacity: DayCapacitySummary;
}): DailyBriefingCard | null {
  const hour = new Date(params.nowMs).getHours();
  const todayBlocks = params.blocks.filter(
    (b) =>
      b.status !== 'CANCELLED' &&
      formatLocalDateKey(new Date(b.startAt).getTime()) === params.todayKey
  );
  const openBlocks = todayBlocks.filter((b) => b.status !== 'COMPLETED');
  const completedBlocks = todayBlocks.filter((b) => b.status === 'COMPLETED');

  if (params.capacity.isOverloaded) {
    return {
      mode: 'MIDDAY',
      headline: `Tight day ahead (+${formatDurationHuman(params.capacity.overflowMinutes)} over)`,
      body: `You have more planned than open hours today. Let Charlie Blue trim or move lower-priority tasks cleanly.`,
      ctaLabel: 'Fix My Day',
      actionKind: 'RECOVER',
    };
  }

  // Morning kickoff (before 11:30 AM and nothing completed yet)
  if (hour < 11 && completedBlocks.length === 0 && (openBlocks.length > 0 || params.routines.length > 0)) {
    const firstBlock = openBlocks[0];
    const firstTask = firstBlock ? params.tasks.find((t) => t.id === firstBlock.taskId) : null;
    const taskCountLabel = `${openBlocks.length} ${openBlocks.length === 1 ? 'task' : 'tasks'}`;
    const habitCountLabel = `${params.habits.length} ${params.habits.length === 1 ? 'habit' : 'habits'}`;
    const routineCountLabel = `${params.routines.length} ${params.routines.length === 1 ? 'routine' : 'routines'}`;
    return {
      mode: 'MORNING',
      headline: `Morning briefing, ${params.firstName}`,
      body: firstTask
        ? `${taskCountLabel} and ${habitCountLabel} lined up. Start strong with "${firstTask.title}" at ${formatTimeShort(firstBlock.startAt)}.`
        : `${routineCountLabel} and ${habitCountLabel} are ready for you today.`,
      ctaLabel: firstBlock ? 'Start First Task' : 'Open Charlie Blue',
      actionKind: firstBlock ? 'START_FIRST' : 'OPEN_JARVIS',
    };
  }

  // Evening shutdown (after 7:00 PM)
  if (hour >= 19) {
    return {
      mode: 'EVENING',
      headline: `Evening wrap-up, ${params.firstName}`,
      body: `You finished ${completedBlocks.length} focus ${completedBlocks.length === 1 ? 'task' : 'tasks'} and ${params.completedHabitsCount}/${params.habits.length} habits today.${openBlocks.length > 0 ? ` ${openBlocks.length} left to move to tomorrow.` : ' Clean sweep!'}`,
      ctaLabel: openBlocks.length > 0 ? 'Roll Over Leftovers' : 'Plan Tomorrow',
      actionKind: openBlocks.length > 0 ? 'RECOVER' : 'OPEN_JARVIS',
    };
  }

  return null;
}
