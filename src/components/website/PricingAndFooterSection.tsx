import React, { useState } from 'react';
import { ArrowRight, Check, Smartphone } from 'lucide-react';
import hourglassImg from '../../assets/images/website_golden_hourglass_1797008655188.webp';
import type { InstallPlatformTab } from '../../domain/websiteDemo';

interface PricingAndCloseSectionProps {
  onOpenApp: (query?: string) => void;
  onOpenInstall: (tab?: InstallPlatformTab) => void;
  isSignedIn: boolean;
}

const DIFFERENCE_POINTS = [
  { lead: 'Protected meals & rest', rest: 'Saved on your plan automatically' },
  { lead: 'Charlie Blue Voice AI', rest: 'Hands-free daily planning' },
  { lead: 'Zero-guilt 1-tap fix', rest: 'Smoothly adjust when life shifts' },
  { lead: 'Phone & laptop sync', rest: 'Always up to date everywhere' },
] as const;

export const PricingAndCloseSection: React.FC<PricingAndCloseSectionProps> = ({
  onOpenApp,
  onOpenInstall,
  isSignedIn,
}) => {
  const [hourglassFailed, setHourglassFailed] = useState(false);

  return (
    <>
      {/* 8. WHAT MAKES PRIORITIZE DIFFERENT */}
      <section
        aria-labelledby="different-heading"
        className="px-5 sm:px-8 lg:px-12 py-10 lg:py-12"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center max-w-5xl mx-auto">
          {/* Left: Golden Hourglass + 3 Crisp Tabular Metrics */}
          <div className="lg:col-span-6 flex flex-col sm:flex-row items-center gap-6 sm:gap-8">
            <div className="w-36 sm:w-44 shrink-0 flex items-center justify-center">
              {hourglassFailed ? (
                <div className="w-36 h-36 rounded-2xl bg-[#FFF9E8] border border-[#F5C443]/40 flex items-center justify-center text-xs font-extrabold text-[#7D4902]">
                  60s Setup
                </div>
              ) : (
                <img
                  src={hourglassImg}
                  alt="Golden brass hourglass illustration representing calm focused time"
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  onError={() => setHourglassFailed(true)}
                  className="w-full h-auto mix-blend-multiply brightness-[1.04] contrast-[1.06] [mask-image:radial-gradient(closest-side,black_82%,transparent_100%)] block"
                />
              )}
            </div>

            <div className="space-y-4 text-center sm:text-left">
              <div>
                <div className="font-['JetBrains_Mono'] text-lg font-bold text-[#151628] tabular-nums">
                  60s Setup
                </div>
                <div className="text-xs font-medium text-[#595B75]">Instant timeline creation</div>
              </div>
              <div>
                <div className="font-['JetBrains_Mono'] text-lg font-bold text-[#151628] tabular-nums">
                  50 Founding Spots
                </div>
                <div className="text-xs font-medium text-[#595B75]">Early cohort now open</div>
              </div>
              <div>
                <div className="font-['JetBrains_Mono'] text-lg font-bold text-[#151628] tabular-nums">
                  $0 Lifetime Pro
                </div>
                <div className="text-xs font-medium text-[#595B75]">
                  Free forever for early testers
                </div>
              </div>
            </div>
          </div>

          {/* Right: 4 crisp checkmark differences */}
          <div className="lg:col-span-6 space-y-4">
            <h2
              id="different-heading"
              className="font-['Plus_Jakarta_Sans'] text-2xl sm:text-[28px] font-extrabold tracking-[-0.03em] text-[#151628] leading-tight"
            >
              What makes Prioritize different
            </h2>
            <ul className="space-y-2.5">
              {DIFFERENCE_POINTS.map((point) => (
                <li
                  key={point.lead}
                  className="flex items-start gap-2.5 text-sm text-[#2A2C44]"
                >
                  <Check className="w-4 h-4 text-[#4B3CD6] shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    <strong className="font-bold text-[#151628]">{point.lead}</strong>
                    <span className="text-[#4A4C66]"> — {point.rest}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* 9. FOUNDING 50 PRICING */}
      <section
        id="pricing"
        aria-labelledby="pricing-heading"
        className="px-5 sm:px-8 lg:px-12 py-10 lg:py-12"
      >
        <div className="text-center mb-9">
          <h2
            id="pricing-heading"
            className="font-['Plus_Jakarta_Sans'] text-2xl sm:text-[30px] font-extrabold tracking-[-0.03em] text-[#151628] [text-wrap:balance]"
          >
            Simple future pricing. Free forever for our first 50.
          </h2>
        </div>

        <div className="max-w-3xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
          {/* Left Card: Standard Pro Plan */}
          <div className="rounded-[20px] bg-white border border-indigo-950/12 p-6 sm:p-7 shadow-[0_8px_24px_rgba(21,22,40,0.04)] flex flex-col justify-between">
            <div className="space-y-4">
              <div>
                <div className="font-['Plus_Jakarta_Sans'] text-base font-extrabold text-[#151628]">
                  Standard Pro Plan
                </div>
                <div className="mt-2 flex items-baseline gap-2">
                  <span className="font-['JetBrains_Mono'] text-3xl font-bold text-[#151628] tabular-nums">
                    $4.99/mo
                  </span>
                  <span className="font-['JetBrains_Mono'] text-sm font-medium text-[#595B75] line-through tabular-nums">
                    $39/yr
                  </span>
                </div>
                <div className="text-xs font-medium text-[#595B75] mt-0.5">After Beta</div>
              </div>

              <ul className="space-y-2.5 pt-2">
                {[
                  'Full timeline scheduling',
                  'Calendar synchronization',
                  'Focus mode & timer',
                  'Standard reminders',
                ].map((item) => (
                  <li key={item} className="flex items-center gap-2 text-xs sm:text-[13px] text-[#3B3D58]">
                    <Check className="w-4 h-4 text-[#4B3CD6] shrink-0" aria-hidden="true" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <button
              type="button"
              disabled
              className="mt-7 w-full min-h-[44px] px-4 rounded-xl bg-[#F1F0F8] border border-indigo-950/10 text-[#52546E] text-xs font-bold cursor-not-allowed"
            >
              Unavailable — Founding cohort active
            </button>
          </div>

          {/* Right Card: Founding Tester Pass */}
          <div className="relative rounded-[20px] bg-white border-2 border-[#5B4BE7] p-6 sm:p-7 shadow-[0_16px_38px_rgba(91,75,231,0.12)] flex flex-col justify-between">
            <span className="absolute -top-3.5 left-1/2 -translate-x-1/2 bg-[#F5C443] text-[#151628] text-[10px] font-extrabold tracking-[0.08em] uppercase px-3 py-1 rounded-md shadow-xs whitespace-nowrap">
              FOUNDING OFFER
            </span>

            <div className="space-y-4">
              <div>
                <div className="font-['Plus_Jakarta_Sans'] text-base font-extrabold text-[#151628]">
                  Founding Tester Pass
                </div>
                <div className="mt-2 flex items-baseline gap-2 flex-wrap">
                  <span className="font-['JetBrains_Mono'] text-3xl font-bold text-[#151628] tabular-nums">
                    $0
                  </span>
                  <span className="font-['Plus_Jakarta_Sans'] text-sm font-extrabold text-[#151628]">
                    Free Lifetime Pro Access
                  </span>
                </div>
                <div className="text-xs font-medium text-[#595B75] mt-0.5">
                  For the first 50 early testers who help shape Prioritize
                </div>
              </div>

              <ul className="space-y-2.5 pt-2">
                {[
                  'Free lifetime Pro access',
                  'Full Charlie Blue AI features',
                  'Cross-device sync',
                  'Direct founder feedback',
                ].map((item) => (
                  <li key={item} className="flex items-center gap-2 text-xs sm:text-[13px] font-medium text-[#2A2C44]">
                    <Check className="w-4 h-4 text-[#4B3CD6] shrink-0" aria-hidden="true" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>

              {/* Compact Add to iPhone & Install on Android pills */}
              <div className="pt-1 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onOpenInstall('ios')}
                  data-testid="pricing-install-ios"
                  className="min-h-[44px] sm:min-h-[34px] px-3.5 sm:px-3 rounded-lg bg-[#151628] hover:bg-[#252847] text-white text-[11.5px] sm:text-[11px] font-bold inline-flex items-center gap-1.5 transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5B4BE7] focus-visible:ring-offset-2 focus-visible:ring-offset-white"
                >
                  <svg width="12" height="14" viewBox="0 0 12 14" fill="currentColor" aria-hidden="true">
                    <path d="M9.86 7.45c-.02-1.74 1.42-2.58 1.49-2.62-.81-1.18-2.08-1.35-2.53-1.37-1.07-.11-2.1.63-2.64.63-.55 0-1.39-.62-2.29-.6-1.17.02-2.26.68-2.86 1.73-1.23 2.13-.31 5.29.88 7.01.59.84 1.28 1.79 2.19 1.75.88-.03 1.22-.57 2.28-.57 1.07 0 1.37.57 2.29.55.95-.02 1.55-.86 2.13-1.71.67-.98.95-1.93.96-1.98-.02-.01-1.88-.72-1.9-2.82zM8.13 2.41c.48-.59.81-1.4.72-2.22-.7.03-1.56.47-2.06 1.05-.44.52-.84 1.36-.73 2.16.78.06 1.58-.4 2.07-.99z" />
                  </svg>
                  <span>Add to iPhone</span>
                </button>

                <button
                  type="button"
                  onClick={() => onOpenInstall('android')}
                  data-testid="pricing-install-android"
                  className="min-h-[44px] sm:min-h-[34px] px-3.5 sm:px-3 rounded-lg bg-[#151628] hover:bg-[#252847] text-white text-[11.5px] sm:text-[11px] font-bold inline-flex items-center gap-1.5 transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5B4BE7] focus-visible:ring-offset-2 focus-visible:ring-offset-white"
                >
                  <Smartphone className="w-3.5 h-3.5 text-[#4ADE80]" aria-hidden="true" />
                  <span>Install on Android</span>
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onOpenApp()}
              data-testid="pricing-claim-cta"
              className="mt-5 w-full min-h-[44px] px-5 rounded-xl bg-[#5B4BE7] hover:bg-[#4938D6] text-white text-xs sm:text-[13px] font-extrabold inline-flex items-center justify-center gap-1.5 shadow-[0_8px_20px_rgba(91,75,231,0.28)] transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#151628] focus-visible:ring-offset-2 focus-visible:ring-offset-white"
            >
              <span>{isSignedIn ? 'Open My Timeline' : 'Claim Free Founding Access'}</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>

      {/* 10. DEEP MIDNIGHT CLOSE BANNER */}
      <section
        aria-labelledby="close-cta-heading"
        className="px-5 sm:px-8 lg:px-12 pb-12 pt-4"
      >
        <div className="rounded-[22px] bg-[#151628] text-white text-center px-6 py-10 sm:py-12 space-y-4 shadow-[0_18px_42px_rgba(21,22,40,0.16)]">
          <h2
            id="close-cta-heading"
            className="font-['Plus_Jakarta_Sans'] text-2xl sm:text-[32px] font-extrabold tracking-[-0.03em] leading-tight [text-wrap:balance]"
          >
            Plan tomorrow in 60 seconds.
          </h2>
          <p className="text-xs sm:text-sm text-[#D6D8EA] max-w-[46ch] mx-auto leading-relaxed">
            Stop carrying your entire day in your head. Turn mental noise into calm structure.
          </p>
          <div className="pt-1">
            <button
              type="button"
              onClick={() => onOpenApp()}
              data-testid="midnight-claim-cta"
              className="min-h-[44px] px-6 rounded-full bg-[#5B4BE7] hover:bg-[#4938D6] text-white text-xs sm:text-[13px] font-extrabold inline-flex items-center gap-1.5 shadow-[0_10px_24px_rgba(91,75,231,0.34)] transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C443] focus-visible:ring-offset-2 focus-visible:ring-offset-[#151628]"
            >
              <span>{isSignedIn ? 'Open My Timeline' : 'Claim Free Founding Access'}</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
          <p className="text-[11px] font-medium text-[#C5C7DE]">
            No credit card required · First 50 Founding spots only · Free forever
          </p>
        </div>
      </section>
    </>
  );
};

interface WebsiteFooterProps {
  onOpenInstall: (tab?: InstallPlatformTab) => void;
  onOpenLegal: (tab: 'privacy' | 'terms') => void;
  onOpenFeedback: () => void;
}

export const WebsiteFooter: React.FC<WebsiteFooterProps> = ({
  onOpenInstall,
  onOpenLegal,
  onOpenFeedback,
}) => {
  const darkFocus =
    'rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C443] focus-visible:ring-offset-2 focus-visible:ring-offset-[#151628]';

  return (
    <footer className="bg-[#151628] text-white px-6 sm:px-10 lg:px-12 py-10">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-8">
        {/* Column 1: Brand + Tagline */}
        <div className="lg:col-span-3 space-y-3">
          <a
            href="#top"
            className={`min-h-[44px] sm:min-h-[32px] inline-flex items-center gap-2.5 font-['Plus_Jakarta_Sans'] text-base font-extrabold tracking-tight text-white ${darkFocus}`}
          >
            <span
              aria-hidden="true"
              className="w-7 h-7 rounded-lg bg-[#5B4BE7] text-white inline-flex items-center justify-center text-sm font-extrabold"
            >
              P
            </span>
            <span>Prioritize</span>
          </a>
          <p className="text-xs text-[#CACCE0] max-w-[26ch] leading-relaxed">
            Build a day you actually finish. You&apos;re not undisciplined—you&apos;re just running
            five lives at once.
          </p>
        </div>

        {/* Column 2: Product */}
        <div className="lg:col-span-2 space-y-1.5">
          <div className="text-xs font-extrabold text-white pb-1">Product</div>
          <ul className="space-y-0.5 text-xs text-[#CACCE0]">
            <li>
              <a
                href="#system"
                className={`min-h-[44px] sm:min-h-[28px] inline-flex items-center hover:text-white transition-colors ${darkFocus}`}
              >
                Features
              </a>
            </li>
            <li>
              <a
                href="#charlie-blue"
                className={`min-h-[44px] sm:min-h-[28px] inline-flex items-center hover:text-white transition-colors ${darkFocus}`}
              >
                Charlie Blue
              </a>
            </li>
            <li>
              <button
                type="button"
                onClick={() => onOpenInstall('ios')}
                className={`min-h-[44px] sm:min-h-[28px] inline-flex items-center hover:text-white transition-colors cursor-pointer ${darkFocus}`}
              >
                Install
              </button>
            </li>
            <li>
              <a
                href="#pricing"
                className={`min-h-[44px] sm:min-h-[28px] inline-flex items-center hover:text-white transition-colors ${darkFocus}`}
              >
                Roadmap
              </a>
            </li>
          </ul>
        </div>

        {/* Column 3: Legal */}
        <div className="lg:col-span-2 space-y-1.5">
          <div className="text-xs font-extrabold text-white pb-1">Legal</div>
          <ul className="space-y-0.5 text-xs text-[#CACCE0]">
            <li>
              <button
                type="button"
                onClick={() => onOpenLegal('privacy')}
                data-testid="footer-privacy-btn"
                className={`min-h-[44px] sm:min-h-[28px] inline-flex items-center hover:text-white transition-colors cursor-pointer ${darkFocus}`}
              >
                Privacy Policy
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => onOpenLegal('terms')}
                data-testid="footer-terms-btn"
                className={`min-h-[44px] sm:min-h-[28px] inline-flex items-center hover:text-white transition-colors cursor-pointer ${darkFocus}`}
              >
                Terms of Service
              </button>
            </li>
          </ul>
        </div>

        {/* Column 4: Feedback */}
        <div className="lg:col-span-2 space-y-1.5">
          <div className="text-xs font-extrabold text-white pb-1">Feedback</div>
          <ul className="space-y-0.5 text-xs text-[#CACCE0]">
            <li>
              <button
                type="button"
                onClick={onOpenFeedback}
                data-testid="footer-feedback-btn"
                className={`min-h-[44px] sm:min-h-[28px] inline-flex items-center hover:text-white transition-colors cursor-pointer ${darkFocus}`}
              >
                Submit Feedback
              </button>
            </li>
            <li>
              <a
                href="#pricing"
                className={`min-h-[44px] sm:min-h-[28px] inline-flex items-center hover:text-white transition-colors ${darkFocus}`}
              >
                Founding Cohort
              </a>
            </li>
          </ul>
        </div>

        {/* Column 5: Get in Touch */}
        <div className="lg:col-span-3 space-y-2">
          <div className="text-xs font-extrabold text-white">Get in Touch</div>
          <a
            href="mailto:useprioritize@gmail.com"
            className={`min-h-[44px] sm:min-h-[28px] inline-flex items-center text-xs font-semibold text-[#E2E4F5] hover:text-white transition-colors whitespace-nowrap ${darkFocus}`}
          >
            useprioritize@gmail.com
          </a>

          {/* Inline crisp SVGs for X, Instagram, Discord — WCAG 2.2 AA touch targets */}
          <div className="flex items-center gap-1.5 text-[#CACCE0] -ml-2">
            <a
              href="mailto:useprioritize@gmail.com?subject=Prioritize%20on%20X"
              aria-label="Contact Prioritize on X"
              className={`w-11 h-11 sm:w-9 sm:h-9 inline-flex items-center justify-center hover:text-white hover:bg-white/10 transition-colors ${darkFocus}`}
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
              </svg>
            </a>
            <a
              href="mailto:useprioritize@gmail.com?subject=Prioritize%20on%20Instagram"
              aria-label="Contact Prioritize on Instagram"
              className={`w-11 h-11 sm:w-9 sm:h-9 inline-flex items-center justify-center hover:text-white hover:bg-white/10 transition-colors ${darkFocus}`}
            >
              <svg
                width="15"
                height="15"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
                <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
              </svg>
            </a>
            <a
              href="mailto:useprioritize@gmail.com?subject=Prioritize%20Founding%20Discord"
              aria-label="Join Prioritize Founding Cohort"
              className={`w-11 h-11 sm:w-9 sm:h-9 inline-flex items-center justify-center hover:text-white hover:bg-white/10 transition-colors ${darkFocus}`}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028 14.09 14.09 0 0 0 1.226-1.994.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03z" />
              </svg>
            </a>
          </div>

          <p className="text-[11px] text-[#B8BAD0] pt-1">
            &copy; 2026 Prioritize. All rights reserved.
          </p>
        </div>
      </div>
    </footer>
  );
};
