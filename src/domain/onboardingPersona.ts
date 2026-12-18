import type { OnboardingDraft, UserPersona } from './types';
import { PSYCHOLOGY_STYLE_OPTIONS, type PsychologyStyleId } from './onboardingSteps';
import type { TailoredStarterOption } from './onboardingPersonalization';

export type LifeFieldId =
  | 'student'
  | 'founder'
  | 'corporate'
  | 'creative'
  | 'tech'
  | 'care'
  | 'family'
  | 'freelance'
  | 'custom';

export interface LifeFieldOption {
  id: Exclude<LifeFieldId, 'custom'>;
  label: string;
  shortHint: string;
  persona: UserPersona;
  charlieReaction: string;
  defaultMotto: string;
  starters: readonly TailoredStarterOption[];
}

export const LIFE_FIELD_OPTIONS: readonly LifeFieldOption[] = [
  {
    id: 'student',
    label: 'Student / Studying',
    shortHint: 'Classes, exams & study flow',
    persona: 'STUDENT',
    charlieReaction:
      'Balancing lectures, revision, and actual rest is tough — I will protect your meals and slot clean study blocks.',
    defaultMotto: 'Focused study blocks with real breaks beat late-night cramming.',
    starters: [
      { id: 'field-study-1', title: 'Deep study block for key course', durationMinutes: 60, category: 'Studies', matchedLoadId: 'studies' },
      { id: 'field-study-2', title: 'Review lecture notes & practice set', durationMinutes: 45, category: 'Studies', matchedLoadId: 'studies' },
    ],
  },
  {
    id: 'founder',
    label: 'Founder / Business',
    shortHint: 'Building, shipping & decisions',
    persona: 'FOUNDER',
    charlieReaction:
      'Wearing ten hats eats your focus fast — I will guard your #1 needle-mover before messages take over.',
    defaultMotto: 'Protect the highest-leverage build block before the noise starts.',
    starters: [
      { id: 'field-founder-1', title: 'Ship top product or growth priority', durationMinutes: 90, category: 'Business', matchedLoadId: 'business' },
      { id: 'field-founder-2', title: 'Customer follow-ups & key decisions', durationMinutes: 45, category: 'Business', matchedLoadId: 'business' },
    ],
  },
  {
    id: 'corporate',
    label: '9-to-5 / Career',
    shortHint: 'Meetings, deliverables & hard stop',
    persona: 'WORKER',
    charlieReaction:
      'Back-to-back calls leave zero breathing room — I will carve clear focus pockets and protect your evening wind-down.',
    defaultMotto: 'Finish what matters during work hours so your evening stays yours.',
    starters: [
      { id: 'field-corp-1', title: 'Finish primary work deliverable', durationMinutes: 60, category: 'Work', matchedLoadId: 'work' },
      { id: 'field-corp-2', title: 'Clear inbox & prep next meeting', durationMinutes: 30, category: 'Work', matchedLoadId: 'work' },
    ],
  },
  {
    id: 'creative',
    label: 'Creative / Design',
    shortHint: 'Maker hours, art & studio work',
    persona: 'ARTIST',
    charlieReaction:
      'Creative work hates fragmented 15-minute scraps — I will protect uninterrupted maker space and guilt-free recharge.',
    defaultMotto: 'Uninterrupted maker time plus real rest fuels the best work.',
    starters: [
      { id: 'field-creative-1', title: 'Uninterrupted creative studio session', durationMinutes: 90, category: 'Creative', matchedLoadId: 'ideas' },
      { id: 'field-creative-2', title: 'Draft, edit & polish current piece', durationMinutes: 45, category: 'Creative', matchedLoadId: 'ideas' },
    ],
  },
  {
    id: 'tech',
    label: 'Engineer / Tech',
    shortHint: 'Deep code, debugging & reviews',
    persona: 'WORKER',
    charlieReaction:
      'Context switching kills deep technical flow — I will group shallow reviews away from your long build blocks.',
    defaultMotto: 'Guard long uninterrupted build blocks and batch shallow pings.',
    starters: [
      { id: 'field-tech-1', title: 'Deep engineering / coding sprint', durationMinutes: 90, category: 'Work', matchedLoadId: 'work' },
      { id: 'field-tech-2', title: 'PR reviews & ticket triage', durationMinutes: 30, category: 'Work', matchedLoadId: 'work' },
    ],
  },
  {
    id: 'care',
    label: 'Healthcare / Care',
    shortHint: 'Shifts, service & real recovery',
    persona: 'CUSTOM',
    charlieReaction:
      'When your day revolves around caring for others, your own meals and recovery come first — I will keep your schedule gentle.',
    defaultMotto: 'Protect real recovery and meals so you can show up steady.',
    starters: [
      { id: 'field-care-1', title: 'Prep essentials & shift check', durationMinutes: 30, category: 'Personal', matchedLoadId: 'personal' },
      { id: 'field-care-2', title: 'Personal admin & decompression', durationMinutes: 30, category: 'Personal', matchedLoadId: 'personal' },
    ],
  },
  {
    id: 'family',
    label: 'Parent / Home',
    shortHint: 'Family anchors, errands & calm',
    persona: 'CUSTOM',
    charlieReaction:
      'Family life moves fast and plans shift — I will lock your key home anchors and keep personal wins realistic.',
    defaultMotto: 'Anchor the household essentials first, then claim calm personal pockets.',
    starters: [
      { id: 'field-family-1', title: 'Family logistics & household reset', durationMinutes: 45, category: 'Home', matchedLoadId: 'home' },
      { id: 'field-family-2', title: 'Quiet personal priority window', durationMinutes: 45, category: 'Personal', matchedLoadId: 'personal' },
    ],
  },
  {
    id: 'freelance',
    label: 'Freelance / Multi-role',
    shortHint: 'Clients, projects & side quests',
    persona: 'FREELANCER',
    charlieReaction:
      'Running multiple clients or roles needs clean boundaries — I will separate client delivery from admin and personal recharge.',
    defaultMotto: 'Separate client delivery, admin, and rest so every role breathes.',
    starters: [
      { id: 'field-free-1', title: 'Deliver key client milestone', durationMinutes: 60, category: 'Business', matchedLoadId: 'business' },
      { id: 'field-free-2', title: 'Invoicing, proposals & client messages', durationMinutes: 30, category: 'Business', matchedLoadId: 'business' },
    ],
  },
] as const;

export interface TailoredMindFlowChoice {
  id: PsychologyStyleId;
  title: string;
  subtitle: string;
  charliePrepNote: string;
}

/**
 * Returns psychological mind-flow options tailored to the user's real-life field
 * instead of generic form toggles.
 */
export function getTailoredMindFlowChoices(
  fieldId: LifeFieldId | null,
  customField = ''
): readonly TailoredMindFlowChoice[] {
  const customLabel = customField.trim();

  if (fieldId === 'student') {
    return [
      {
        id: 'deep_first',
        title: 'Hardest subject first',
        subtitle: 'Tackle exam prep or tough reading while my mind is sharpest',
        charliePrepNote: 'I will place your toughest study block in your peak energy window.',
      },
      {
        id: 'gentle_pace',
        title: 'Short bursts + real breaks',
        subtitle: 'Steady study blocks with 20m breathers so I stay consistent',
        charliePrepNote: 'I will keep generous buffers between study sessions to prevent fatigue.',
      },
      {
        id: 'rhythm_guard',
        title: 'Fixed meals & study rhythm',
        subtitle: 'Lock classes, meals, and sleep first, then fit study around them',
        charliePrepNote: 'I will lock your meals and rest anchors before placing coursework.',
      },
    ];
  }

  if (fieldId === 'founder' || fieldId === 'freelance') {
    return [
      {
        id: 'deep_first',
        title: 'Ship the #1 needle-mover first',
        subtitle: 'Protect one big build or client block before messages open',
        charliePrepNote: 'I will reserve your freshest hours for your highest-leverage milestone.',
      },
      {
        id: 'gentle_pace',
        title: 'Sustainable founder pace',
        subtitle: 'Keep breathing room between priorities so I never burn out',
        charliePrepNote: 'I will space your priorities with 20m buffers for clean transitions.',
      },
      {
        id: 'rhythm_guard',
        title: 'Strict boundaries & recharge',
        subtitle: 'Protect meals, workouts, and a real stop time every single day',
        charliePrepNote: 'I will defend your recharge blocks so work never swallows the whole day.',
      },
    ];
  }

  if (fieldId === 'creative') {
    return [
      {
        id: 'deep_first',
        title: 'Uninterrupted maker block first',
        subtitle: 'Create while inspiration is fresh, handle admin later',
        charliePrepNote: 'I will guard a clean creative window before shallow tasks creep in.',
      },
      {
        id: 'gentle_pace',
        title: 'Spacious, unhurried flow',
        subtitle: 'Leave open margin between blocks so ideas have room to breathe',
        charliePrepNote: 'I will add extra open buffer space around your creative sessions.',
      },
      {
        id: 'rhythm_guard',
        title: 'Anchor daily rituals first',
        subtitle: 'Steady coffee, meals, and walks keep my creative output reliable',
        charliePrepNote: 'I will anchor your daily rituals first and flow projects around them.',
      },
    ];
  }

  if (fieldId === 'family' || fieldId === 'care') {
    return [
      {
        id: 'deep_first',
        title: 'One meaningful win early',
        subtitle: 'Claim one clear priority before the day gets unpredictable',
        charliePrepNote: 'I will spotlight one realistic priority in your earliest open slot.',
      },
      {
        id: 'gentle_pace',
        title: 'Flexible, forgiving pacing',
        subtitle: 'Extra breathing room so sudden shifts never derail my whole day',
        charliePrepNote: 'I will leave extra cushion between blocks so shifts stay calm.',
      },
      {
        id: 'rhythm_guard',
        title: 'Protect meals & reset anchors',
        subtitle: 'Keep core household and self-care times steady every day',
        charliePrepNote: 'I will protect your meal and reset anchors as immovable foundation blocks.',
      },
    ];
  }

  const roleContext = customLabel ? ` for ${customLabel}` : '';
  return [
    {
      id: 'deep_first',
      title: 'One big win while energy is high',
      subtitle: `Protect my top priority${roleContext} before shallow tasks pile up`,
      charliePrepNote: 'I will place your main focus block in your strongest energy window.',
    },
    {
      id: 'gentle_pace',
      title: 'Steady pace with breathing room',
      subtitle: 'Build calm momentum with 20-minute buffers so I never feel rushed',
      charliePrepNote: 'I will keep generous breathing space between blocks all day.',
    },
    {
      id: 'rhythm_guard',
      title: 'Meals & daily rhythm come first',
      subtitle: 'Lock rest, meals, and recharge first, then slot work cleanly around them',
      charliePrepNote: 'I will anchor your daily recharge habits before fitting work in.',
    },
  ];
}

export function buildCharlieIdentityReply(
  firstName: string,
  fieldId: LifeFieldId | null,
  customField = ''
): string {
  const greet = firstName ? `${firstName}, ` : '';
  if (fieldId === 'custom' && customField.trim()) {
    return `${greet}got it — ${customField.trim()}. I will tailor your timeline pacing and recharge anchors around how your real days move.`;
  }
  const found = LIFE_FIELD_OPTIONS.find((item) => item.id === fieldId);
  if (found) {
    return `${firstName ? `Nice to meet you, ${firstName}. ` : ''}${found.charlieReaction}`;
  }
  if (firstName) {
    return `Good to meet you, ${firstName}. Pick what fills most of your days so I can shape your timeline around real life.`;
  }
  return 'Hi, I am Charlie Blue. What should I call you, and what fills most of your days right now?';
}

export function applyLifeFieldToDraft(
  draft: OnboardingDraft,
  fieldId: LifeFieldId | null,
  customField = '',
  customMindNote = ''
): OnboardingDraft {
  const found = LIFE_FIELD_OPTIONS.find((item) => item.id === fieldId);
  const persona: UserPersona = found ? found.persona : 'CUSTOM';
  const cleanedNote = customMindNote.trim();
  const cleanedField = customField.trim();

  const motto = cleanedNote
    ? cleanedNote.slice(0, 120)
    : found
      ? found.defaultMotto
      : cleanedField
        ? `Calm daily rhythm built around ${cleanedField}.`
        : draft.motto;

  return {
    ...draft,
    persona,
    motto,
  };
}

export function getFieldStarterOptions(
  fieldId: LifeFieldId | null
): readonly TailoredStarterOption[] {
  const found = LIFE_FIELD_OPTIONS.find((item) => item.id === fieldId);
  return found ? found.starters : [];
}

export type DayDerailerId =
  | 'context_switching'
  | 'overbooked'
  | 'starting_friction'
  | 'skipped_breaks'
  | 'unpredictable';

export interface DayDerailerOption {
  id: DayDerailerId;
  label: string;
  shortHint: string;
  recommendedBufferMinutes: number;
  protectiveRule: string;
  charlieEmpathy: string;
}

export const DAY_DERAILER_OPTIONS: readonly DayDerailerOption[] = [
  {
    id: 'context_switching',
    label: 'Messages & constant switching',
    shortHint: 'Shallow pings fracture my focus',
    recommendedBufferMinutes: 10,
    protectiveRule: 'Guard one uninterrupted focus block before shallow pings take over.',
    charlieEmpathy: 'Nothing drains willpower faster than bouncing between tabs every 10 minutes.',
  },
  {
    id: 'overbooked',
    label: 'Cramming too much in',
    shortHint: 'Back-to-back tasks leave zero margin',
    recommendedBufferMinutes: 15,
    protectiveRule: 'Keep 15m breathing buffers between blocks and cap overload honestly.',
    charlieEmpathy: 'An overstuffed plan fails by noon — breathing room makes finishing feel calm.',
  },
  {
    id: 'starting_friction',
    label: 'Hard to start the first task',
    shortHint: 'I freeze when a task feels too big',
    recommendedBufferMinutes: 10,
    protectiveRule: 'Start with one clear, sized priority instead of a wall of 12 overdue chores.',
    charlieEmpathy: 'Starting is the hardest 5 minutes — one clear next block removes the wall.',
  },
  {
    id: 'skipped_breaks',
    label: 'Skipping meals & burning out',
    shortHint: 'I push through lunch and crash later',
    recommendedBufferMinutes: 15,
    protectiveRule: 'Lock meals and recharge anchors first so work routes cleanly around them.',
    charlieEmpathy: 'Skipping real food and recovery borrows energy from tomorrow at steep interest.',
  },
  {
    id: 'unpredictable',
    label: 'Sudden schedule shifts',
    shortHint: 'Other people or surprises derail my plan',
    recommendedBufferMinutes: 15,
    protectiveRule: 'Leave flexible open cushions so sudden shifts rebalance in one tap.',
    charlieEmpathy: 'Rigid plans shatter at the first surprise — flexible cushions keep you in control.',
  },
] as const;

export interface CharliePsychologySynthesis {
  archetypeLabel: string;
  reply: string;
  protectiveRule: string;
  recommendedBufferMinutes: number;
}

function buildNaturalDayPaceQuestion(
  firstName: string,
  fieldId: LifeFieldId | null
): string {
  const opener = firstName ? `Got it, ${firstName}.` : 'Got it.';
  switch (fieldId) {
    case 'founder':
      return `${opener} When you're building and juggling a lot, how do you like your day paced?`;
    case 'student':
      return `${opener} On a busy study day, how do you like your schedule to flow?`;
    case 'corporate':
      return `${opener} Between meetings and focused work, how do you like your day paced?`;
    case 'creative':
      return `${opener} When you want to protect creative flow, how do you like your day shaped?`;
    case 'tech':
      return `${opener} When you're building and solving hard problems, how do you like your day paced?`;
    case 'care':
      return `${opener} Around demanding shifts and real recovery, how do you like your day paced?`;
    case 'family':
      return `${opener} When you're balancing home, people, and your own goals, how do you like your day paced?`;
    case 'freelance':
      return `${opener} When you're juggling clients and your own calendar, how do you like your day paced?`;
    default:
      return `${opener} On a normal day, how do you like to pace things so your head stays clear?`;
  }
}

export function buildCharliePsychologySynthesis(params: {
  firstName: string;
  fieldId: LifeFieldId | null;
  customField?: string;
  psychologyStyle: PsychologyStyleId;
  derailerId: DayDerailerId | null;
  customMindNote?: string;
}): CharliePsychologySynthesis {
  const choices = getTailoredMindFlowChoices(params.fieldId, params.customField);
  const activePace = choices.find((c) => c.id === params.psychologyStyle) ?? choices[1];
  const derailer = DAY_DERAILER_OPTIONS.find((d) => d.id === params.derailerId) ?? null;
  const field = LIFE_FIELD_OPTIONS.find((f) => f.id === params.fieldId) ?? null;
  const roleLabel =
    params.fieldId === 'custom' && params.customField?.trim()
      ? params.customField.trim()
      : field?.label ?? 'your real rhythm';
  const namePrefix = params.firstName ? `${params.firstName}, ` : '';

  const archetypeLabel = activePace.title;

  const lowerAfterComma = (text: string): string => {
    if (/^I(?:\s|')/.test(text)) return text;
    return `${text.charAt(0).toLowerCase()}${text.slice(1)}`;
  };

  const reply = derailer
    ? `${namePrefix}${namePrefix ? lowerAfterComma(derailer.charlieEmpathy) : derailer.charlieEmpathy} For ${roleLabel}, ${lowerAfterComma(activePace.charliePrepNote)}`
    : buildNaturalDayPaceQuestion(params.firstName, params.fieldId);

  const protectiveRule = params.customMindNote?.trim()
    ? params.customMindNote.trim()
    : derailer
      ? derailer.protectiveRule
      : activePace.charliePrepNote;

  const stylePreset =
    PSYCHOLOGY_STYLE_OPTIONS.find((opt) => opt.id === params.psychologyStyle) ??
    PSYCHOLOGY_STYLE_OPTIONS[1];

  return {
    archetypeLabel,
    reply,
    protectiveRule,
    recommendedBufferMinutes: derailer
      ? derailer.recommendedBufferMinutes
      : stylePreset.bufferMinutes,
  };
}

