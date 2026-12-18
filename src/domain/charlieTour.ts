import { STORAGE_KEYS } from './storageKeys';

export type CharlieTourStepId = 'timeline' | 'capture' | 'charlie';

export interface CharlieTourStep {
  id: CharlieTourStepId;
  stepNumber: number;
  totalSteps: number;
  eyebrow: string;
  title: string;
  body: string;
  ctaLabel: string;
}

export const CHARLIE_TOUR_STORAGE_KEY = STORAGE_KEYS.CHARLIE_TOUR_DONE;
export const CHARLIE_TAP_HINT_STORAGE_KEY = STORAGE_KEYS.CHARLIE_TAP_HINT_SEEN;

function cleanTourFirstName(rawName?: string | null): string {
  const first = (rawName ?? '').trim().split(/\s+/)[0] ?? '';
  if (!first) return '';
  const lower = first.toLowerCase();
  if (lower === 'friend' || lower === 'planner' || lower === 'guest') return '';
  return first;
}

/**
 * Lightweight 3-step interactive walkthrough led by Charlie Blue on a user's
 * very first arrival on Today. Keeps copy warm, concise, and action-oriented.
 */
export function buildCharlieTourSteps(rawFirstName?: string | null): readonly CharlieTourStep[] {
  const firstName = cleanTourFirstName(rawFirstName);
  const welcomePrefix = firstName ? `Welcome home, ${firstName}. ` : '';

  return [
    {
      id: 'timeline',
      stepNumber: 1,
      totalSteps: 3,
      eyebrow: 'Quick Tour · 1 of 3',
      title: 'Your calm daily plan',
      body: `${welcomePrefix}Your meals and breaks stay safe here. Tap any task to start a timer, change its time, or check it off.`,
      ctaLabel: 'Next',
    },
    {
      id: 'capture',
      stepNumber: 2,
      totalSteps: 3,
      eyebrow: 'Quick Tour · 2 of 3',
      title: 'Add tasks or breaks anytime',
      body: 'Use the gold + button to add a task, a meeting, or a 20m coffee break — Prioritize fits it cleanly into your day.',
      ctaLabel: 'Next',
    },
    {
      id: 'charlie',
      stepNumber: 3,
      totalSteps: 3,
      eyebrow: 'Quick Tour · 3 of 3',
      title: 'Tap Charlie Blue when plans change',
      body: 'Running late, low on energy, or need to move things around? Tap me in the bottom corner anytime and I will fix your day.',
      ctaLabel: 'Got it, let’s go',
    },
  ] as const;
}

export function shouldShowFirstRunTour(params: {
  tourCompleted: boolean;
  isDemoAutostart: boolean;
  hasCompletedOnboarding: boolean;
}): boolean {
  if (!params.hasCompletedOnboarding) return false;
  if (params.isDemoAutostart) return false;
  return !params.tourCompleted;
}

export function shouldShowTapMeHint(params: {
  hintSeen: boolean;
  tourVisible: boolean;
  isDemoAutostart: boolean;
}): boolean {
  if (params.isDemoAutostart) return false;
  if (params.tourVisible) return false;
  return !params.hintSeen;
}
