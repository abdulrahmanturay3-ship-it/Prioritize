export type LoadingJourneyMode = 'auth' | 'workspace';

export interface LoadingJourneyStep {
  id: string;
  label: string;
  detail: string;
  progressPercent: number;
  minElapsedMs: number;
}

export interface LoadingJourneySnapshot {
  activeStep: LoadingJourneyStep;
  activeIndex: number;
  steps: readonly LoadingJourneyStep[];
  progressPercent: number;
  isSlowConnection: boolean;
  slowConnectionMessage: string | null;
}

const AUTH_JOURNEY_STEPS: readonly LoadingJourneyStep[] = [
  {
    id: 'boot',
    label: 'Starting Prioritize...',
    detail: 'Opening your daily plan',
    progressPercent: 22,
    minElapsedMs: 0,
  },
  {
    id: 'privacy',
    label: 'Checking your account & privacy...',
    detail: 'Keeping your personal plan private and safe',
    progressPercent: 52,
    minElapsedMs: 650,
  },
  {
    id: 'vital',
    label: 'Getting your vital schedule data...',
    detail: 'Loading your tasks, habits, and daily times',
    progressPercent: 78,
    minElapsedMs: 1650,
  },
  {
    id: 'almost',
    label: 'Almost there...',
    detail: 'Getting everything ready for your day',
    progressPercent: 93,
    minElapsedMs: 2800,
  },
] as const;

const WORKSPACE_JOURNEY_STEPS: readonly LoadingJourneyStep[] = [
  {
    id: 'vital',
    label: 'Getting vital schedule data...',
    detail: 'Loading today’s tasks and breaks',
    progressPercent: 32,
    minElapsedMs: 0,
  },
  {
    id: 'scan',
    label: 'Scanning habits & daily routines...',
    detail: 'Checking your daily habits and regular times',
    progressPercent: 64,
    minElapsedMs: 650,
  },
  {
    id: 'tune',
    label: 'Tuning your visual timeline...',
    detail: 'Fitting your tasks between wake-up and bedtime',
    progressPercent: 84,
    minElapsedMs: 1550,
  },
  {
    id: 'almost',
    label: 'Almost ready...',
    detail: 'Opening today’s plan',
    progressPercent: 95,
    minElapsedMs: 2600,
  },
] as const;

export const SLOW_CONNECTION_THRESHOLD_MS = 5500;

/**
 * Pure, deterministic state calculator for Prioritize's progressive loading journey.
 * Gives users clear, reassuring feedback ("Starting...", "Getting vital data...",
 * "Scanning...", "Almost there...") instead of staring at a blank or frozen screen.
 */
export function getLoadingJourneySnapshot(
  mode: LoadingJourneyMode,
  elapsedMs: number
): LoadingJourneySnapshot {
  const safeElapsed = Number.isFinite(elapsedMs) && elapsedMs > 0 ? elapsedMs : 0;
  const steps = mode === 'auth' ? AUTH_JOURNEY_STEPS : WORKSPACE_JOURNEY_STEPS;

  let activeIndex = 0;
  for (let i = 0; i < steps.length; i += 1) {
    if (safeElapsed >= steps[i].minElapsedMs) {
      activeIndex = i;
    }
  }

  const activeStep = steps[activeIndex];
  const nextStep = steps[activeIndex + 1];

  // Smoothly interpolate progress between the current stage and the next stage
  let progressPercent = activeStep.progressPercent;
  if (nextStep) {
    const span = Math.max(1, nextStep.minElapsedMs - activeStep.minElapsedMs);
    const localProgress = Math.min(1, Math.max(0, (safeElapsed - activeStep.minElapsedMs) / span));
    progressPercent = Math.round(
      activeStep.progressPercent +
        (nextStep.progressPercent - activeStep.progressPercent) * localProgress * 0.82
    );
  } else {
    // Gently creep from 93/95 up to 98 max while waiting on slow network
    const extra = Math.min(3, Math.floor((safeElapsed - activeStep.minElapsedMs) / 1500));
    progressPercent = Math.min(98, activeStep.progressPercent + extra);
  }

  const isSlowConnection = safeElapsed >= SLOW_CONNECTION_THRESHOLD_MS;

  return {
    activeStep,
    activeIndex,
    steps,
    progressPercent,
    isSlowConnection,
    slowConnectionMessage: isSlowConnection
      ? 'Connection is taking a little longer than usual — still working safely in the background.'
      : null,
  };
}
