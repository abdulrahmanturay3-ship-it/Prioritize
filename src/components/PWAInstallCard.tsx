import React, { useState } from 'react';
import { CheckCircle2, Download, Laptop, Share, Smartphone } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallCard: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, platform, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [guideTab, setGuideTab] = useState<'android' | 'ios' | 'desktop'>(platform);
  const [installing, setInstalling] = useState(false);

  // Automatically show confirmed badge when running as installed standalone app
  if (isInstalled) {
    return (
      <div className="rounded-[22px] bg-[#E6F6EE] border border-[#BFE6D2] px-4 py-3 flex items-center gap-3">
        <span className="w-9 h-9 rounded-xl bg-[#1E7A4F] text-white flex items-center justify-center shrink-0">
          <CheckCircle2 className="w-5 h-5" />
        </span>
        <div className="min-w-0">
          <div className="text-xs font-extrabold text-[#1E7A4F]">App Installed</div>
          <p className="text-[11px] text-[#2F6A4E] mt-0.5">
            Prioritize is running as a standalone app on your device.
          </p>
        </div>
      </div>
    );
  }

  const handleInstallClick = async () => {
    if (isInstallable) {
      setInstalling(true);
      try {
        await install();
      } finally {
        setInstalling(false);
      }
      return;
    }
    setGuideTab(platform);
    setShowGuide((v) => !v);
  };

  const buttonLabel = installing
    ? 'Installing...'
    : isInstallable
      ? platform === 'desktop'
        ? 'Install App on PC'
        : 'Install App on Phone'
      : platform === 'desktop'
        ? 'How to Install on PC or Phone'
        : 'How to Install on Phone';

  return (
    <div className="rounded-[22px] bg-gradient-to-br from-[#F4F1FF] via-white to-[#FFF9EA] border border-[#DFDAFF] p-4 space-y-3 shadow-2xs">
      <div className="flex items-start gap-3">
        <span className="w-10 h-10 rounded-2xl bg-[#5B4BE7] text-white flex items-center justify-center shrink-0 shadow-sm mt-0.5">
          {platform === 'desktop' ? (
            <Laptop className="w-5 h-5" strokeWidth={2.2} />
          ) : (
            <Smartphone className="w-5 h-5" strokeWidth={2.2} />
          )}
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-extrabold text-[#1A1B2E] leading-snug">
            Install Prioritize App
          </div>
          <p className="text-xs text-[#52546E] mt-0.5 leading-relaxed">
            Install on Android, iPhone, or Desktop PC for full-screen focus timers, instant launch, and app shortcuts.
          </p>
        </div>
      </div>

      <button
        type="button"
        disabled={installing}
        onClick={handleInstallClick}
        className="w-full min-h-[42px] px-4 py-2 rounded-2xl bg-[#FBC94A] hover:bg-[#F5BE32] active:scale-[0.98] text-[#1A1B2E] text-xs font-extrabold border-b-2 border-[#D49D1F] inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
      >
        {isIOS ? <Share className="w-3.5 h-3.5" /> : <Download className="w-3.5 h-3.5" />}
        <span>{buttonLabel}</span>
      </button>

      {showGuide && (
        <div className="rounded-2xl bg-white border border-[#E6E2F8] p-3.5 text-xs text-[#52546E] space-y-2.5">
          <div className="grid grid-cols-3 gap-1 bg-[#F2F0FB] p-1 rounded-xl">
            {(
              [
                { id: 'android', label: 'Android' },
                { id: 'ios', label: 'iPhone / iPad' },
                { id: 'desktop', label: 'PC / Mac' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setGuideTab(tab.id)}
                className={`min-h-[30px] rounded-lg text-[11px] font-extrabold transition cursor-pointer ${
                  guideTab === tab.id
                    ? 'bg-white text-[#4332C8] shadow-2xs'
                    : 'text-[#6A6C89] hover:text-[#1A1B2E]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {guideTab === 'ios' ? (
            <div className="space-y-1">
              <div className="font-extrabold text-[#1A1B2E]">Install on iPhone or iPad</div>
              <p>1. Open Prioritize in Safari on your iPhone or iPad.</p>
              <p>2. Tap the Share button at the bottom toolbar.</p>
              <p>3. Scroll down and tap Add to Home Screen, then tap Add.</p>
            </div>
          ) : guideTab === 'android' ? (
            <div className="space-y-1">
              <div className="font-extrabold text-[#1A1B2E]">Install on Android Phone</div>
              <p>1. Open Prioritize in Google Chrome on your Android phone.</p>
              <p>2. Tap the three-dot menu in the top right corner.</p>
              <p>3. Tap Install app or Add to Home screen.</p>
            </div>
          ) : (
            <div className="space-y-1">
              <div className="font-extrabold text-[#1A1B2E]">Install on Windows, Mac, or Chromebook</div>
              <p>1. Open Prioritize in Google Chrome or Microsoft Edge.</p>
              <p>2. Click the Install App icon on the right side of the address bar.</p>
              <p>3. Pin Prioritize to your taskbar or dock for 1-click launch.</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
