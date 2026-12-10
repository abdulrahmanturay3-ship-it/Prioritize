import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowRight,
  Check,
  Copy,
  Download,
  ExternalLink,
  Monitor,
  PlusSquare,
  Share,
  Smartphone,
} from 'lucide-react';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import {
  resolveInstallGuideTab,
  type InstallPlatformTab,
} from '../../domain/websiteDemo';
import { EASE_PREMIUM, SPRING_SNAPPY } from '../../lib/microInteractions';

interface MobileInstallShowcaseProps {
  onOpenApp: () => void;
}

const PLATFORM_TABS: ReadonlyArray<{
  id: InstallPlatformTab;
  label: string;
  subtitle: string;
}> = [
  { id: 'android', label: 'Android', subtitle: 'Chrome & Edge PWA' },
  { id: 'ios', label: 'iPhone & iPad', subtitle: 'Safari Home Screen' },
  { id: 'desktop', label: 'Desktop', subtitle: 'Mac, Windows & Linux' },
];

export const MobileInstallShowcase: React.FC<MobileInstallShowcaseProps> = ({
  onOpenApp,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const { isInstallable, isInstalled, platform, install } = usePWAInstall();

  const [activeTab, setActiveTab] = useState<InstallPlatformTab>(() =>
    resolveInstallGuideTab(platform)
  );
  const [simulatedInstalled, setSimulatedInstalled] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [installFeedback, setInstallFeedback] = useState<string | null>(null);

  useEffect(() => {
    setActiveTab(resolveInstallGuideTab(platform));
  }, [platform]);

  const appUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/app` : 'https://prioritize.app/app';

  const canNativeShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const handleNativeInstall = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted) {
        setSimulatedInstalled(true);
        setInstallFeedback('Prioritize is being added to your device.');
      } else {
        setInstallFeedback('Install dismissed — you can install anytime from your browser menu.');
      }
      return;
    }
    setSimulatedInstalled(true);
    setInstallFeedback(
      activeTab === 'ios'
        ? 'In Safari on iPhone or iPad, tap Share then Add to Home Screen.'
        : 'Open /app in Chrome or Edge and tap the Install App icon in the menu or address bar.'
    );
  };

  const handleCopyAppLink = async () => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(appUrl);
      }
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      setCopiedLink(false);
    }
  };

  const handleShareToPhone = async () => {
    if (!canNativeShare) return;
    try {
      await navigator.share({
        title: 'Prioritize — Calm 24-Hour Daily Planner',
        text: 'Install Prioritize on your phone for a calm visual timeline with Charlie Blue.',
        url: appUrl,
      });
    } catch {
      // User cancelled share sheet
    }
  };

  return (
    <section
      id="mobile-install"
      className="border-t border-[#E6E4F4] bg-[#FAF9FE] py-16 lg:py-24"
    >
      <div className="max-w-[1200px] mx-auto px-5 sm:px-8 space-y-10">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-[600px] space-y-2.5">
            <div className="text-xs font-bold text-[#4F40E8]">
              Download on Android, iOS &amp; Desktop
            </div>
            <h2 className="font-['Plus_Jakarta_Sans'] text-3xl sm:text-4xl font-extrabold tracking-tight text-[#151628] [text-wrap:balance]">
              Take Prioritize straight to your home screen—no app store friction.
            </h2>
            <p className="text-sm sm:text-base text-[#4B4D6B] leading-relaxed">
              Built as a full-screen Progressive Web App with native icons, offline reliability,
              long-press shortcuts, and instant cloud sync across every device you own.
            </p>
          </div>

          {/* Platform Switcher Tabs */}
          <div
            role="tablist"
            aria-label="Choose device to install Prioritize"
            className="inline-flex max-w-full overflow-x-auto no-scrollbar items-center gap-1 p-1 rounded-xl bg-[#ECEAF8] self-start shrink-0"
          >
            {PLATFORM_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.id}
                onClick={() => {
                  setActiveTab(tab.id);
                  setSimulatedInstalled(false);
                  setInstallFeedback(null);
                }}
                className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-extrabold transition cursor-pointer whitespace-nowrap ${
                  activeTab === tab.id
                    ? 'bg-white text-[#151628] shadow-xs'
                    : 'text-[#52546E] hover:text-[#151628]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Interactive Split Download Hub */}
        <div className="rounded-[28px] border border-[#E2DFF3] bg-white p-6 sm:p-8 lg:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          {/* Left Column: Platform Steps + Real Install & Handoff Actions */}
          <div className="lg:col-span-7 space-y-6">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={activeTab}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.22, ease: EASE_PREMIUM }}
                className="space-y-5"
              >
                <div className="flex items-center gap-3.5">
                  {activeTab === 'android' ? (
                    <img
                      src="/pwa-maskable-512x512.png"
                      alt="Prioritize Android adaptive icon"
                      className="w-12 h-12 rounded-full border border-[#DCD8F4] shrink-0"
                    />
                  ) : activeTab === 'ios' ? (
                    <img
                      src="/apple-touch-icon.png"
                      alt="Prioritize iOS home screen icon"
                      className="w-12 h-12 rounded-[13px] border border-[#DCD8F4] shrink-0"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-2xl bg-[#ECEAFE] text-[#4F40E8] flex items-center justify-center shrink-0">
                      <Monitor className="w-6 h-6" />
                    </div>
                  )}

                  <div>
                    <h3 className="font-['Plus_Jakarta_Sans'] text-xl font-extrabold text-[#151628]">
                      {activeTab === 'android'
                        ? 'Install on Android Phones'
                        : activeTab === 'ios'
                          ? 'Install on iPhone & iPad'
                          : 'Install on Desktop (Mac, Windows, Linux)'}
                    </h3>
                    <p className="text-xs font-semibold text-[#5C5E7A]">
                      {activeTab === 'android'
                        ? 'Chrome, Edge & Samsung Internet · Adaptive maskable icon + app shortcuts'
                        : activeTab === 'ios'
                          ? 'Safari iOS 16.4+ · Full-screen standalone mode & 180×180 touch icon'
                          : 'Chrome, Edge & Arc · Dedicated app window & keyboard shortcuts'}
                    </p>
                  </div>
                </div>

                {/* Clear Step-by-Step Guide */}
                <ol className="space-y-3">
                  {(activeTab === 'android'
                    ? [
                        {
                          step: '01',
                          title: 'Open Prioritize in Chrome or Edge on Android',
                          detail:
                            'Tap "Open App" or send the link straight to your phone using Copy Link below.',
                        },
                        {
                          step: '02',
                          title: 'Tap "Install Prioritize" or the Chrome menu (⋮)',
                          detail:
                            'Choose "Install app" or "Add to Home screen" to trigger native Android installation.',
                        },
                        {
                          step: '03',
                          title: 'Launch full-screen with 1-tap shortcuts',
                          detail:
                            'Long-press the Prioritize icon anytime to jump right to Add Task, Calendar, or Insights.',
                        },
                      ]
                    : activeTab === 'ios'
                      ? [
                          {
                            step: '01',
                            title: 'Open Prioritize in Safari on your iPhone or iPad',
                            detail:
                              'Safari enables full-screen iOS installation with notch-safe spacing and smooth gestures.',
                          },
                          {
                            step: '02',
                            title: 'Tap the Share button at the bottom of Safari',
                            detail:
                              'Scroll slightly and tap "Add to Home Screen" with the square-plus icon.',
                          },
                          {
                            step: '03',
                            title: 'Tap "Add" for an instant native-feel app icon',
                            detail:
                              'Prioritize launches edge-to-edge without browser bars and remembers your cloud schedule.',
                          },
                        ]
                      : [
                          {
                            step: '01',
                            title: 'Open Prioritize in Chrome, Edge, or Arc',
                            detail:
                              'Click the Install button below or the monitor-down icon in your browser address bar.',
                          },
                          {
                            step: '02',
                            title: 'Pin Prioritize to your Dock or Taskbar',
                            detail:
                              'Runs in its own distraction-free window with live alarms and Charlie Blue always ready.',
                          },
                          {
                            step: '03',
                            title: 'Fly through planning with keyboard shortcuts',
                            detail:
                              'Press N to add a block, Space to launch Focus, 1–4 to switch views, and Ctrl/⌘+Z to undo.',
                          },
                        ]
                  ).map((item) => (
                    <li
                      key={item.step}
                      className="rounded-2xl bg-[#FAF9FE] border border-[#EAE8F6] px-4 py-3.5 flex items-start gap-3.5"
                    >
                      <span className="font-['Plus_Jakarta_Sans'] text-xs font-extrabold text-[#4F40E8] pt-0.5 tabular-nums shrink-0">
                        {item.step}
                      </span>
                      <div className="space-y-0.5">
                        <div className="text-sm font-extrabold text-[#151628]">{item.title}</div>
                        <p className="text-xs sm:text-[13px] text-[#4B4D6B] leading-relaxed">
                          {item.detail}
                        </p>
                      </div>
                    </li>
                  ))}
                </ol>
              </motion.div>
            </AnimatePresence>

            {/* Real Action Bar: 1-Click Install + Copy App Link + Open App */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              {isInstalled ? (
                <button
                  type="button"
                  onClick={onOpenApp}
                  className="min-h-[46px] px-5 py-2.5 rounded-xl bg-[#1E7A4F] hover:bg-[#186641] text-white text-sm font-extrabold inline-flex items-center gap-2 transition cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  <span>Already Installed — Open App</span>
                </button>
              ) : (
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  onClick={() => void handleNativeInstall()}
                  className="min-h-[46px] px-5 py-2.5 rounded-xl bg-[#4F40E8] hover:bg-[#3F31D4] text-white text-sm font-extrabold inline-flex items-center gap-2 shadow-[0_10px_24px_rgba(79,64,232,0.24)] transition cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>
                    {isInstallable
                      ? 'Install Prioritize Now'
                      : activeTab === 'android'
                        ? 'Preview Android Install'
                        : activeTab === 'ios'
                          ? 'Preview iPhone Install'
                          : 'Preview Desktop Install'}
                  </span>
                </motion.button>
              )}

              <button
                type="button"
                onClick={() => void handleCopyAppLink()}
                className="min-h-[46px] px-4 py-2.5 rounded-xl border border-[#D8D5EE] hover:border-[#4F40E8] bg-white text-[#151628] text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition cursor-pointer"
              >
                {copiedLink ? (
                  <>
                    <Check className="w-4 h-4 text-[#1E7A4F]" />
                    <span className="text-[#1E7A4F]">App Link Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4 text-[#4F40E8]" />
                    <span>Copy Link for Phone</span>
                  </>
                )}
              </button>

              {canNativeShare && (
                <button
                  type="button"
                  onClick={() => void handleShareToPhone()}
                  className="min-h-[46px] px-4 py-2.5 rounded-xl border border-[#D8D5EE] hover:border-[#4F40E8] bg-white text-[#151628] text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition cursor-pointer"
                >
                  <ExternalLink className="w-4 h-4 text-[#4F40E8]" />
                  <span>Share</span>
                </button>
              )}
            </div>

            {installFeedback && (
              <p className="text-xs font-semibold text-[#4F40E8]">{installFeedback}</p>
            )}
          </div>

          {/* Right Column: Interactive Motion-Graphic Install Simulator */}
          <div className="lg:col-span-5 flex justify-center">
            <AnimatePresence mode="wait" initial={false}>
              {activeTab === 'desktop' ? (
                <motion.div
                  key="sim-desktop"
                  initial={{ opacity: 0, scale: 0.97 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.97 }}
                  transition={{ duration: 0.24, ease: EASE_PREMIUM }}
                  className="w-full max-w-[380px] rounded-2xl bg-[#151628] text-white p-4 shadow-[0_22px_50px_rgba(21,22,40,0.22)] border border-white/10 space-y-4"
                >
                  {/* Browser Address Bar */}
                  <div className="flex items-center justify-between gap-2 rounded-xl bg-white/10 px-3 py-2 text-xs">
                    <div className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-white/30" />
                      <span className="w-2.5 h-2.5 rounded-full bg-white/30" />
                      <span className="w-2.5 h-2.5 rounded-full bg-white/30" />
                    </div>
                    <span className="text-[11px] font-semibold text-white/75 truncate">
                      prioritize.app/app
                    </span>
                    <motion.button
                      type="button"
                      onClick={() => setSimulatedInstalled((v) => !v)}
                      animate={
                        prefersReducedMotion || simulatedInstalled
                          ? { scale: 1 }
                          : { scale: [1, 1.09, 1] }
                      }
                      transition={{ repeat: Infinity, duration: 2.8, ease: 'easeInOut' }}
                      className="rounded-lg bg-[#FBC94A] text-[#151628] px-2 py-1 text-[10px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Download className="w-3 h-3" />
                      <span>{simulatedInstalled ? 'Installed' : 'Install'}</span>
                    </motion.button>
                  </div>

                  {/* Desktop Mini Workspace Preview */}
                  <div className="rounded-xl bg-[#20223C] border border-white/10 p-4 space-y-3">
                    <div className="flex items-center gap-3">
                      <img
                        src="/icon.svg"
                        alt="Prioritize desktop app icon"
                        className="w-10 h-10 rounded-xl shrink-0"
                      />
                      <div>
                        <div className="text-sm font-extrabold">Prioritize Desktop</div>
                        <div className="text-[11px] text-white/70">
                          {simulatedInstalled
                            ? 'Pinned to Dock & ready offline'
                            : 'Dedicated window · Zero tab clutter'}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-1">
                      {[
                        { key: 'N', label: 'New block' },
                        { key: 'Space', label: 'Focus timer' },
                        { key: '1–4', label: 'Switch tabs' },
                        { key: '⌘Z', label: 'Instant undo' },
                      ].map((shortcut) => (
                        <div
                          key={shortcut.key}
                          className="rounded-lg bg-white/8 border border-white/10 px-2.5 py-2 flex items-center justify-between text-[11px]"
                        >
                          <span className="text-white/75 font-medium">{shortcut.label}</span>
                          <kbd className="font-extrabold text-[#FBC94A]">{shortcut.key}</kbd>
                        </div>
                      ))}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={onOpenApp}
                    className="w-full min-h-[40px] rounded-xl bg-white hover:bg-[#F1EFFC] text-[#151628] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                  >
                    <span>Launch Web &amp; Desktop App</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </motion.div>
              ) : (
                <motion.div
                  key={`sim-${activeTab}`}
                  initial={{ opacity: 0, scale: 0.96 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.96 }}
                  transition={{ duration: 0.24, ease: EASE_PREMIUM }}
                  className="w-full max-w-[300px] rounded-[36px] bg-[#151628] text-white p-3.5 shadow-[0_24px_54px_rgba(21,22,40,0.24)] border border-white/10"
                >
                  {/* Phone Screen Interior */}
                  <div className="rounded-[26px] bg-gradient-to-b from-[#232544] to-[#17182E] p-4 flex flex-col justify-between min-h-[340px] relative overflow-hidden">
                    {/* Top Phone Status Strip */}
                    <div className="flex items-center justify-between text-[11px] font-bold text-white/70 tabular-nums">
                      <span>9:41</span>
                      <div className="w-16 h-4 rounded-full bg-[#101122]" aria-hidden="true" />
                      <Smartphone className="w-3.5 h-3.5 text-white/70" />
                    </div>

                    {/* Home Screen App Icon Preview */}
                    <div className="my-5 flex flex-col items-center text-center space-y-3">
                      <motion.div
                        animate={
                          simulatedInstalled
                            ? { scale: 1.06, y: -4 }
                            : { scale: 1, y: 0 }
                        }
                        transition={SPRING_SNAPPY}
                        className="relative"
                      >
                        <img
                          src={
                            activeTab === 'android'
                              ? '/pwa-maskable-512x512.png'
                              : '/apple-touch-icon.png'
                          }
                          alt={
                            activeTab === 'android'
                              ? 'Prioritize Android home icon'
                              : 'Prioritize iPhone home icon'
                          }
                          className={`w-16 h-16 shadow-[0_12px_28px_rgba(79,64,232,0.45)] ${
                            activeTab === 'android' ? 'rounded-full' : 'rounded-[18px]'
                          }`}
                        />
                        {simulatedInstalled && (
                          <span className="absolute -right-1 -bottom-1 w-6 h-6 rounded-full bg-[#22C55E] text-[#151628] flex items-center justify-center shadow-md">
                            <Check className="w-3.5 h-3.5" strokeWidth={3} />
                          </span>
                        )}
                      </motion.div>

                      <div>
                        <div className="text-sm font-extrabold">Prioritize</div>
                        <div className="text-[11px] text-white/70">
                          {simulatedInstalled
                            ? 'Ready on your home screen'
                            : activeTab === 'android'
                              ? 'Adaptive maskable icon · 0 MB store download'
                              : '180×180 iOS touch icon · Full-screen mode'}
                        </div>
                      </div>
                    </div>

                    {/* Bottom Native Sheet Simulation */}
                    {activeTab === 'android' ? (
                      <div className="rounded-2xl bg-white text-[#151628] p-3.5 space-y-2.5 shadow-lg">
                        <div className="flex items-center justify-between gap-2">
                          <div className="text-xs font-extrabold">Install Prioritize?</div>
                          <span className="text-[10px] font-bold text-[#5C5E7A]">Chrome PWA</span>
                        </div>
                        <p className="text-[11px] text-[#4B4D6B] leading-snug">
                          Adds full-screen icon + Add Task &amp; Calendar shortcuts.
                        </p>
                        <button
                          type="button"
                          onClick={() => setSimulatedInstalled((v) => !v)}
                          className="w-full min-h-[36px] rounded-xl bg-[#4F40E8] hover:bg-[#3F31D4] text-white text-xs font-extrabold transition cursor-pointer"
                        >
                          {simulatedInstalled ? 'Installed on Home Screen ✓' : 'Tap to Simulate Install'}
                        </button>
                      </div>
                    ) : (
                      <div className="rounded-2xl bg-white/12 border border-white/15 p-3.5 space-y-2.5">
                        <div className="flex items-center justify-between text-xs font-bold text-white">
                          <span className="inline-flex items-center gap-1.5">
                            <Share className="w-3.5 h-3.5 text-[#FBC94A]" />
                            1. Safari Share
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <PlusSquare className="w-3.5 h-3.5 text-[#FBC94A]" />
                            2. Add Home
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setSimulatedInstalled((v) => !v)}
                          className="w-full min-h-[36px] rounded-xl bg-[#FBC94A] hover:bg-[#F3BD32] text-[#151628] text-xs font-extrabold transition cursor-pointer"
                        >
                          {simulatedInstalled ? 'Added to iPhone Home ✓' : 'Preview Home Screen Drop'}
                        </button>
                      </div>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </section>
  );
};
