import type { PrimaryGoal, UserPersona } from './types';

export type HeavyLoadId =
  | 'business'
  | 'work'
  | 'personal'
  | 'home'
  | 'studies'
  | 'ideas';

export interface HeavyLoadOption {
  id: HeavyLoadId;
  label: string;
  echoLabel: string;
  defaultStarter: {
    id: string;
    title: string;
    durationMinutes: number;
    category: string;
  };
  secondaryStarter: {
    id: string;
    title: string;
    durationMinutes: number;
    category: string;
  };
}

export interface TailoredStarterOption {
  id: string;
  title: string;
  durationMinutes: number;
  category: string;
  matchedLoadId: HeavyLoadId;
}

export const HEAVIEST_LOAD_OPTIONS: readonly HeavyLoadOption[] = [
  {
    id: 'business',
    label: 'Building a business',
    echoLabel: 'Business',
    defaultStarter: {
      id: 'business-priority',
      title: 'Ship top business priority',
      durationMinutes: 60,
      category: 'Business',
    },
    secondaryStarter: {
      id: 'business-clients',
      title: 'Client follow-ups & outreach',
      durationMinutes: 45,
      category: 'Business',
    },
  },
  {
    id: 'work',
    label: 'Work & career',
    echoLabel: 'Work & Career',
    defaultStarter: {
      id: 'work-deep-sprint',
      title: 'Deep focus work sprint',
      durationMinutes: 60,
      category: 'Work',
    },
    secondaryStarter: {
      id: 'work-inbox',
      title: 'Clear priority messages & admin',
      durationMinutes: 30,
      category: 'Work',
    },
  },
  {
    id: 'personal',
    label: 'Personal goals',
    echoLabel: 'Personal Goals',
    defaultStarter: {
      id: 'personal-craft',
      title: 'Protected personal goal block',
      durationMinutes: 45,
      category: 'Personal',
    },
    secondaryStarter: {
      id: 'personal-reset',
      title: 'Workout & energy reset',
      durationMinutes: 45,
      category: 'Health',
    },
  },
  {
    id: 'home',
    label: 'Home & family',
    echoLabel: 'Home & Family',
    defaultStarter: {
      id: 'home-errands',
      title: 'Home reset & key errands',
      durationMinutes: 45,
      category: 'Home',
    },
    secondaryStarter: {
      id: 'home-family',
      title: 'Unplugged family check-in',
      durationMinutes: 60,
      category: 'Family',
    },
  },
  {
    id: 'studies',
    label: 'Studies & exams',
    echoLabel: 'Studies & Exams',
    defaultStarter: {
      id: 'studies-focus',
      title: 'Focused study & notes sprint',
      durationMinutes: 50,
      category: 'Study',
    },
    secondaryStarter: {
      id: 'studies-review',
      title: 'Exam practice & review set',
      durationMinutes: 45,
      category: 'Study',
    },
  },
  {
    id: 'ideas',
    label: 'Too many ideas at once',
    echoLabel: 'Your Best Ideas',
    defaultStarter: {
      id: 'ideas-one-thing',
      title: 'Pick 1 idea & finish step one',
      durationMinutes: 45,
      category: 'Focus',
    },
    secondaryStarter: {
      id: 'ideas-brain-dump',
      title: 'Brain dump & sort open loops',
      durationMinutes: 30,
      category: 'Clarity',
    },
  },
] as const;

export const MAX_HEAVY_LOAD_PICKS = 2;

/**
 * Toggles a Screen 1 "Mirror" selection while keeping at most `maxPicks` (2) active.
 * Selecting a 3rd pill smoothly replaces the oldest choice so taps always feel responsive.
 */
export function toggleHeavyLoadSelection(
  current: readonly HeavyLoadId[],
  id: HeavyLoadId,
  maxPicks = MAX_HEAVY_LOAD_PICKS
): HeavyLoadId[] {
  if (current.includes(id)) {
    return current.filter((item) => item !== id);
  }
  if (current.length >= maxPicks) {
    return [...current.slice(current.length - maxPicks + 1), id];
  }
  return [...current, id];
}

/**
 * Formats the exact Screen 2 dynamic empathy echo line from the user's Screen 1 picks.
 * Example: ['business', 'personal'] ->
 *   "Got it. Let's protect your time for Business & Personal Goals without burning you out."
 */
export function formatMirrorEchoLine(
  selectedIds: readonly HeavyLoadId[],
  firstName?: string
): string {
  const cleanName = (firstName ?? '').trim();
  const prefix = cleanName ? `Got it, ${cleanName}.` : 'Got it.';
  const matched = selectedIds
    .map((id) => HEAVIEST_LOAD_OPTIONS.find((opt) => opt.id === id))
    .filter((opt): opt is HeavyLoadOption => Boolean(opt));

  if (matched.length === 0) {
    return `${prefix} Let's protect your time for what matters most without burning you out.`;
  }

  if (matched.length === 1) {
    return `${prefix} Let's protect your time for ${matched[0].echoLabel} without burning you out.`;
  }

  const first = matched[0].echoLabel;
  const second = matched[1].echoLabel;
  const connector = first.includes('&') || second.includes('&') ? ' and ' : ' & ';
  return `${prefix} Let's protect your time for ${first}${connector}${second} without burning you out.`;
}

/**
 * Returns 6 starter tasks ordered so tasks matching the user's chosen 1–2 load areas appear first.
 */
export function getTailoredStarterOptions(
  selectedIds: readonly HeavyLoadId[]
): TailoredStarterOption[] {
  const seen = new Set<string>();
  const ordered: TailoredStarterOption[] = [];

  const pushStarter = (
    opt: HeavyLoadOption,
    starter: HeavyLoadOption['defaultStarter']
  ) => {
    if (seen.has(starter.id)) return;
    seen.add(starter.id);
    ordered.push({
      ...starter,
      matchedLoadId: opt.id,
    });
  };

  for (const id of selectedIds) {
    const opt = HEAVIEST_LOAD_OPTIONS.find((o) => o.id === id);
    if (opt) {
      pushStarter(opt, opt.defaultStarter);
      pushStarter(opt, opt.secondaryStarter);
    }
  }

  for (const opt of HEAVIEST_LOAD_OPTIONS) {
    pushStarter(opt, opt.defaultStarter);
    if (ordered.length >= 6) break;
  }

  return ordered.slice(0, 6);
}

/**
 * Maps Screen 1 choices to OnboardingDraft persona & primaryGoal for downstream personalization.
 */
export function deriveOnboardingProfileFromLoads(selectedIds: readonly HeavyLoadId[]): {
  persona: UserPersona;
  primaryGoal: PrimaryGoal;
} {
  const primary = selectedIds[0];
  switch (primary) {
    case 'business':
      return { persona: 'FOUNDER', primaryGoal: 'DEEP_FOCUS' };
    case 'studies':
      return { persona: 'STUDENT', primaryGoal: 'BUILD_ROUTINE' };
    case 'home':
      return { persona: 'CUSTOM', primaryGoal: 'WORK_LIFE' };
    case 'ideas':
      return { persona: 'ARTIST', primaryGoal: 'CALM_CONTROL' };
    case 'personal':
      return { persona: 'FREELANCER', primaryGoal: 'BUILD_ROUTINE' };
    case 'work':
    default:
      return { persona: 'WORKER', primaryGoal: 'CALM_CONTROL' };
  }
}
