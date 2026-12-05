import type { PlanTier, SubscriptionStatus, UserSettings } from './types';

export interface PlanEntitlements {
  tier: PlanTier;
  isPro: boolean;
  maxHabits: number;
  maxRoutines: number;
  maxMemoryRules: number;
  dailyJarvisLimit: number;
  analyticsDays: number;
  cloudSync: boolean;
  customAlarmSounds: boolean;
}

export const FREE_LIMITS = {
  maxHabits: 3,
  maxRoutines: 5,
  maxMemoryRules: 3,
  dailyJarvisLimit: 5,
  analyticsDays: 7,
} as const;

export const PRO_PRICING = {
  monthly: {
    id: 'monthly' as const,
    label: 'Monthly',
    priceDisplay: '$6.99',
    periodLabel: 'per month',
    sublabel: 'Cancel anytime',
  },
  annual: {
    id: 'annual' as const,
    label: 'Annual',
    priceDisplay: '$49.99',
    monthlyEquivalent: '$4.16/mo',
    periodLabel: 'per year',
    savingsLabel: 'Save 40%',
    trialLabel: '7-day free trial',
  },
} as const;

export function isSubscriptionActive(
  planTier?: PlanTier,
  status?: SubscriptionStatus
): boolean {
  if (planTier === 'PRO') {
    if (!status) return true;
    return status === 'active' || status === 'trialing';
  }
  return status === 'active' || status === 'trialing';
}

export function getPlanEntitlements(
  user?: Pick<UserSettings, 'planTier' | 'subscriptionStatus'> | null
): PlanEntitlements {
  const isPro = isSubscriptionActive(user?.planTier, user?.subscriptionStatus);
  if (isPro) {
    return {
      tier: 'PRO',
      isPro: true,
      maxHabits: 50,
      maxRoutines: 30,
      maxMemoryRules: 50,
      dailyJarvisLimit: 500,
      analyticsDays: 30,
      cloudSync: true,
      customAlarmSounds: true,
    };
  }
  return {
    tier: 'FREE',
    isPro: false,
    maxHabits: FREE_LIMITS.maxHabits,
    maxRoutines: FREE_LIMITS.maxRoutines,
    maxMemoryRules: FREE_LIMITS.maxMemoryRules,
    dailyJarvisLimit: FREE_LIMITS.dailyJarvisLimit,
    analyticsDays: FREE_LIMITS.analyticsDays,
    cloudSync: true,
    customAlarmSounds: false,
  };
}

export function canAddHabit(currentActiveCount: number, entitlements: PlanEntitlements): boolean {
  return entitlements.isPro || currentActiveCount < entitlements.maxHabits;
}

export function canAddRoutine(currentActiveCount: number, entitlements: PlanEntitlements): boolean {
  return entitlements.isPro || currentActiveCount < entitlements.maxRoutines;
}

export function canAddMemoryRule(currentCount: number, entitlements: PlanEntitlements): boolean {
  return entitlements.isPro || currentCount < entitlements.maxMemoryRules;
}

export function mapStripeStatusToPlan(
  stripeStatus: string
): { planTier: PlanTier; subscriptionStatus: SubscriptionStatus } {
  const normalized = stripeStatus.toLowerCase();
  if (normalized === 'active' || normalized === 'trialing') {
    return {
      planTier: 'PRO',
      subscriptionStatus: normalized as SubscriptionStatus,
    };
  }
  if (normalized === 'past_due') {
    return { planTier: 'FREE', subscriptionStatus: 'past_due' };
  }
  if (normalized === 'canceled' || normalized === 'unpaid' || normalized === 'incomplete_expired') {
    return { planTier: 'FREE', subscriptionStatus: 'canceled' };
  }
  return { planTier: 'FREE', subscriptionStatus: 'inactive' };
}
