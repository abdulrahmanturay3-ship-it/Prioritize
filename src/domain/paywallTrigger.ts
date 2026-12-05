export type PaywallMomentKind =
  | 'NONE'
  | 'MOMENTUM_MILESTONE'
  | 'POWER_TOOL_INTENT'
  | 'FREE_LIMIT_REACHED';

export interface PaywallEvaluationInput {
  isPro: boolean;
  completedTasksTotal: number;
  totalCheckIns: number;
  customListCount: number;
  daysSinceFirstUse?: number;
  requestedProTool?: string | null;
  dismissedRecently?: boolean;
}

export interface PaywallEvaluationResult {
  shouldNudge: boolean;
  kind: PaywallMomentKind;
  headline: string;
  body: string;
  ctaLabel: string;
}

/**
 * Smart paywall timing engine modeled after top consumer productivity apps:
 * - Never interrupts onboarding or brand-new users with zero completed actions.
 * - Triggers soft contextual milestone cards once users prove momentum (3+ wins/check-ins).
 * - Triggers clear upgrade prompts when clicking Pro Power Tools or hitting free-tier limits.
 */
export function evaluatePaywallMoment(
  input: PaywallEvaluationInput
): PaywallEvaluationResult {
  if (input.isPro) {
    return {
      shouldNudge: false,
      kind: 'NONE',
      headline: '',
      body: '',
      ctaLabel: '',
    };
  }

  if (input.requestedProTool) {
    return {
      shouldNudge: true,
      kind: 'POWER_TOOL_INTENT',
      headline: `Unlock ${input.requestedProTool} with Pro`,
      body: 'Keep your daily Home timeline calm and simple while unlocking Jarvis AI, Daily Habits, Repeating Routines, and 30-Day Insights.',
      ctaLabel: 'See Pro Plans',
    };
  }

  if (input.customListCount >= 3) {
    return {
      shouldNudge: true,
      kind: 'FREE_LIMIT_REACHED',
      headline: 'You reached 3 custom lists',
      body: 'Upgrade to Prioritize Pro for unlimited lists, recurring routines, and smart AI replanning.',
      ctaLabel: 'Upgrade to Pro',
    };
  }

  const momentumScore = input.completedTasksTotal + input.totalCheckIns;
  if (!input.dismissedRecently && momentumScore >= 3) {
    return {
      shouldNudge: true,
      kind: 'MOMENTUM_MILESTONE',
      headline: `You are building real momentum (${momentumScore} wins logged)`,
      body: 'Ready to level up? Unlock Jarvis Assistant, Daily Habits, Repeating Timetables, and 30-Day Insights with Prioritize Pro.',
      ctaLabel: 'Explore Pro',
    };
  }

  return {
    shouldNudge: false,
    kind: 'NONE',
    headline: '',
    body: '',
    ctaLabel: '',
  };
}
