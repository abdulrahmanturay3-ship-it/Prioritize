import React, { useState } from 'react';
import { Check, Crown, ExternalLink, ShieldCheck, Sparkles } from 'lucide-react';
import { PRO_PRICING, type PlanEntitlements } from '../domain/subscription';
import { BottomSheet } from './primitives/BottomSheet';

interface PaywallSheetProps {
  open: boolean;
  onClose: () => void;
  entitlements: PlanEntitlements;
  stripeConfigured: boolean;
  hasBillingPortal: boolean;
  isSignedIn: boolean;
  reason?: string | null;
  checkoutUrl?: string | null;
  canToggleProPreview?: boolean;
  proPreviewEnabled?: boolean;
  onToggleProPreview?: (next: boolean) => void;
  onStartCheckout: (plan: 'monthly' | 'annual') => Promise<void>;
  onOpenPortal: () => Promise<void>;
  onSignIn: () => Promise<void>;
}

const PRO_BENEFITS = [
  {
    title: 'Live Voice Day Architect',
    detail: 'Speak your rough day idea hands-free and let AI structure your tasks and daily routines automatically.',
  },
  {
    title: 'Charlie Blue AI Assistant',
    detail: 'Add tasks, shift blocks, and reorganize your schedule in plain English.',
  },
  {
    title: 'Daily Habits & Streaks',
    detail: 'Track recurring daily habits with visual 7-day streaks inside your Dashboard.',
  },
  {
    title: 'Repeating Routines & 30-Day Insights',
    detail: 'Automate your weekly timetable and track focus time accuracy across devices.',
  },
];

export const PaywallSheet: React.FC<PaywallSheetProps> = ({
  open,
  onClose,
  entitlements,
  stripeConfigured,
  hasBillingPortal,
  isSignedIn,
  reason,
  checkoutUrl,
  canToggleProPreview = false,
  proPreviewEnabled = false,
  onToggleProPreview,
  onStartCheckout,
  onOpenPortal,
  onSignIn,
}) => {
  const [selectedPlan, setSelectedPlan] = useState<'annual' | 'monthly'>('annual');
  const [busy, setBusy] = useState(false);

  const handlePrimaryAction = async () => {
    setBusy(true);
    try {
      if (!isSignedIn) {
        await onSignIn();
        return;
      }
      if (entitlements.isPro && hasBillingPortal) {
        await onOpenPortal();
        return;
      }
      await onStartCheckout(selectedPlan);
    } finally {
      setBusy(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={entitlements.isPro ? 'Prioritize Pro' : 'Upgrade to Prioritize Pro'}
      subtitle={
        entitlements.isPro
          ? 'Your Pro tools are unlocked in the Dashboard.'
          : reason || 'Keep Home calm. Unlock structured Pro power tools anytime.'
      }
    >
      <div className="space-y-4">
        {/* Hero Value Banner */}
        <div className="rounded-[24px] bg-gradient-to-br from-[#4332C8] via-[#5B4BE7] to-[#745CF2] p-4 text-white space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2">
              <span className="w-8 h-8 rounded-xl bg-[#FBC94A] text-[#1A1B2E] flex items-center justify-center shrink-0">
                <Crown className="w-4 h-4" strokeWidth={2.4} />
              </span>
              <div>
                <div className="text-sm font-extrabold leading-tight">
                  {entitlements.isPro ? 'Pro Power Tools Active' : 'Unlock the Full Execution Suite'}
                </div>
                <div className="text-[11px] text-white/80 font-semibold">
                  {entitlements.isPro
                    ? proPreviewEnabled && !hasBillingPortal
                      ? 'Pro Preview mode enabled on this device'
                      : 'Active subscription billed securely via Stripe'
                    : 'Start with a 7-day free trial on Annual'}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Pro Benefit Checklist */}
        <div className="space-y-2.5 px-0.5">
          {PRO_BENEFITS.map((item) => (
            <div key={item.title} className="flex items-start gap-2.5">
              <span className="w-5 h-5 rounded-full bg-[#ECE9FF] text-[#4332C8] flex items-center justify-center shrink-0 mt-0.5">
                <Check className="w-3 h-3" strokeWidth={3} />
              </span>
              <div className="min-w-0">
                <div className="text-xs font-extrabold text-[#1A1B2E] leading-snug">
                  {item.title}
                </div>
                <p className="text-[11px] text-[#6A6C89] leading-relaxed">{item.detail}</p>
              </div>
            </div>
          ))}
        </div>

        {/* Plan Selector (only when not Pro) */}
        {!entitlements.isPro && (
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setSelectedPlan('annual')}
              className={`relative min-w-0 rounded-[20px] p-3 sm:p-3.5 text-left border-2 transition cursor-pointer ${
                selectedPlan === 'annual'
                  ? 'border-[#5B4BE7] bg-[#F5F3FF]'
                  : 'border-[#E8E6F5] bg-white hover:border-[#D3CCF8]'
              }`}
            >
              <div className="flex items-center justify-between gap-1 min-w-0">
                <span className="text-xs font-extrabold text-[#1A1B2E] truncate">Annual</span>
                <span className="text-[10px] font-extrabold text-[#1E7A4F] shrink-0 whitespace-nowrap">
                  {PRO_PRICING.annual.savingsLabel}
                </span>
              </div>
              <div className="text-lg font-extrabold text-[#1A1B2E] tabular-nums mt-1 whitespace-nowrap">
                {PRO_PRICING.annual.priceDisplay}
                <span className="text-[11px] font-semibold text-[#6A6C89]">/yr</span>
              </div>
              <div className="text-[11px] font-semibold text-[#5B4BE7] mt-0.5 leading-snug">
                {PRO_PRICING.annual.monthlyEquivalent} · {PRO_PRICING.annual.trialLabel}
              </div>
            </button>

            <button
              type="button"
              onClick={() => setSelectedPlan('monthly')}
              className={`relative min-w-0 rounded-[20px] p-3 sm:p-3.5 text-left border-2 transition cursor-pointer ${
                selectedPlan === 'monthly'
                  ? 'border-[#5B4BE7] bg-[#F5F3FF]'
                  : 'border-[#E8E6F5] bg-white hover:border-[#D3CCF8]'
              }`}
            >
              <div className="flex items-center justify-between gap-1 min-w-0">
                <span className="text-xs font-extrabold text-[#1A1B2E] truncate">Monthly</span>
                <span className="text-[10px] font-semibold text-[#6A6C89] shrink-0 whitespace-nowrap">
                  Flexible
                </span>
              </div>
              <div className="text-lg font-extrabold text-[#1A1B2E] tabular-nums mt-1 whitespace-nowrap">
                {PRO_PRICING.monthly.priceDisplay}
                <span className="text-[11px] font-semibold text-[#6A6C89]">/mo</span>
              </div>
              <div className="text-[11px] font-semibold text-[#6A6C89] mt-0.5 leading-snug">
                {PRO_PRICING.monthly.sublabel}
              </div>
            </button>
          </div>
        )}

        {/* Free Plan Summary */}
        {!entitlements.isPro && (
          <div className="rounded-2xl bg-[#F7F6FF] border border-[#EAE7F8] px-3.5 py-2.5 text-[11px] text-[#52546E] leading-relaxed">
            <span className="font-extrabold text-[#1A1B2E]">Free forever includes:</span>{' '}
            Home daily timeline, monthly Calendar, focus timer, task alarms, and Scheduled lists.
          </div>
        )}

        {/* Iframe-Safe Direct Stripe Checkout Link (when Stripe session is created inside an iframe) */}
        {checkoutUrl && !entitlements.isPro && (
          <a
            href={checkoutUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full min-h-[48px] px-4 rounded-2xl bg-[#1E7A4F] hover:bg-[#176440] text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-md transition"
          >
            <ExternalLink className="w-4 h-4 shrink-0" />
            <span>Continue to Secure Stripe Checkout</span>
          </a>
        )}

        {/* Primary Stripe CTA */}
        {(!entitlements.isPro || hasBillingPortal) && (
          <button
            type="button"
            disabled={busy || (isSignedIn && !stripeConfigured)}
            onClick={() => void handlePrimaryAction()}
            className="w-full min-h-[48px] px-4 rounded-2xl bg-[#5B4BE7] hover:bg-[#4B3CD6] active:scale-[0.98] disabled:opacity-55 disabled:cursor-not-allowed text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-md shadow-[#5B4BE7]/25 transition cursor-pointer"
          >
            {entitlements.isPro ? (
              <>
                <ExternalLink className="w-4 h-4 shrink-0" />
                <span>
                  {!stripeConfigured
                    ? 'Stripe Billing Portal Unavailable'
                    : busy
                      ? 'Opening Billing Portal...'
                      : 'Manage Subscription in Stripe'}
                </span>
              </>
            ) : !isSignedIn ? (
              <>
                <Sparkles className="w-4 h-4 text-[#FBC94A] shrink-0" />
                <span>Sign in with Google to Upgrade</span>
              </>
            ) : !stripeConfigured ? (
              <>
                <Sparkles className="w-4 h-4 text-[#FBC94A] shrink-0" />
                <span>Stripe Checkout Not Connected Yet</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4 text-[#FBC94A] shrink-0" />
                <span>
                  {busy
                    ? 'Creating Stripe Checkout...'
                    : selectedPlan === 'annual'
                      ? 'Start 7-Day Free Trial'
                      : 'Continue with Monthly Pro'}
                </span>
              </>
            )}
          </button>
        )}

        {/* Instant Free / Pro Preview Switch when Stripe secret key is not yet set */}
        {canToggleProPreview && onToggleProPreview && (
          <button
            type="button"
            onClick={() => {
              onToggleProPreview(!proPreviewEnabled);
              onClose();
            }}
            className="w-full min-h-[44px] px-4 rounded-2xl bg-[#FFF6DA] hover:bg-[#FDEBA8] border border-[#F3DC96] text-[#1A1B2E] text-xs font-extrabold inline-flex items-center justify-center gap-2 transition cursor-pointer"
          >
            <Crown className="w-4 h-4 text-[#B86E14] shrink-0" />
            <span>
              {proPreviewEnabled ? 'Switch Back to Free Plan View' : 'Preview Pro Mode Now'}
            </span>
          </button>
        )}

        {!stripeConfigured && !entitlements.isPro && (
          <p className="text-[11px] text-center text-[#767894] leading-relaxed">
            Configure Stripe billing credentials in server settings to enable live checkout.
          </p>
        )}

        <div className="flex items-center justify-center gap-1.5 text-[11px] text-[#767894] font-semibold text-center">
          <ShieldCheck className="w-3.5 h-3.5 text-[#1E7A4F] shrink-0" />
          <span>Secured by Stripe · Cancel anytime in 2 taps</span>
        </div>
      </div>
    </BottomSheet>
  );
};
