import React, { useState } from 'react';
import { InstallPrioritizeModal } from '../InstallPrioritizeModal';
import { HeroShowcaseSection, WebsiteHeader } from '../website/HeroShowcaseSection';
import { SystemAndCharlieSection } from '../website/SystemAndCharlieSection';
import { PricingAndCloseSection, WebsiteFooter } from '../website/PricingAndFooterSection';
import type { InstallPlatformTab } from '../../domain/websiteDemo';

export interface PromoWebsiteViewProps {
  onOpenApp: (query?: string) => void;
  onOpenLegal: (tab: 'privacy' | 'terms') => void;
  onOpenFeedback?: () => void;
  isSignedIn?: boolean;
  onOpenSignIn?: () => void;
}

export const PromoWebsiteView: React.FC<PromoWebsiteViewProps> = ({
  onOpenApp,
  onOpenLegal,
  onOpenFeedback,
  isSignedIn = false,
  onOpenSignIn,
}) => {
  const [installModalState, setInstallModalState] = useState<{
    open: boolean;
    tab?: InstallPlatformTab;
  }>({ open: false });

  const openInstallModal = (tab?: InstallPlatformTab) => {
    setInstallModalState({ open: true, tab });
  };

  const handleOpenFeedback = () => {
    if (onOpenFeedback) {
      onOpenFeedback();
    } else {
      onOpenApp();
    }
  };

  return (
    <div
      id="top"
      className="relative min-h-screen overflow-x-clip bg-[#F5F3FF] text-[#151628] py-4 sm:py-8 lg:py-10 px-3 sm:px-6 lg:px-10 selection:bg-[#5B4BE7]/15"
    >
      {/* Keyboard Skip Navigation Link (WCAG 2.4.1 Bypass Blocks) */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:min-h-[44px] focus:px-4 focus:inline-flex focus:items-center focus:rounded-xl focus:bg-[#151628] focus:text-white focus:text-sm focus:font-bold focus:shadow-lg focus:outline-none focus:ring-2 focus:ring-[#F5C443] focus:ring-offset-2"
      >
        Skip to main content
      </a>

      {/* Subtle Translucent Glass & Warm Gold Floating Margin Shapes (Desktop Outer Backdrop) */}
      <div aria-hidden="true" className="pointer-events-none hidden lg:block">
        <span className="fixed top-20 left-6 w-20 h-20 rounded-full bg-gradient-to-br from-white/75 to-[#DFDAFF]/55 border border-white/60 shadow-[0_14px_34px_rgba(91,75,231,0.08)]" />
        <span className="fixed top-72 left-10 w-10 h-10 rounded-full bg-gradient-to-br from-[#FFE8A3]/85 to-[#F5C443]/60 shadow-[0_8px_20px_rgba(245,196,67,0.18)]" />
        <span className="fixed bottom-48 left-7 w-16 h-16 rounded-full bg-gradient-to-br from-white/70 to-[#E5E0FF]/55 border border-white/50 shadow-[0_12px_28px_rgba(91,75,231,0.07)]" />
        <span className="fixed top-28 right-8 w-16 h-16 rounded-full bg-gradient-to-br from-white/75 to-[#E5E0FF]/50 border border-white/60 shadow-[0_12px_28px_rgba(91,75,231,0.07)]" />
        <span className="fixed top-80 right-6 w-8 h-8 rounded-full bg-gradient-to-br from-[#FFE8A3]/85 to-[#F5C443]/65 shadow-[0_8px_18px_rgba(245,196,67,0.18)]" />
        <span className="fixed bottom-32 right-8 w-20 h-20 rounded-full bg-gradient-to-br from-white/75 to-[#DFDAFF]/50 border border-white/60 shadow-[0_14px_34px_rgba(91,75,231,0.07)]" />
      </div>

      {/* ONE Continuous Pure-White Rounded Inner Container */}
      <div className="relative z-10 max-w-6xl mx-auto rounded-[24px] sm:rounded-[28px] bg-[#FFFFFF] shadow-xl border border-indigo-950/5 overflow-hidden">
        <WebsiteHeader
          onOpenApp={onOpenApp}
          isSignedIn={isSignedIn}
          onOpenSignIn={onOpenSignIn}
        />

        <main id="main-content" tabIndex={-1} className="focus:outline-none">
          <HeroShowcaseSection
            onOpenApp={onOpenApp}
            onOpenInstall={openInstallModal}
          />

          <SystemAndCharlieSection onOpenApp={onOpenApp} />

          <PricingAndCloseSection
            onOpenApp={onOpenApp}
            onOpenInstall={openInstallModal}
            isSignedIn={isSignedIn}
          />
        </main>

        <WebsiteFooter
          onOpenInstall={openInstallModal}
          onOpenLegal={onOpenLegal}
          onOpenFeedback={handleOpenFeedback}
        />
      </div>

      <InstallPrioritizeModal
        open={installModalState.open}
        initialTab={installModalState.tab}
        onClose={() => setInstallModalState((prev) => ({ ...prev, open: false }))}
        onOpenApp={() => onOpenApp()}
      />
    </div>
  );
};
