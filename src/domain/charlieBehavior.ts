export type CharlieCompanionAction =
  | 'sitting'
  | 'walking'
  | 'ringing'
  | 'celebrating'
  | 'peeking'
  | 'thinking'
  | 'inspecting'
  | 'dizzy'
  | 'excited'
  | 'sleepy'
  | 'focused'
  | 'pondering'
  | 'affectionate'
  | 'proud'
  | 'confused'
  | 'angry'
  | 'shock'
  | 'hurry';

export type CharlieThoughtIcon =
  | 'exclamation'
  | 'question'
  | 'shock'
  | 'angry'
  | 'happy'
  | 'excited'
  | 'finished'
  | 'hurry'
  | 'sleep'
  | 'dizzy';

export type CharlieGazeDirection = 'center' | 'left' | 'right' | 'up' | 'down';

export interface CharlieGazeVector {
  /** Normalized horizontal gaze deflection in [-1, 1] */
  x: number;
  /** Normalized vertical gaze deflection in [-1, 1] */
  y: number;
  /** Discrete cardinal gaze direction derived from (x, y) */
  direction: CharlieGazeDirection;
  /** Raw Euclidean pixel distance from Charlie to target */
  distance: number;
}

export interface CharlieScheduleContext {
  nowHour: number;
  totalTodayCount: number;
  completedTodayCount: number;
  overdueCount: number;
  inboxCount: number;
  remainingFreeMinutes: number;
  nextBlockTitle?: string | null;
  nextBlockStartsInMinutes?: number | null;
  isFocusActive?: boolean;
  activeTab?: string;
}

export interface CharlieProactiveThought {
  id: string;
  mood: 'pondering' | 'excited' | 'proud' | 'hurry';
  thoughtIcon?: CharlieThoughtIcon;
  shortBubble: string;
  detailLine?: string;
  suggestedPrompt: string;
  priority: number;
}

export interface CharlieBehaviorInput {
  hasActiveAlarm: boolean;
  isDizzy?: boolean;
  isAngry?: boolean;
  isConfused?: boolean;
  isShocked?: boolean;
  isDragging?: boolean;
  isIdleSleeping?: boolean;
  isIdleSittingLow?: boolean;
  isPetting?: boolean;
  isTapReacting?: boolean;
  isUserTyping?: boolean;
  isInspectingPoint?: boolean;
  isPondering?: boolean;
  allDoneToday?: boolean;
  proactiveThought?: CharlieProactiveThought | null;
  isCaptureOpen: boolean;
  isCharlieSheetOpen: boolean;
  isFocusActive: boolean;
  recentlyCompleted: boolean;
  nowHour: number;
  roamPhase: 'sit' | 'walk_left' | 'walk_right';
  tapBubbleText?: string | null;
}

export interface CharlieBehaviorState {
  action: CharlieCompanionAction;
  gaze: CharlieGazeDirection;
  offsetX: number;
  bubbleText: string | null;
  bubbleDetail?: string | null;
  thoughtIcon?: CharlieThoughtIcon | null;
  bubbleInteractive: boolean;
  suggestedPrompt?: string | null;
}

function truncateThoughtTitle(title: string, maxLen: number): string {
  const clean = title.trim().replace(/\s+/g, ' ');
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, Math.max(4, maxLen - 1)).trimEnd()}…`;
}

/**
 * Pure deterministic companion brain that quietly evaluates the user's real live
 * schedule between chats and surfaces at most one calm, non-punitive micro-nudge.
 * Never interrupts during active deep focus or late-night sleep hours.
 */
export function deriveCharlieProactiveThought(
  context: CharlieScheduleContext
): CharlieProactiveThought | null {
  if (context.isFocusActive) return null;
  if (context.nowHour >= 23 || context.nowHour < 6) return null;

  const nextMins = context.nextBlockStartsInMinutes;
  const nextTitle = context.nextBlockTitle?.trim() || '';
  if (nextTitle && typeof nextMins === 'number' && Number.isFinite(nextMins) && nextMins >= 1 && nextMins <= 15) {
    const rounded = Math.max(1, Math.round(nextMins));
    return {
      id: `upcoming:${nextTitle.toLowerCase().slice(0, 24)}`,
      mood: 'excited',
      thoughtIcon: 'exclamation',
      shortBubble: `In ${rounded}m: ${truncateThoughtTitle(nextTitle, 18)}\u00A0→`,
      detailLine: `Starting soon — tap to prep your next step.`,
      suggestedPrompt: `Help me prep for "${nextTitle}" starting in ${rounded} minutes.`,
      priority: 100,
    };
  }

  if (
    context.totalTodayCount >= 2 &&
    context.completedTodayCount >= context.totalTodayCount &&
    context.overdueCount === 0
  ) {
    return {
      id: `all-done:${context.completedTodayCount}`,
      mood: 'proud',
      thoughtIcon: 'finished',
      shortBubble: `All ${context.completedTodayCount} done! Plan tomorrow?\u00A0→`,
      detailLine: `Job finished cleanly — ready for a calm tomorrow.`,
      suggestedPrompt: `I finished all ${context.completedTodayCount} items today. Help me sketch a calm plan for tomorrow.`,
      priority: 90,
    };
  }

  if (context.overdueCount > 0) {
    const noun = context.overdueCount === 1 ? 'block' : 'blocks';
    return {
      id: `overdue:${context.overdueCount}`,
      mood: 'pondering',
      thoughtIcon: 'hurry',
      shortBubble: `Plans shifted? Rebalance Day\u00A0→`,
      detailLine: `${context.overdueCount} ${noun} ready to slide cleanly into open space.`,
      suggestedPrompt: `I have ${context.overdueCount} unconfirmed ${noun}. Gently rebalance my remaining schedule today.`,
      priority: 85,
    };
  }

  if (context.inboxCount > 0 && context.remainingFreeMinutes >= 30) {
    const noun = context.inboxCount === 1 ? 'task' : 'tasks';
    return {
      id: `inbox:${context.inboxCount}`,
      mood: 'pondering',
      thoughtIcon: 'question',
      shortBubble: `${context.inboxCount} inbox ${noun} can fit today\u00A0→`,
      detailLine: `You have ${Math.round(context.remainingFreeMinutes)}m open — slot them in?`,
      suggestedPrompt: `Fit my ${context.inboxCount} unscheduled inbox ${noun} into open slots today.`,
      priority: 70,
    };
  }

  if (
    context.totalTodayCount >= 3 &&
    context.completedTodayCount >= Math.ceil(context.totalTodayCount / 2) &&
    context.completedTodayCount < context.totalTodayCount
  ) {
    return {
      id: `momentum:${context.completedTodayCount}/${context.totalTodayCount}`,
      mood: 'proud',
      thoughtIcon: 'happy',
      shortBubble: `${context.completedTodayCount}/${context.totalTodayCount} done — nice pace!\u00A0→`,
      detailLine: `Over halfway through today's blocks.`,
      suggestedPrompt: `I'm ${context.completedTodayCount} of ${context.totalTodayCount} done today. Help me pace the rest calmly.`,
      priority: 55,
    };
  }

  if (context.totalTodayCount === 0 && context.nowHour >= 6 && context.nowHour <= 20) {
    return {
      id: `empty-day:${context.nowHour < 12 ? 'am' : 'pm'}`,
      mood: 'pondering',
      thoughtIcon: 'question',
      shortBubble: 'Open day — build a calm plan?\u00A0→',
      detailLine: `Start with 1 anchor + 2 focus blocks.`,
      suggestedPrompt: 'Build a balanced, realistic schedule for the rest of my day.',
      priority: 45,
    };
  }

  if (
    context.nowHour >= 18 &&
    context.nowHour <= 21 &&
    context.remainingFreeMinutes >= 45 &&
    context.totalTodayCount > 0
  ) {
    return {
      id: 'evening-slot',
      mood: 'pondering',
      thoughtIcon: 'happy',
      shortBubble: 'Free evening slot — plan 1h? →',
      detailLine: `Quiet 1-hour window before wind-down.`,
      suggestedPrompt:
        'I have open time this evening. Suggest one meaningful 1-hour block before wind-down.',
      priority: 35,
    };
  }

  return null;
}

/**
 * Generates 3 crisp, schedule-aware 1-tap starter prompts for Charlie Blue's chat
 * sheet so opening him feels genuinely aware of your live day.
 */
export function buildCharlieSmartStarters(
  context?: CharlieScheduleContext | null
): Array<{ label: string; text: string }> {
  const starters: Array<{ label: string; text: string }> = [];
  const pushUnique = (label: string, text: string) => {
    if (starters.length >= 3) return;
    if (starters.some((s) => s.label === label)) return;
    starters.push({ label, text });
  };

  if (context) {
    if (context.overdueCount > 0) {
      const noun = context.overdueCount === 1 ? 'block' : 'blocks';
      pushUnique(
        `Rebalance ${context.overdueCount} ${noun}`,
        `I have ${context.overdueCount} unconfirmed ${noun}. Gently rebalance my remaining day.`
      );
    }

    if (
      context.nextBlockTitle &&
      typeof context.nextBlockStartsInMinutes === 'number' &&
      context.nextBlockStartsInMinutes >= 1 &&
      context.nextBlockStartsInMinutes <= 25
    ) {
      pushUnique(
        `Prep for ${truncateThoughtTitle(context.nextBlockTitle, 16)}`,
        `Break "${context.nextBlockTitle}" into 3 quick starter steps so I can begin smoothly.`
      );
    }

    if (context.inboxCount > 0) {
      const noun = context.inboxCount === 1 ? 'task' : 'tasks';
      pushUnique(
        `Fit ${context.inboxCount} inbox ${noun} today`,
        `Fit my ${context.inboxCount} unscheduled inbox ${noun} into open slots today.`
      );
    }

    if (
      context.totalTodayCount >= 2 &&
      context.completedTodayCount >= context.totalTodayCount
    ) {
      pushUnique(
        'Sketch tomorrow’s plan',
        'I finished everything today. Help me sketch a calm plan for tomorrow.'
      );
    }

    if (
      context.nowHour >= 18 &&
      context.nowHour <= 22 &&
      context.remainingFreeMinutes >= 45
    ) {
      pushUnique(
        'Plan a 1h evening block',
        'Schedule a calm 1-hour focus block this evening before my wind-down.'
      );
    }
  }

  pushUnique('Schedule a 2h focus block', 'Schedule Deep focus work today for 2h');
  pushUnique('I am behind schedule', 'I am behind by 30m, gently fix my day');
  pushUnique('Build a balanced day', 'Build a balanced, calm schedule for the rest of my day');

  return starters.slice(0, 3);
}

/**
 * Pure follow-through physics for Charlie Blue's signature floating golden North-Star
 * spark: trails slightly counter to eye/head lean so secondary motion feels organic.
 */
export function computeCharlieSparkLag(
  eyeShift: { x: number; y: number },
  mood: string
): { x: number; y: number; rotate: number; scale: number } {
  const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
  const lagX = clamp(-eyeShift.x * 0.42, -2.6, 2.6);
  const lagY = clamp(eyeShift.y * 0.22, -1.2, 1.2);
  const rotate = clamp(-eyeShift.x * 2.4, -14, 14);
  const scale =
    mood === 'celebrating' || mood === 'excited' || mood === 'affectionate'
      ? 1.14
      : mood === 'focused'
        ? 1.06
        : mood === 'sleepy'
          ? 0.84
          : 1;

  return {
    x: Number(lagX.toFixed(2)),
    y: Number(lagY.toFixed(2)),
    rotate: Number(rotate.toFixed(1)),
    scale,
  };
}

/**
 * Pure deterministic state machine governing Charlie Blue's live presence across
 * the application: alive breathing/sitting, strolling/walking, inspecting what you
 * type or tap, affectionate head-pats, playful tap reactions, rapid-shake dizziness,
 * deep-focus calm mode, subtle between-chats pondering nudges, celebration jumps,
 * and running in to ring the golden bell when alarms fire.
 */
export function resolveCharlieBehavior(input: CharlieBehaviorInput): CharlieBehaviorState {
  if (input.hasActiveAlarm) {
    return {
      action: 'ringing',
      gaze: 'center',
      offsetX: -12,
      bubbleText: 'Time to go!',
      bubbleDetail: 'Your scheduled block is ready — tap to focus.',
      thoughtIcon: 'exclamation',
      bubbleInteractive: false,
      suggestedPrompt: null,
    };
  }

  if (input.isAngry) {
    return {
      action: 'angry',
      gaze: 'center',
      offsetX: 0,
      bubbleText: 'Hey! Easy on the pokes!',
      bubbleDetail: 'Tap once to chat or drag me anywhere.',
      thoughtIcon: 'angry',
      bubbleInteractive: false,
      suggestedPrompt: null,
    };
  }

  if (input.isShocked) {
    return {
      action: 'shock',
      gaze: 'center',
      offsetX: 0,
      bubbleText: 'Whoa—sudden jolt!',
      bubbleDetail: 'Hold steady—I almost slid right off.',
      thoughtIcon: 'shock',
      bubbleInteractive: false,
      suggestedPrompt: null,
    };
  }

  if (input.isDragging) {
    return {
      action: 'sitting',
      gaze: 'up',
      offsetX: 0,
      bubbleText: 'Moving me over here?',
      bubbleDetail: 'Drop me anywhere on your screen.',
      thoughtIcon: 'question',
      bubbleInteractive: false,
      suggestedPrompt: null,
    };
  }

  if (input.isConfused) {
    return {
      action: 'confused',
      gaze: 'up',
      offsetX: 0,
      bubbleText: 'Hmm? Nice new perch!',
      bubbleDetail: 'I will keep watch from right here.',
      thoughtIcon: 'question',
      bubbleInteractive: false,
      suggestedPrompt: null,
    };
  }

  if (input.isDizzy) {
    return {
      action: 'dizzy',
      gaze: 'center',
      offsetX: 0,
      bubbleText: 'Whoa—spinning!',
      bubbleDetail: 'Give me a second to catch my balance.',
      thoughtIcon: 'dizzy',
      bubbleInteractive: false,
      suggestedPrompt: null,
    };
  }

  if (input.isPetting) {
    return {
      action: 'affectionate',
      gaze: 'center',
      offsetX: 0,
      bubbleText: 'Hehe, ready when you are!',
      bubbleDetail: 'Tap anytime to plan or adjust your day.',
      thoughtIcon: 'happy',
      bubbleInteractive: false,
      suggestedPrompt: null,
    };
  }

  if (input.recentlyCompleted) {
    return {
      action: 'celebrating',
      gaze: 'up',
      offsetX: 0,
      bubbleText: 'Finished the job!',
      bubbleDetail: 'Block checked off — great momentum.',
      thoughtIcon: 'finished',
      bubbleInteractive: false,
      suggestedPrompt: null,
    };
  }

  if (input.isTapReacting) {
    return {
      action: 'excited',
      gaze: 'up',
      offsetX: -4,
      bubbleText: input.tapBubbleText || 'Ask Charlie →',
      bubbleDetail: input.proactiveThought?.detailLine ?? 'Tap to plan, reshuffle, or ask anything.',
      thoughtIcon: input.proactiveThought?.thoughtIcon ?? 'excited',
      bubbleInteractive: true,
      suggestedPrompt: input.proactiveThought?.suggestedPrompt ?? null,
    };
  }

  if (input.isCharlieSheetOpen) {
    return {
      action: 'thinking',
      gaze: 'up',
      offsetX: 0,
      bubbleText: null,
      bubbleDetail: null,
      thoughtIcon: null,
      bubbleInteractive: false,
      suggestedPrompt: null,
    };
  }

  if (input.isUserTyping) {
    return {
      action: 'inspecting',
      gaze: 'left',
      offsetX: -10,
      bubbleText: null,
      bubbleDetail: null,
      thoughtIcon: null,
      bubbleInteractive: false,
      suggestedPrompt: null,
    };
  }

  if (input.isCaptureOpen) {
    return {
      action: 'peeking',
      gaze: 'left',
      offsetX: -8,
      bubbleText: null,
      bubbleDetail: null,
      thoughtIcon: null,
      bubbleInteractive: false,
      suggestedPrompt: null,
    };
  }

  if (input.isInspectingPoint) {
    return {
      action: 'inspecting',
      gaze: 'center',
      offsetX: -6,
      bubbleText: null,
      bubbleDetail: null,
      thoughtIcon: null,
      bubbleInteractive: false,
      suggestedPrompt: null,
    };
  }

  if (input.isIdleSleeping || input.nowHour >= 23 || input.nowHour < 5) {
    return {
      action: 'sleepy',
      gaze: 'down',
      offsetX: 0,
      bubbleText: input.isIdleSleeping ? 'Power-napping…' : null,
      bubbleDetail: input.isIdleSleeping ? 'Tap anywhere to wake me up.' : null,
      thoughtIcon: input.isIdleSleeping ? 'sleep' : null,
      bubbleInteractive: false,
      suggestedPrompt: null,
    };
  }

  if (input.isFocusActive) {
    return {
      action: 'focused',
      gaze: 'up',
      offsetX: 0,
      bubbleText: null,
      bubbleDetail: null,
      thoughtIcon: null,
      bubbleInteractive: false,
      suggestedPrompt: null,
    };
  }

  if (input.proactiveThought) {
    return {
      action: input.proactiveThought.mood,
      gaze: input.proactiveThought.mood === 'pondering' ? 'up' : 'center',
      offsetX: -6,
      bubbleText: input.proactiveThought.shortBubble,
      bubbleDetail: input.proactiveThought.detailLine ?? null,
      thoughtIcon: input.proactiveThought.thoughtIcon ?? 'question',
      bubbleInteractive: true,
      suggestedPrompt: input.proactiveThought.suggestedPrompt,
    };
  }

  if (input.isPondering) {
    return {
      action: 'pondering',
      gaze: 'up',
      offsetX: -4,
      bubbleText: null,
      bubbleDetail: null,
      thoughtIcon: null,
      bubbleInteractive: false,
      suggestedPrompt: null,
    };
  }

  if (input.isIdleSittingLow) {
    return {
      action: 'sitting',
      gaze: 'down',
      offsetX: 0,
      bubbleText: null,
      bubbleDetail: null,
      thoughtIcon: null,
      bubbleInteractive: false,
      suggestedPrompt: null,
    };
  }

  if (input.roamPhase === 'walk_left') {
    return {
      action: 'walking',
      gaze: 'left',
      offsetX: -28,
      bubbleText: null,
      bubbleDetail: null,
      thoughtIcon: null,
      bubbleInteractive: false,
      suggestedPrompt: null,
    };
  }

  if (input.roamPhase === 'walk_right') {
    return {
      action: 'walking',
      gaze: 'right',
      offsetX: 0,
      bubbleText: null,
      bubbleDetail: null,
      thoughtIcon: null,
      bubbleInteractive: false,
      suggestedPrompt: null,
    };
  }

  if (input.allDoneToday) {
    return {
      action: 'proud',
      gaze: 'center',
      offsetX: 0,
      bubbleText: null,
      bubbleDetail: null,
      thoughtIcon: 'finished',
      bubbleInteractive: false,
      suggestedPrompt: null,
    };
  }

  return {
    action: 'sitting',
    gaze: 'center',
    offsetX: 0,
    bubbleText: null,
    bubbleDetail: null,
    thoughtIcon: null,
    bubbleInteractive: false,
    suggestedPrompt: null,
  };
}

/**
 * Computes a smooth, bounded [-1, 1] eye & head-lean vector from Charlie's center
 * toward any pointer, tap, or active input target on screen.
 */
export function computeCharlieGazeVector(params: {
  anchorX: number;
  anchorY: number;
  targetX: number;
  targetY: number;
  maxRadiusPx?: number;
}): CharlieGazeVector {
  const dx = params.targetX - params.anchorX;
  const dy = params.targetY - params.anchorY;
  const distance = Math.hypot(dx, dy);
  const maxRadius = Math.max(24, params.maxRadiusPx ?? 240);

  if (distance < 4) {
    return { x: 0, y: 0, direction: 'center', distance };
  }

  // Soft saturation so close movements feel crisp and far movements stay natural
  const strength = Math.min(1, distance / maxRadius);
  const ux = dx / distance;
  const uy = dy / distance;
  const x = Math.max(-1, Math.min(1, ux * strength));
  const y = Math.max(-1, Math.min(1, uy * strength));

  let direction: CharlieGazeDirection = 'center';
  if (Math.abs(x) >= Math.abs(y) && Math.abs(x) > 0.18) {
    direction = x < 0 ? 'left' : 'right';
  } else if (Math.abs(y) > 0.18) {
    direction = y < 0 ? 'up' : 'down';
  }

  return {
    x: Number(x.toFixed(3)),
    y: Number(y.toFixed(3)),
    direction,
    distance: Math.round(distance),
  };
}

/**
 * Evaluates a single accelerometer sample (m/s^2) and returns whether it exceeds
 * a deliberate rapid phone shake impulse threshold.
 */
export function detectShakeImpulse(params: {
  ax: number;
  ay: number;
  az: number;
  includesGravity?: boolean;
  threshold?: number;
}): boolean {
  const { ax, ay, az, includesGravity = false } = params;
  if (!Number.isFinite(ax) || !Number.isFinite(ay) || !Number.isFinite(az)) {
    return false;
  }
  const magnitude = Math.hypot(ax, ay, az);
  const effective = includesGravity ? Math.abs(magnitude - 9.81) : magnitude;
  const threshold = params.threshold ?? 14.5;
  return effective >= threshold;
}

/**
 * Determines whether a sequence of shake impulses within a sliding time window
 * should activate Charlie Blue's dizzy state.
 */
export function shouldTriggerDizzyFromShakes(
  impulseTimestampsMs: number[],
  nowMs: number,
  options?: { windowMs?: number; minImpulses?: number }
): { triggered: boolean; recentTimestamps: number[] } {
  const windowMs = options?.windowMs ?? 900;
  const minImpulses = options?.minImpulses ?? 3;
  const recentTimestamps = impulseTimestampsMs.filter(
    (ts) => ts <= nowMs && nowMs - ts <= windowMs
  );
  return {
    triggered: recentTimestamps.length >= minImpulses,
    recentTimestamps,
  };
}

/**
 * Determines whether rapid repeated taps/pokes on Charlie Blue should make him
 * adorably dizzy (works identically on mobile touch and desktop mouse).
 */
export function shouldTriggerDizzyFromTaps(
  tapTimestampsMs: number[],
  nowMs: number,
  options?: { windowMs?: number; minTaps?: number }
): { triggered: boolean; recentTimestamps: number[] } {
  const windowMs = options?.windowMs ?? 1500;
  const minTaps = options?.minTaps ?? 4;
  const recentTimestamps = tapTimestampsMs.filter(
    (ts) => ts <= nowMs && nowMs - ts <= windowMs
  );
  return {
    triggered: recentTimestamps.length >= minTaps,
    recentTimestamps,
  };
}

/**
 * Sanitizes chat history entries before posting to /api/jarvis/command so blank
 * or non-string assistant bubbles can never trigger 400 validation failures.
 */
export function sanitizeCharlieHistory(
  messages: Array<{ id?: string; role: 'user' | 'jarvis' | 'assistant'; text?: unknown }>,
  limit: number = 8
): Array<{ role: 'user' | 'assistant'; text: string }> {
  const cleaned: Array<{ role: 'user' | 'assistant'; text: string }> = [];
  for (const m of messages) {
    if (m.id === 'welcome') continue;
    if (typeof m.text !== 'string') continue;
    const trimmed = m.text.trim();
    if (!trimmed) continue;
    cleaned.push({
      role: m.role === 'user' ? 'user' : 'assistant',
      text: trimmed.slice(0, 1000),
    });
  }
  return cleaned.slice(-Math.max(1, limit));
}

export type CaptureEntryKind = 'TASK' | 'EVENT' | 'REMINDER' | 'TODO_LIST';

/**
 * Splits multiline or comma-separated checklist lines into clean unique To-Do steps.
 */
export function parseChecklistSteps(rawItems: string[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of rawItems) {
    const clean = raw.replace(/^[-*•\d.)\s]+/, '').trim().slice(0, 140);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= 20) break;
  }
  return out;
}
