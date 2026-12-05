import { addDaysToDateKey } from './scheduler';
import type { Priority, Project } from './types';

export interface ParsedQuickCapture {
  cleanTitle: string;
  suggestedKind: 'TASK' | 'EVENT';
  dateKey: string;
  dateLabel: 'Today' | 'Tomorrow' | string;
  startTime: string | null; // HH:MM
  endTime: string | null; // HH:MM
  durationMinutes: number | null;
  priority: Priority | null;
  matchedProjectId: string | null;
  matchedProjectName: string | null;
  hasSmartTokens: boolean;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function minutesToHHMM(totalMins: number): string {
  const clamped = ((totalMins % 1440) + 1440) % 1440;
  return `${pad2(Math.floor(clamped / 60))}:${pad2(clamped % 60)}`;
}

/**
 * Todoist-inspired zero-friction natural language capture parser.
 * Extracts dates ("today", "tomorrow"), times ("3pm", "10:30am", "14:00"),
 * durations ("45m", "1h", "1.5h"), priority ("p1", "!high"), and #project tags.
 */
export function parseNaturalCapture(
  rawInput: string,
  todayKey: string,
  projects: Project[] = []
): ParsedQuickCapture {
  let working = rawInput.trim();
  let dateKey = todayKey;
  let dateLabel = 'Today';
  let startTime: string | null = null;
  let startTotalMins: number | null = null;
  let durationMinutes: number | null = null;
  let priority: Priority | null = null;
  let matchedProjectId: string | null = null;
  let matchedProjectName: string | null = null;
  let hasSmartTokens = false;

  if (!working) {
    return {
      cleanTitle: '',
      suggestedKind: 'TASK',
      dateKey,
      dateLabel,
      startTime: null,
      endTime: null,
      durationMinutes: null,
      priority: null,
      matchedProjectId: null,
      matchedProjectName: null,
      hasSmartTokens: false,
    };
  }

  // 1) Priority tokens: p1 / !high / urgent, p2 / !med, p3 / !low
  const prioMatch = working.match(/(?:^|\s)(p1|p2|p3|!high|!urgent|!med|!medium|!low)(?=\s|$)/i);
  if (prioMatch) {
    const token = prioMatch[1].toLowerCase();
    if (token === 'p1' || token === '!high' || token === '!urgent') priority = 'HIGH';
    else if (token === 'p2' || token === '!med' || token === '!medium') priority = 'MEDIUM';
    else priority = 'LOW';
    working = working.replace(prioMatch[0], ' ');
    hasSmartTokens = true;
  }

  // 2) Project #tag matching
  const tagMatch = working.match(/(?:^|\s)#([a-z0-9_-]+)/i);
  if (tagMatch) {
    const tagLower = tagMatch[1].toLowerCase();
    const found = projects.find(
      (p) =>
        p.name.toLowerCase().includes(tagLower) ||
        p.name.toLowerCase().replace(/\s+/g, '').includes(tagLower)
    );
    if (found) {
      matchedProjectId = found.id;
      matchedProjectName = found.name;
    } else {
      matchedProjectName = tagMatch[1];
    }
    working = working.replace(tagMatch[0], ' ');
    hasSmartTokens = true;
  }

  // 3) Relative dates: tomorrow / tmrw / today
  const tmrwMatch = working.match(/(?:^|\s)(tomorrow|tmrw)(?=\s|$)/i);
  if (tmrwMatch) {
    dateKey = addDaysToDateKey(todayKey, 1);
    dateLabel = 'Tomorrow';
    working = working.replace(tmrwMatch[0], ' ');
    hasSmartTokens = true;
  } else {
    const todayMatch = working.match(/(?:^|\s)(today)(?=\s|$)/i);
    if (todayMatch) {
      dateKey = todayKey;
      dateLabel = 'Today';
      working = working.replace(todayMatch[0], ' ');
      hasSmartTokens = true;
    }
  }

  // 4) Duration tokens: 2h 30m, 45m, 30min, 1h, 1.5h, 3 hours
  const compoundDurMatch = working.match(
    /(?:^|\s)(?:for\s+)?(\d+)\s*(?:h|hr|hrs|hour|hours)\s*(\d+)\s*(?:m|min|mins|minute|minutes)(?=\s|$)/i
  );
  if (compoundDurMatch) {
    const hrs = parseInt(compoundDurMatch[1], 10);
    const mins = parseInt(compoundDurMatch[2], 10);
    if (!Number.isNaN(hrs) && !Number.isNaN(mins)) {
      durationMinutes = Math.max(15, Math.min(720, hrs * 60 + mins));
      working = working.replace(compoundDurMatch[0], ' ');
      hasSmartTokens = true;
    }
  } else {
    const durMatch = working.match(
      /(?:^|\s)(?:for\s+)?(\d+(?:\.\d+)?)\s*(m|min|mins|minute|minutes|h|hr|hrs|hour|hours)(?=\s|$)/i
    );
    if (durMatch) {
      const val = parseFloat(durMatch[1]);
      const unit = durMatch[2].toLowerCase();
      if (!Number.isNaN(val) && val > 0) {
        durationMinutes = unit.startsWith('h') ? Math.round(val * 60) : Math.round(val);
        durationMinutes = Math.max(15, Math.min(720, durationMinutes));
        working = working.replace(durMatch[0], ' ');
        hasSmartTokens = true;
      }
    }
  }

  // 5) Clock time: "at 3pm", "3:30pm", "10am", "14:30"
  const timeMatch = working.match(
    /(?:^|\s)(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)(?=\s|$)|(?:^|\s)(?:at\s+)?([01]?\d|2[0-3]):([0-5]\d)(?=\s|$)/i
  );
  if (timeMatch) {
    let hours = 0;
    let mins = 0;
    if (timeMatch[3]) {
      hours = parseInt(timeMatch[1], 10);
      mins = timeMatch[2] ? parseInt(timeMatch[2], 10) : 0;
      const meridiem = timeMatch[3].toLowerCase();
      if (meridiem === 'pm' && hours < 12) hours += 12;
      if (meridiem === 'am' && hours === 12) hours = 0;
    } else if (timeMatch[4] !== undefined) {
      hours = parseInt(timeMatch[4], 10);
      mins = parseInt(timeMatch[5], 10);
    }
    if (hours >= 0 && hours <= 23 && mins >= 0 && mins <= 59) {
      startTotalMins = hours * 60 + mins;
      startTime = minutesToHHMM(startTotalMins);
      working = working.replace(timeMatch[0], ' ');
      hasSmartTokens = true;
    }
  }

  const cleanTitle = working.replace(/\s+/g, ' ').trim();
  const effectiveDuration = durationMinutes ?? 45;
  const endTime =
    startTotalMins !== null ? minutesToHHMM(startTotalMins + effectiveDuration) : null;

  // If user specifies an explicit clock time (e.g., "Client call 2pm"), suggest Fixed Event
  const suggestedKind: 'TASK' | 'EVENT' = startTime !== null ? 'EVENT' : 'TASK';

  return {
    cleanTitle,
    suggestedKind,
    dateKey,
    dateLabel,
    startTime,
    endTime,
    durationMinutes,
    priority,
    matchedProjectId,
    matchedProjectName,
    hasSmartTokens,
  };
}
