export type AuthPromptReason =
  | 'default'
  | 'save_plan'
  | 'first_momentum'
  | 'reminders'
  | 'charlie_blue'
  | 'add_event'
  | 'schedule_future'
  | 'exit_save'
  | 'pro_feature';

export interface ContextualAuthCopy {
  badgeText: string;
  title: string;
  subtitle: string;
  dismissLabel: string;
}

/**
 * Psychological, context-aware sign-in copy shown AFTER the user has already
 * entered their live Promise Land timeline. Each trigger frames sign-in around
 * protecting what the user just built rather than blocking entry up front.
 */
export function getContextualAuthCopy(
  reason: AuthPromptReason,
  rawFirstName?: string | null
): ContextualAuthCopy {
  const cleanName = (rawFirstName ?? '').trim().split(/\s+/)[0] ?? '';
  const hasRealName =
    Boolean(cleanName) &&
    cleanName.toLowerCase() !== 'friend' &&
    cleanName.toLowerCase() !== 'planner';
  const namePrefix = hasRealName ? `${cleanName}, ` : '';

  switch (reason) {
    case 'first_momentum':
      return {
        badgeText: 'Nice momentum · Free Founding Access',
        title: hasRealName ? `Keep ${cleanName}’s plan synced & safe` : 'Keep your plan synced & safe',
        subtitle: `${namePrefix}you’re already moving. Sign in free in 10 seconds so your tasks, daily anchors, and progress stay saved on your phone and laptop.`,
        dismissLabel: 'Keep using on this device',
      };
    case 'reminders':
      return {
        badgeText: 'Timely reminders · Free Founding Access',
        title: 'Turn on reminders across your devices',
        subtitle: `${namePrefix}sign in free so Prioritize can keep your alarms, focus nudges, and daily rhythm synced everywhere.`,
        dismissLabel: 'Use local reminders only',
      };
    case 'charlie_blue':
      return {
        badgeText: 'Charlie Blue · Founding 50 Lifetime Pro',
        title: 'Unlock Charlie Blue for your day',
        subtitle: `${namePrefix}sign in free to talk with Charlie Blue, auto-rebalance when plans shift, and claim your free lifetime Pro spot.`,
        dismissLabel: 'Keep exploring locally',
      };
    case 'add_event':
      return {
        badgeText: 'Protect your schedule · Free Founding Access',
        title: 'Save your new event & protect your plan',
        subtitle: `${namePrefix}your calm schedule is taking shape. Sign in free in 10 seconds so your events, recharge blocks, and reminders stay backed up everywhere.`,
        dismissLabel: 'Save on this device only',
      };
    case 'schedule_future':
      return {
        badgeText: 'Planning ahead · Free Founding Access',
        title: 'Save your plan for tomorrow & upcoming days',
        subtitle: `${namePrefix}you are already planning ahead. Sign in free so tomorrow’s timeline, reminders, and tasks stay synced when you return.`,
        dismissLabel: 'Keep on this device only',
      };
    case 'exit_save':
      return {
        badgeText: 'Don’t lose your calm day · First 50 Free',
        title: 'Save the day you just built before you go',
        subtitle: `${namePrefix}you’re currently in a local preview. Sign in free to keep your custom rhythm, recharge blocks, and Founding 50 lifetime Pro pass.`,
        dismissLabel: 'Continue without saving',
      };
    case 'pro_feature':
      return {
        badgeText: 'Founding Cohort · Free Lifetime Pro (First 50)',
        title: 'Claim your free Founding 50 Pro spot',
        subtitle: `${namePrefix}sign in free to unlock cloud sync, adaptive rhythm learning, and cross-device reminders — free for life while founding spots last.`,
        dismissLabel: 'Maybe later',
      };
    case 'save_plan':
      return {
        badgeText: 'Founding Cohort · Free for First 50',
        title: 'Keep this calm day safe across devices',
        subtitle: `${namePrefix}you’ve built a rhythm around your real life. Sign in free to back up your schedule and lock in lifetime Pro access.`,
        dismissLabel: 'Keep previewing locally',
      };
    default:
      return {
        badgeText: 'Prioritize Beta · Founding Cohort (50 Spots)',
        title: 'Create your private account',
        subtitle: 'Sync your timeline, habits, and Charlie Blue across every device.',
        dismissLabel: 'Continue on this device',
      };
  }
}
