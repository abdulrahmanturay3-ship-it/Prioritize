import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  CheckCircle2,
  Download,
  Monitor,
  PlusSquare,
  Share,
  Smartphone,
  X,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface InstallPrioritizeModalProps {
  open: boolean;
  onClose: () => void;
  onOpenApp?: () => void;
  initialTab?: 'android' | 'ios' | 'desktop';
}

export const InstallPrioritizeModal: React.FC<InstallPrioritizeModalProps> = ({
  open,
  onClose,
  onOpenApp,
  initialTab,
}) => {
  const { isInstallable, isInstalled, isIOS, platform, install } = usePWAInstall();
  const [tab, setTab] = useState<'android' | 'ios' | 'desktop'>(
    initialTab ?? (isIOS ? 'ios' : platform === 'android' ? 'android' : 'android')
  );
  const [installing, setInstalling] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setTab(initialTab ?? (isIOS ? 'ios' : platform));
      setStatusMessage(null);
    }
  }, [open, initialTab, isIOS, platform]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const handleInstallNow = async () => {
    if (!isInstallable) return;
    setInstalling(true);
    try {
      const accepted = await install();
      setStatusMessage(
        accepted
          ? 'Prioritize is being added to your Home Screen.'
          : 'Install dismissed — you can install anytime from your browser menu.'
      );
    } finally {
      setInstalling(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center bg-[#0D0E1B]/72 p-3 sm:p-4"
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-labelledby="install-modal-title"
        >
          <motion.div
            initial={{ y: 28, opacity: 0, scale: 0.97 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 20, opacity: 0, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-[26px] bg-white dark:bg-[#171932] text-[#151628] dark:text-[#F4F5FF] border border-[#E6E4F4] dark:border-[#2C2F54] shadow-2xl overflow-hidden"
          >
            {/* Header */}
            <div className="px-5 pt-5 pb-4 flex items-start justify-between gap-3 border-b border-[#EFEDF9] dark:border-[#25284A]">
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src="/pwa-192x192.png"
                  alt="Prioritize app icon"
                  width={44}
                  height={44}
                  className="w-11 h-11 rounded-2xl shadow-sm shrink-0"
                />
                <div className="min-w-0">
                  <h2
                    id="install-modal-title"
                    className="font-['Plus_Jakarta_Sans'] text-lg font-extrabold tracking-tight leading-snug"
                  >
                    Install Prioritize
                  </h2>
                  <p className="text-xs font-medium text-[#52546E] dark:text-[#A4A8C7]">
                    Full-screen Home Screen app · faster focus pings
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close install guide"
                className="w-11 h-11 sm:w-9 sm:h-9 rounded-xl bg-[#F4F3FC] dark:bg-[#232645] text-[#4B4D6B] dark:text-[#C5C8E4] hover:text-[#151628] dark:hover:text-white flex items-center justify-center transition cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {isInstalled ? (
                <div className="rounded-2xl bg-[#E9F8F0] dark:bg-[#163829] border border-[#BFE6D2] dark:border-[#245941] p-4 flex items-center gap-3">
                  <CheckCircle2 className="w-6 h-6 text-[#1E7A4F] dark:text-[#4ADE80] shrink-0" />
                  <div>
                    <div className="text-sm font-extrabold text-[#1E7A4F] dark:text-[#86EFAC]">
                      Already installed on this device
                    </div>
                    <p className="text-xs text-[#2F6A4E] dark:text-[#A7F3D0] mt-0.5">
                      Launch Prioritize anytime directly from your Home Screen.
                    </p>
                  </div>
                </div>
              ) : (
                <>
                  {/* One-tap native Android / Chrome prompt when available */}
                  {isInstallable && (
                    <button
                      type="button"
                      disabled={installing}
                      onClick={() => void handleInstallNow()}
                      className="w-full min-h-[50px] px-5 py-3 rounded-2xl bg-[#5B4BE7] hover:bg-[#4938D6] disabled:opacity-60 text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-[0_10px_24px_rgba(91,75,231,0.28)] transition cursor-pointer"
                    >
                      <Download className="w-4 h-4" aria-hidden="true" />
                      <span>{installing ? 'Adding to Home Screen…' : 'Install Prioritize Now'}</span>
                    </button>
                  )}

                  {/* Device switcher */}
                  <div
                    role="tablist"
                    aria-label="Choose your device"
                    className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#F2F0FB] dark:bg-[#1F223F]"
                  >
                    {(
                      [
                        { id: 'ios', label: 'iPhone / iPad' },
                        { id: 'android', label: 'Android' },
                        { id: 'desktop', label: 'Desktop' },
                      ] as const
                    ).map((item) => (
                      <button
                        key={item.id}
                        id={`install-tab-${item.id}`}
                        type="button"
                        role="tab"
                        aria-selected={tab === item.id}
                        aria-controls="install-guide-panel"
                        onClick={() => setTab(item.id)}
                        className={`min-h-[44px] sm:min-h-[36px] rounded-lg text-xs font-extrabold transition cursor-pointer ${
                          tab === item.id
                            ? 'bg-white dark:bg-[#2E325C] text-[#4332C8] dark:text-white shadow-2xs'
                            : 'text-[#52546E] dark:text-[#B8BBD8]'
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>

                  <div id="install-guide-panel" role="tabpanel" aria-labelledby={`install-tab-${tab}`}>
                  {tab === 'ios' ? (
                    <div className="space-y-2.5" data-testid="ios-install-guide">
                      <div className="rounded-2xl bg-[#FAF9FE] dark:bg-[#1F223F] border border-[#E8E5F8] dark:border-[#2C3056] p-3.5 flex items-start gap-3">
                        <span className="w-8 h-8 rounded-xl bg-[#ECE9FF] dark:bg-[#2F2B63] text-[#4F40E8] dark:text-[#B9B0FF] flex items-center justify-center shrink-0">
                          <Share className="w-4 h-4" />
                        </span>
                        <div>
                          <div className="text-xs font-extrabold">
                            1. Tap Share in Safari
                          </div>
                          <p className="text-[11.5px] text-[#5C5E7A] dark:text-[#A4A8C7] mt-0.5 leading-relaxed">
                            Tap the Share icon at the bottom bar of Safari on your iPhone or iPad.
                          </p>
                        </div>
                      </div>

                      <div className="rounded-2xl bg-[#FAF9FE] dark:bg-[#1F223F] border border-[#E8E5F8] dark:border-[#2C3056] p-3.5 flex items-start gap-3">
                        <span className="w-8 h-8 rounded-xl bg-[#ECE9FF] dark:bg-[#2F2B63] text-[#4F40E8] dark:text-[#B9B0FF] flex items-center justify-center shrink-0">
                          <PlusSquare className="w-4 h-4" />
                        </span>
                        <div>
                          <div className="text-xs font-extrabold">
                            2. Tap &ldquo;Add to Home Screen&rdquo;
                          </div>
                          <p className="text-[11.5px] text-[#5C5E7A] dark:text-[#A4A8C7] mt-0.5 leading-relaxed">
                            Scroll slightly, tap Add to Home Screen, then tap Add. Prioritize opens full-screen and supports iOS Web Push reminders.
                          </p>
                        </div>
                      </div>
                    </div>
                  ) : tab === 'android' ? (
                    <div className="space-y-2.5" data-testid="android-install-guide">
                      <div className="rounded-2xl bg-[#FAF9FE] dark:bg-[#1F223F] border border-[#E8E5F8] dark:border-[#2C3056] p-3.5 flex items-start gap-3">
                        <span className="w-8 h-8 rounded-xl bg-[#ECE9FF] dark:bg-[#2F2B63] text-[#4F40E8] dark:text-[#B9B0FF] flex items-center justify-center shrink-0">
                          <Smartphone className="w-4 h-4" />
                        </span>
                        <div>
                          <div className="text-xs font-extrabold">
                            1. Open in Chrome or Edge
                          </div>
                          <p className="text-[11.5px] text-[#5C5E7A] dark:text-[#A4A8C7] mt-0.5 leading-relaxed">
                            Tap the browser menu (⋮) in the top-right corner of Chrome.
                          </p>
                        </div>
                      </div>

                      <div className="rounded-2xl bg-[#FAF9FE] dark:bg-[#1F223F] border border-[#E8E5F8] dark:border-[#2C3056] p-3.5 flex items-start gap-3">
                        <span className="w-8 h-8 rounded-xl bg-[#ECE9FF] dark:bg-[#2F2B63] text-[#4F40E8] dark:text-[#B9B0FF] flex items-center justify-center shrink-0">
                          <Download className="w-4 h-4" />
                        </span>
                        <div>
                          <div className="text-xs font-extrabold">
                            2. Tap &ldquo;Install app&rdquo;
                          </div>
                          <p className="text-[11.5px] text-[#5C5E7A] dark:text-[#A4A8C7] mt-0.5 leading-relaxed">
                            Adds the Prioritize app icon to your Home Screen with full-screen focus mode and Web Push reminders.
                          </p>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-2xl bg-[#FAF9FE] dark:bg-[#1F223F] border border-[#E8E5F8] dark:border-[#2C3056] p-3.5 flex items-start gap-3">
                      <span className="w-8 h-8 rounded-xl bg-[#ECE9FF] dark:bg-[#2F2B63] text-[#4F40E8] dark:text-[#B9B0FF] flex items-center justify-center shrink-0">
                        <Monitor className="w-4 h-4" />
                      </span>
                      <div>
                        <div className="text-xs font-extrabold">
                          Install in Chrome, Edge, or Arc
                        </div>
                        <p className="text-[11.5px] text-[#5C5E7A] dark:text-[#A4A8C7] mt-0.5 leading-relaxed">
                          Click the Install icon on the right side of your address bar to pin Prioritize to your Dock or Taskbar.
                        </p>
                      </div>
                    </div>
                  )}
                  </div>
                </>
              )}

              {statusMessage && (
                <p className="text-xs font-semibold text-[#4F40E8] dark:text-[#A59BFF] text-center">
                  {statusMessage}
                </p>
              )}

              <div className="flex items-center gap-2 pt-1">
                {onOpenApp && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenApp();
                    }}
                    className="flex-1 min-h-[44px] rounded-xl bg-[#151628] dark:bg-white text-white dark:text-[#151628] text-xs font-extrabold transition cursor-pointer"
                  >
                    Open Prioritize Now
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[44px] px-4 rounded-xl bg-[#F4F3FC] dark:bg-[#232645] text-[#4B4D6B] dark:text-[#C5C8E4] text-xs font-bold transition cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
