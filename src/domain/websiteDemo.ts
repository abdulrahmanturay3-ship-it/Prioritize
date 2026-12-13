export type PainScenarioId = 'school-career' | 'messy-day' | 'lost-time';

export type InstallPlatformTab = 'android' | 'ios' | 'desktop';

export interface ChaosTaskItem {
  id: string;
  label: string;
  issue: string;
  tiltDeg: number;
}

export interface DemoTimelineBlock {
  id: string;
  title: string;
  startMinutes: number;
  durationMinutes: number;
  category: 'focus' | 'protected' | 'routine';
  protected: boolean;
  isLive?: boolean;
  chimeLabel: string;
}

export interface PainScenario {
  id: PainScenarioId;
  shortLabel: string;
  painQuestion: string;
  painSummary: string;
  currentTimeLabel: string;
  liveRemainingSeconds: number;
  wakeMinutes: number;
  sleepMinutes: number;
  charlieChaosNote: string;
  charlieCalmNote: string;
  chaosItems: readonly ChaosTaskItem[];
  structuredBlocks: readonly DemoTimelineBlock[];
}

export interface DayHealthSummary {
  wakingMinutes: number;
  plannedMinutes: number;
  protectedMinutes: number;
  flexibleMinutes: number;
  openMinutes: number;
  capacityPercent: number;
  protectedRestLabel: string;
}

export const PAIN_SCENARIOS: readonly PainScenario[] = [
  {
    id: 'school-career',
    shortLabel: 'Studies + Work & Career',
    painQuestion: 'Juggling studies, exams, work shifts, and deadlines?',
    painSummary:
      'Set your Wake Up, meal, and Wind Down anchors first—then fit study and career focus cleanly into your real open hours.',
    currentTimeLabel: '2:15 PM',
    liveRemainingSeconds: 45 * 60,
    wakeMinutes: 7 * 60,
    sleepMinutes: 23 * 60,
    charlieChaosNote: 'Classes, work, and late-night cramming are colliding. Let us untangle this.',
    charlieCalmNote: 'Human boundaries protected, focus locked in, and your evening is yours again.',
    chaosItems: [
      { id: 'sc-1', label: 'Afternoon class & lecture notes', issue: 'Overlaps work', tiltDeg: -1.4 },
      { id: 'sc-2', label: 'Key work deliverable', issue: 'No time block', tiltDeg: 1.2 },
      { id: 'sc-3', label: 'Exam review & practice deck', issue: 'Pushed to 11:30 PM', tiltDeg: -0.9 },
      { id: 'sc-4', label: 'Real dinner & workout reset', issue: 'Skipped again', tiltDeg: 1.5 },
      { id: 'sc-5', label: 'Clear messages & admin', issue: 'Scattered all day', tiltDeg: -1.1 },
    ],
    structuredBlocks: [
      {
        id: 'sc-b1',
        title: 'Afternoon lecture & notes',
        startMinutes: 13 * 60,
        durationMinutes: 60,
        category: 'protected',
        protected: true,
        chimeLabel: 'Locked class',
      },
      {
        id: 'sc-b2',
        title: 'Work & career focus sprint',
        startMinutes: 14 * 60 + 15,
        durationMinutes: 75,
        category: 'focus',
        protected: false,
        isLive: true,
        chimeLabel: 'Gentle chime · 10m grace',
      },
      {
        id: 'sc-b3',
        title: 'Dinner & recharge anchor',
        startMinutes: 18 * 60,
        durationMinutes: 75,
        category: 'protected',
        protected: true,
        chimeLabel: 'Human boundary',
      },
      {
        id: 'sc-b4',
        title: 'Focused exam review sprint',
        startMinutes: 19 * 60 + 30,
        durationMinutes: 60,
        category: 'routine',
        protected: false,
        chimeLabel: 'Wind down by 10:30 PM',
      },
    ],
  },
  {
    id: 'messy-day',
    shortLabel: 'Business + Home & Goals',
    painQuestion: 'Balancing a business, home & family, and your own personal goals?',
    painSummary:
      'Sleep, meals, and recharge aren’t chores—they’re your fuel. Lock your human boundaries first so your business and personal goals actually get done without burnout.',
    currentTimeLabel: '10:15 AM',
    liveRemainingSeconds: 45 * 60,
    wakeMinutes: 7 * 60,
    sleepMinutes: 23 * 60,
    charlieChaosNote:
      'Home routines, business demands, and personal goals collide when nothing has a home on the clock.',
    charlieCalmNote:
      'Home & meals protected, business moving forward, and your personal goals finally have breathing room.',
    chaosItems: [
      { id: 'md-1', label: 'Morning home & family prep', issue: 'Unpredictable start', tiltDeg: -1.4 },
      { id: 'md-2', label: 'Client follow-ups & business ops', issue: 'Eats whole afternoon', tiltDeg: 1.3 },
      { id: 'md-3', label: 'Ship #1 personal goal project', issue: 'Pushed to midnight', tiltDeg: -1.0 },
      { id: 'md-4', label: 'Workout & real lunch break', issue: 'Skipped all week', tiltDeg: 1.4 },
      { id: 'md-5', label: 'Evening wind down & sleep', issue: 'Drifted past 1 AM', tiltDeg: -1.1 },
    ],
    structuredBlocks: [
      {
        id: 'md-b1',
        title: 'Wake Up, breakfast & morning home routine',
        startMinutes: 7 * 60,
        durationMinutes: 90,
        category: 'protected',
        protected: true,
        chimeLabel: 'Human boundary',
      },
      {
        id: 'md-b2',
        title: 'Deep focus on #1 business priority',
        startMinutes: 10 * 60,
        durationMinutes: 60,
        category: 'focus',
        protected: false,
        isLive: true,
        chimeLabel: 'Live Focus · 1-tap Move if life shifts',
      },
      {
        id: 'md-b3',
        title: 'Lunch, recharge & family check-in',
        startMinutes: 13 * 60,
        durationMinutes: 60,
        category: 'protected',
        protected: true,
        chimeLabel: 'Protected fuel anchor',
      },
      {
        id: 'md-b4',
        title: 'Protected personal goal block',
        startMinutes: 17 * 60,
        durationMinutes: 60,
        category: 'routine',
        protected: false,
        chimeLabel: 'Protected growth block',
      },
    ],
  },
  {
    id: 'lost-time',
    shortLabel: 'Too Many Ideas at Once',
    painQuestion: 'Ten exciting ideas in your head—and none of them getting finished?',
    painSummary:
      'Pick one focus block at a time inside your real waking hours, with a calm live countdown and zero overwhelm.',
    currentTimeLabel: '11:05 AM',
    liveRemainingSeconds: 38 * 60,
    wakeMinutes: 8 * 60,
    sleepMinutes: 23 * 60 + 30,
    charlieChaosNote: 'When every idea competes at once, half the day disappears before you even start.',
    charlieCalmNote: 'One calm focus block at a time—while your rest stays protected.',
    chaosItems: [
      { id: 'lt-1', label: 'Finish step one of top project', issue: 'Delayed since 9 AM', tiltDeg: -1.2 },
      { id: 'lt-2', label: 'Switch tabs between 5 new ideas', issue: 'Ate 95 minutes', tiltDeg: 1.6 },
      { id: 'lt-3', label: 'Prep lunch & real break', issue: 'Forgot until 4 PM', tiltDeg: -1.1 },
      { id: 'lt-4', label: 'Sort brain dump & open loops', issue: 'No clear slot', tiltDeg: 1.1 },
      { id: 'lt-5', label: 'Wind down by 11:30 PM', issue: 'Drifted to 1:30 AM', tiltDeg: -1.4 },
    ],
    structuredBlocks: [
      {
        id: 'lt-b1',
        title: 'Pick 1 idea — finish first milestone',
        startMinutes: 11 * 60,
        durationMinutes: 45,
        category: 'focus',
        protected: false,
        isLive: true,
        chimeLabel: 'Start chime + 10m grace',
      },
      {
        id: 'lt-b2',
        title: 'Lunch & sunlight recharge',
        startMinutes: 13 * 60,
        durationMinutes: 45,
        category: 'protected',
        protected: true,
        chimeLabel: 'Human boundary',
      },
      {
        id: 'lt-b3',
        title: 'Brain dump & sort next steps',
        startMinutes: 15 * 60,
        durationMinutes: 45,
        category: 'routine',
        protected: false,
        chimeLabel: 'Calm focus block',
      },
      {
        id: 'lt-b4',
        title: 'Dinner & off-screen wind down',
        startMinutes: 19 * 60,
        durationMinutes: 60,
        category: 'protected',
        protected: true,
        chimeLabel: 'Protected sleep anchor',
      },
    ],
  },
] as const;

export function getPainScenarioById(id: PainScenarioId): PainScenario {
  return PAIN_SCENARIOS.find((scenario) => scenario.id === id) ?? PAIN_SCENARIOS[0];
}

export function formatClockMinutes(totalMinutes: number): string {
  const normalized = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const hours24 = Math.floor(normalized / 60);
  const minutes = normalized % 60;
  const suffix = hours24 >= 12 ? 'PM' : 'AM';
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  return `${hours12}:${String(minutes).padStart(2, '0')} ${suffix}`;
}

export function formatDurationCompact(minutes: number): string {
  const safe = Math.max(0, Math.round(minutes));
  const hrs = Math.floor(safe / 60);
  const mins = safe % 60;
  if (hrs === 0) return `${mins}m`;
  if (mins === 0) return `${hrs}h`;
  return `${hrs}h ${mins}m`;
}

export function formatCountdownClock(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Pure rebalancing simulator used on the landing page motion demo.
 * Protected anchors (meals, lectures, sleep) never move.
 * Flexible blocks shift cleanly forward by `shiftMinutes`, leaping past any protected anchor they would overlap.
 */
export function applyLiveTimeShift(
  blocks: readonly DemoTimelineBlock[],
  shiftMinutes: number
): DemoTimelineBlock[] {
  const safeShift = Math.max(0, Math.round(shiftMinutes));
  if (safeShift === 0) {
    return blocks.map((block) => ({ ...block }));
  }

  const protectedAnchors = blocks
    .filter((b) => b.protected)
    .map((b) => ({
      start: b.startMinutes,
      end: b.startMinutes + b.durationMinutes,
    }))
    .sort((a, b) => a.start - b.start);

  const placedFlexibleEnds: number[] = [];

  return blocks.map((block) => {
    if (block.protected) {
      return { ...block };
    }

    let candidateStart = block.startMinutes + safeShift;

    // Ensure no overlap with previously shifted flexible blocks
    const lastFlexEnd =
      placedFlexibleEnds.length > 0 ? placedFlexibleEnds[placedFlexibleEnds.length - 1] : 0;
    if (candidateStart < lastFlexEnd + 15) {
      candidateStart = lastFlexEnd + 15;
    }

    // Leap cleanly past any protected anchor collision
    let adjusted = true;
    while (adjusted) {
      adjusted = false;
      const candidateEnd = candidateStart + block.durationMinutes;
      for (const anchor of protectedAnchors) {
        if (candidateStart < anchor.end && candidateEnd > anchor.start) {
          candidateStart = anchor.end + 15;
          adjusted = true;
          break;
        }
      }
    }

    placedFlexibleEnds.push(candidateStart + block.durationMinutes);
    return {
      ...block,
      startMinutes: candidateStart,
    };
  });
}

/**
 * Calculates honest 24h capacity numbers directly from the active demo blocks.
 */
export function computeDayHealth(
  blocks: readonly DemoTimelineBlock[],
  wakeMinutes: number,
  sleepMinutes: number
): DayHealthSummary {
  const wakingMinutes = Math.max(60, sleepMinutes - wakeMinutes);
  let protectedMinutes = 0;
  let flexibleMinutes = 0;

  for (const block of blocks) {
    const dur = Math.max(0, block.durationMinutes);
    if (block.protected) {
      protectedMinutes += dur;
    } else {
      flexibleMinutes += dur;
    }
  }

  const plannedMinutes = protectedMinutes + flexibleMinutes;
  const openMinutes = Math.max(0, wakingMinutes - plannedMinutes);
  const capacityPercent = Math.min(100, Math.round((plannedMinutes / wakingMinutes) * 100));

  return {
    wakingMinutes,
    plannedMinutes,
    protectedMinutes,
    flexibleMinutes,
    openMinutes,
    capacityPercent,
    protectedRestLabel: `${formatDurationCompact(protectedMinutes)} protected`,
  };
}

export function resolveInstallGuideTab(
  platform: 'android' | 'ios' | 'desktop' | string | undefined
): InstallPlatformTab {
  if (platform === 'ios') return 'ios';
  if (platform === 'android') return 'android';
  return 'desktop';
}

export interface CraftHabitDemo {
  id: string;
  title: string;
  craftArea: string;
  timeWindow: string;
  durationLabel: string;
  progressLabel: string;
  cadenceLabel: string;
  completedDays: number;
  targetDays: number;
  note: string;
}

export const CRAFT_HABIT_DEMOS: readonly CraftHabitDemo[] = [
  {
    id: 'craft-singing',
    title: 'Practice singing & vocal craft',
    craftArea: 'Music & Craft',
    timeWindow: '5:00 PM – 7:00 PM',
    durationLabel: '2h daily',
    progressLabel: 'Day 4 of 14',
    cadenceLabel: 'Every day · Daily Habit',
    completedDays: 4,
    targetDays: 14,
    note: 'Shows up as its own calm amber-tinted Habit block on your timeline—protected alongside work so your craft never gets crowded out.',
  },
  {
    id: 'craft-reading',
    title: 'Deep reading without phone',
    craftArea: 'Learning',
    timeWindow: '8:30 PM – 9:15 PM',
    durationLabel: '45m daily',
    progressLabel: 'Day 9 of 30',
    cadenceLabel: 'Every evening · Daily Habit',
    completedDays: 9,
    targetDays: 30,
    note: 'A quiet evening wind-down anchor before sleep. Tap Done once and Charlie Blue tracks your 30-day streak automatically.',
  },
  {
    id: 'craft-building',
    title: 'Ship one small creative milestone',
    craftArea: 'Personal Project',
    timeWindow: '9:30 AM – 11:00 AM',
    durationLabel: '1h 30m daily',
    progressLabel: 'Day 6 of 14',
    cadenceLabel: 'Weekdays · Daily Habit',
    completedDays: 6,
    targetDays: 14,
    note: 'Dedicated morning craft time before inbox noise starts—automatically shifting cleanly if an unexpected meeting appears.',
  },
] as const;

export function sanitizeVisitorName(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9\s'-]/g, '').trim();
  if (!cleaned) return '';
  const firstToken = cleaned.split(/\s+/)[0] || '';
  if (!firstToken) return '';
  return firstToken.slice(0, 24);
}

export function buildPersonalizedTimelineTitle(visitorName: string): string {
  const first = sanitizeVisitorName(visitorName);
  return first ? `${first}’s Calm Day` : 'Your Calm Day';
}

export function buildPersonalizedCharlieNote(
  visitorName: string,
  scenario: PainScenario,
  mode: 'chaos' | 'flow',
  shiftMinutes: number
): string {
  const first = sanitizeVisitorName(visitorName);
  const prefix = first ? `${first}, ` : '';
  if (mode === 'chaos') {
    return `${prefix}${scenario.charlieChaosNote.charAt(0).toLowerCase()}${scenario.charlieChaosNote.slice(1)}`;
  }
  if (shiftMinutes > 0) {
    return first
      ? `Life shifted by +${shiftMinutes}m, ${first}—flexible focus slid smoothly forward while your protected meals and sleep stayed locked.`
      : `Life shifted by +${shiftMinutes}m—flexible focus slid smoothly forward while your protected meals and sleep stayed locked.`;
  }
  return first
    ? `${first}, ${scenario.charlieCalmNote.charAt(0).toLowerCase()}${scenario.charlieCalmNote.slice(1)}`
    : scenario.charlieCalmNote;
}

export type QuickActionModeId = 'timeline' | 'focus' | 'rhythms' | 'voice';

export interface QuickActionModeConfig {
  id: QuickActionModeId;
  label: string;
  query: string;
  hint: string;
}

export const QUICK_ACTION_MODES: readonly QuickActionModeConfig[] = [
  {
    id: 'timeline',
    label: 'Timeline',
    query: '',
    hint: 'Visual 24-hour flow for fuel, tasks, and craft habits.',
  },
  {
    id: 'focus',
    label: 'Focus Mode',
    query: '?tab=today',
    hint: 'Calm live countdown with 10-minute gentle start grace.',
  },
  {
    id: 'rhythms',
    label: 'Daily Rhythms',
    query: '?tab=dashboard',
    hint: 'Protected sleep, meals, and recurring habits on autopilot.',
  },
  {
    id: 'voice',
    label: 'Charlie Voice',
    query: '?action=voice',
    hint: 'Hands-free Live Voice planning with Charlie Blue.',
  },
] as const;

export interface PersonaCardConfig {
  slug: 'student' | 'side-business' | 'family' | 'founder';
  title: string;
  description: string;
  bgClass: string;
  textClass: string;
}

export const PERSONA_CARDS: readonly PersonaCardConfig[] = [
  {
    slug: 'student',
    title: 'Student + Creative',
    description: 'Study sessions, creative projects, and rehearsals without the overwhelm.',
    bgClass: 'bg-[#5B4BE7]',
    textClass: 'text-white',
  },
  {
    slug: 'side-business',
    title: 'Job + Side Business',
    description: '9-to-5 deliverables met, side hustle hours protected, zero friction.',
    bgClass: 'bg-[#151628]',
    textClass: 'text-white',
  },
  {
    slug: 'family',
    title: 'Career + Family',
    description: 'Work boundaries that hold, family time protected, true headspace.',
    bgClass: 'bg-[#F5C443]',
    textClass: 'text-[#151628]',
  },
  {
    slug: 'founder',
    title: 'Solo Founder',
    description: 'Build, launch, and stay sane. Multiple priorities, one unified workflow.',
    bgClass: 'bg-[#EAE6FF]',
    textClass: 'text-[#151628]',
  },
] as const;

export interface First60Step {
  stepNumber: number;
  title: string;
  subtitle: string;
  tone: 'indigo' | 'gold';
}

export const FIRST_60_STEPS: readonly First60Step[] = [
  {
    stepNumber: 1,
    title: '1. Set Wake & Sleep',
    subtitle: 'Establish daily boundaries',
    tone: 'indigo',
  },
  {
    stepNumber: 2,
    title: '2. Protect Meals',
    subtitle: 'Lock in time to recharge',
    tone: 'indigo',
  },
  {
    stepNumber: 3,
    title: '3. Drop Priorities',
    subtitle: 'Slot tasks around your day',
    tone: 'gold',
  },
  {
    stepNumber: 4,
    title: '4. Execute Calmly',
    subtitle: 'Focus without burnout',
    tone: 'gold',
  },
] as const;

export function buildAppLaunchQuery(options?: {
  draft?: string;
  persona?: string;
  modeQuery?: string;
}): string {
  if (!options) return '';
  const trimmedDraft = options.draft?.trim();
  if (trimmedDraft) {
    return `?draft=${encodeURIComponent(trimmedDraft)}`;
  }
  const trimmedPersona = options.persona?.trim();
  if (trimmedPersona) {
    return `?persona=${encodeURIComponent(trimmedPersona)}`;
  }
  return options.modeQuery?.trim() || '';
}

