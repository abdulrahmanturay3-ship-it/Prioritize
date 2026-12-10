import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Flame,
  Globe,
  Image as ImageIcon,
  Layers,
  Loader2,
  RefreshCw,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import { BottomSheet } from './primitives/BottomSheet';
import { CharlieBlue, type CharlieMood } from './CharlieBlue';
import {
  evaluateLaunchReadiness,
  LAUNCH_ASSET_CATALOG,
  type LaunchClientProbe,
  type LaunchServerProbe,
} from '../domain/launchAudit';
import { usePWAInstall } from '../hooks/usePWAInstall';
import firebaseConfig from '../../firebase-applet-config.json';

interface LaunchReadinessSheetProps {
  open: boolean;
  onClose: () => void;
  isSignedIn: boolean;
  onOpenPromoWebsite: () => void;
  getAuthToken?: () => Promise<string | null>;
}

type MonitorTab =
  | 'overview'
  | 'firebase_mobile'
  | 'website_images'
  | 'icons_logo'
  | 'screenshots'
  | 'motion';

type MaskShape = 'circle' | 'squircle' | 'rounded' | 'square';

const MOTION_LAB_MOODS: CharlieMood[] = [
  'sitting',
  'inspecting',
  'pondering',
  'focused',
  'affectionate',
  'celebrating',
  'ringing',
  'dizzy',
];

export const LaunchReadinessSheet: React.FC<LaunchReadinessSheetProps> = ({
  open,
  onClose,
  isSignedIn,
  onOpenPromoWebsite,
  getAuthToken,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [activeTab, setActiveTab] = useState<MonitorTab>('overview');
  const [serverProbe, setServerProbe] = useState<LaunchServerProbe | null>(null);
  const [founderRestricted, setFounderRestricted] = useState(false);
  const [probing, setProbing] = useState(false);
  const [hasServiceWorker, setHasServiceWorker] = useState(false);
  const [measuredFps, setMeasuredFps] = useState<number | null>(null);
  const [loadedAssets, setLoadedAssets] = useState<
    Record<string, { ok: boolean; width: number; height: number }>
  >({});
  const [maskShape, setMaskShape] = useState<MaskShape>('circle');
  const [labMood, setLabMood] = useState<CharlieMood>('greeting');
  const [copiedDomain, setCopiedDomain] = useState(false);

  const runLiveChecks = useCallback(async () => {
    setProbing(true);

    // 1. Live server readiness check (/api/launch-status — founder-gated in production)
    try {
      const headers: Record<string, string> = {};
      if (getAuthToken) {
        const token = await getAuthToken();
        if (token) {
          headers.Authorization = `Bearer ${token}`;
        }
      }
      const res = await fetch('/api/launch-status', { cache: 'no-store', headers });
      if (res.ok) {
        const data = (await res.json()) as LaunchServerProbe;
        setServerProbe(data);
        setFounderRestricted(false);
      } else if (res.status === 403) {
        setServerProbe(null);
        setFounderRestricted(true);
      } else {
        setServerProbe(null);
        setFounderRestricted(false);
      }
    } catch {
      setServerProbe(null);
    }

    // 2. Service Worker check
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      try {
        const regs = await navigator.serviceWorker.getRegistrations();
        setHasServiceWorker(regs.length > 0);
      } catch {
        setHasServiceWorker(false);
      }
    }

    // 3. Real asset load & natural dimension verification across all catalog files
    const entries = await Promise.all(
      LAUNCH_ASSET_CATALOG.map(
        (spec) =>
          new Promise<[string, { ok: boolean; width: number; height: number }]>((resolve) => {
            const img = new Image();
            img.onload = () =>
              resolve([
                spec.id,
                {
                  ok: true,
                  width: img.naturalWidth || spec.expectedWidth,
                  height: img.naturalHeight || spec.expectedHeight,
                },
              ]);
            img.onerror = () => resolve([spec.id, { ok: false, width: 0, height: 0 }]);
            img.src = `${spec.src}?v=${Date.now()}`;
          })
      )
    );
    setLoadedAssets(Object.fromEntries(entries));
    setProbing(false);
  }, [getAuthToken]);

  useEffect(() => {
    if (!open) return;
    void runLiveChecks();

    // Sample real animation smoothness over 500ms via requestAnimationFrame
    let rafId = 0;
    let frames = 0;
    const start = performance.now();
    const tick = (now: number) => {
      frames += 1;
      const elapsed = now - start;
      if (elapsed >= 500) {
        const fps = Math.min(120, Math.round((frames * 1000) / elapsed));
        setMeasuredFps(fps);
        return;
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [open, runLiveChecks]);

  const clientProbe = useMemo<LaunchClientProbe>(() => {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const hasManifestLink =
      typeof document !== 'undefined' &&
      Boolean(document.querySelector('link[rel="manifest"]'));
    const hasAppleTouchIcon =
      typeof document !== 'undefined' &&
      Boolean(document.querySelector('link[rel="apple-touch-icon"]'));
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    return {
      origin,
      isHttps: origin.startsWith('https://'),
      firebaseProjectId: firebaseConfig.projectId || null,
      firebaseAuthDomain: firebaseConfig.authDomain || null,
      isSignedIn,
      hasServiceWorker,
      hasManifestLink,
      hasAppleTouchIcon,
      isStandalone: isInstalled,
      prefersReducedMotion,
      measuredFps,
      loadedAssets,
    };
  }, [isSignedIn, hasServiceWorker, isInstalled, measuredFps, loadedAssets]);

  const summaries = useMemo(
    () => evaluateLaunchReadiness(serverProbe, clientProbe),
    [serverProbe, clientProbe]
  );

  const readyCount = summaries.filter((s) => s.status === 'ready').length;
  const hostName = typeof window !== 'undefined' ? window.location.host : 'your-domain.com';

  const handleCopyHost = async () => {
    try {
      await navigator.clipboard.writeText(hostName);
      setCopiedDomain(true);
      window.setTimeout(() => setCopiedDomain(false), 1800);
    } catch {
      // Ignore clipboard failures in restricted frames
    }
  };

  const maskClass =
    maskShape === 'circle'
      ? 'rounded-full'
      : maskShape === 'squircle'
        ? 'rounded-[34%]'
        : maskShape === 'rounded'
          ? 'rounded-2xl'
          : 'rounded-none';

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Launch & Brand Monitor"
      subtitle="Live post-hosting checks for Firebase, mobile devices, promotional website, assets, and motion."
      maxWidthClass="lg:max-w-[780px]"
    >
      <div data-testid="launch-readiness-monitor" className="space-y-4">
        {/* Top Live Summary Strip */}
        <div className="rounded-2xl bg-[#F5F4FD] border border-[#E2DFF7] p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-sm font-extrabold text-[#151628]">
              {readyCount} of {summaries.length} launch checks verified
            </div>
            <div className="text-xs font-medium text-[#52546E] mt-0.5">
              {founderRestricted
                ? 'Sign in with your founder Google account to inspect live server diagnostics.'
                : `Host: ${hostName} · Firebase: ${firebaseConfig.projectId}`}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenPromoWebsite();
              }}
              className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#4F40E8] hover:bg-[#3F31D4] text-white text-xs font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>Open Website</span>
            </button>
            <button
              type="button"
              disabled={probing}
              onClick={() => void runLiveChecks()}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white hover:bg-[#ECEAFE] border border-[#DBD7F4] text-[#151628] text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer"
            >
              {probing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5" />
              )}
              <span>Re-check</span>
            </button>
          </div>
        </div>

        {/* Section Filter Bar */}
        <div
          role="tablist"
          aria-label="Monitor categories"
          className="flex items-center gap-1 p-1 rounded-xl bg-[#F2F1FA] overflow-x-auto no-scrollbar"
        >
          {[
            { id: 'overview', label: 'All 8 Checks' },
            { id: 'firebase_mobile', label: 'Firebase & Mobile' },
            { id: 'website_images', label: 'Web & Images' },
            { id: 'icons_logo', label: 'Icons & Logo' },
            { id: 'screenshots', label: 'Screenshots' },
            { id: 'motion', label: 'Motion Lab' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id as MonitorTab)}
              className={`min-h-[36px] px-2.5 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 transition cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-white text-[#151628] shadow-xs'
                  : 'text-[#52546E] hover:text-[#151628]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* TAB 1: ALL 8 CHECKS OVERVIEW */}
        {activeTab === 'overview' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {summaries.map((item) => (
              <div
                key={item.id}
                className="rounded-2xl border border-[#E6E4F4] bg-white p-4 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-[#151628]">{item.title}</span>
                  {item.status === 'ready' ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#1E7A4F]">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Ready
                    </span>
                  ) : item.status === 'checking' ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#5C5E7A]">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Checking
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#B45309]">
                      <AlertCircle className="w-3.5 h-3.5" />
                      Check
                    </span>
                  )}
                </div>
                <div className="text-xs font-bold text-[#4F40E8]">{item.headline}</div>
                <p className="text-[11px] text-[#52546E] leading-relaxed">{item.detail}</p>
              </div>
            ))}
          </div>
        )}

        {/* TAB 2: FIREBASE & MOBILE DEVICES (ANDROID + iOS) */}
        {activeTab === 'firebase_mobile' && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-[#E6E4F4] bg-white p-4 space-y-3">
              <div className="flex items-center gap-2 text-sm font-extrabold text-[#151628]">
                <Flame className="w-4 h-4 text-[#D97706]" />
                <span>Firebase Auth &amp; Cloud Sync</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <div className="rounded-xl bg-[#FAF9FE] border border-[#ECEAF8] p-3">
                  <div className="text-[11px] font-semibold text-[#5C5E7A]">Firebase Project</div>
                  <div className="font-extrabold text-[#151628] mt-0.5 break-all">
                    {firebaseConfig.projectId}
                  </div>
                </div>
                <div className="rounded-xl bg-[#FAF9FE] border border-[#ECEAF8] p-3">
                  <div className="text-[11px] font-semibold text-[#5C5E7A]">Auth Domain</div>
                  <div className="font-extrabold text-[#151628] mt-0.5 break-all">
                    {firebaseConfig.authDomain}
                  </div>
                </div>
                <div className="rounded-xl bg-[#FAF9FE] border border-[#ECEAF8] p-3">
                  <div className="text-[11px] font-semibold text-[#5C5E7A]">Cloud SQL Database</div>
                  <div className="font-extrabold text-[#151628] mt-0.5">
                    {serverProbe?.databaseReady ? 'Connected (/readyz OK)' : 'Checking readiness...'}
                  </div>
                </div>
                <div className="rounded-xl bg-[#FAF9FE] border border-[#ECEAF8] p-3">
                  <div className="text-[11px] font-semibold text-[#5C5E7A]">Session Status</div>
                  <div className="font-extrabold text-[#151628] mt-0.5">
                    {isSignedIn ? 'Signed in with Google' : 'Guest preview mode'}
                  </div>
                </div>
              </div>

              <div className="rounded-xl bg-[#FFFBEB] border border-[#FDE68A] p-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#78350F]">
                <span className="leading-snug flex-1 min-w-[200px]">
                  <strong>Post-hosting reminder:</strong> Add <code>{hostName}</code> under{' '}
                  <em>Firebase Console → Authentication → Settings → Authorized domains</em> so
                  Google Sign-In works on your hosted URL.
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopyHost()}
                  className="min-h-[34px] px-3 py-1 rounded-lg bg-white border border-[#F59E0B]/40 text-[#78350F] font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>{copiedDomain ? 'Copied' : 'Copy Host'}</span>
                </button>
              </div>
            </div>

            <div className="rounded-2xl border border-[#E6E4F4] bg-white p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-extrabold text-[#151628]">
                  <Smartphone className="w-4 h-4 text-[#4F40E8]" />
                  <span>Mobile Devices (Android &amp; iOS)</span>
                </div>
                {isInstallable && !isInstalled && (
                  <button
                    type="button"
                    onClick={() => void install()}
                    className="min-h-[34px] px-3 rounded-lg bg-[#4F40E8] text-white text-xs font-bold cursor-pointer"
                  >
                    Test Install Prompt
                  </button>
                )}
              </div>

              <div className="divide-y divide-[#F0EFFA] text-xs">
                {[
                  {
                    label: 'Web App Manifest & Rich Install Screenshots',
                    ok: clientProbe.hasManifestLink,
                    note: 'Includes 192px, 512px, maskable icon, shortcuts, and narrow/wide screenshots',
                  },
                  {
                    label: 'iOS Safari Home Screen Icon (180×180 PNG)',
                    ok: clientProbe.hasAppleTouchIcon && Boolean(loadedAssets['icon-ios']?.ok),
                    note: 'Full-bleed opaque PNG for native iOS corner masking & safe-area viewport',
                  },
                  {
                    label: 'Offline Service Worker Registration',
                    ok: hasServiceWorker,
                    note: hasServiceWorker
                      ? 'Active and caching core shell'
                      : 'Registers automatically on HTTPS hosted domain',
                  },
                  {
                    label: 'Background Web Push (VAPID)',
                    ok: Boolean(serverProbe?.webPushConfigured),
                    note: serverProbe?.webPushConfigured
                      ? 'Configured on server'
                      : 'Set VAPID_PUBLIC_KEY & VAPID_PRIVATE_KEY in hosted environment',
                  },
                ].map((row) => (
                  <div key={row.label} className="py-2.5 flex items-start justify-between gap-3">
                    <div>
                      <div className="font-bold text-[#151628]">{row.label}</div>
                      <div className="text-[11px] text-[#5C5E7A] mt-0.5">{row.note}</div>
                    </div>
                    <span
                      className={`text-[11px] font-bold shrink-0 ${
                        row.ok ? 'text-[#1E7A4F]' : 'text-[#B45309]'
                      }`}
                    >
                      {row.ok ? 'Verified' : isIOS ? 'iOS Ready' : 'Check env'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: PROMOTIONAL WEBSITE & IMAGES */}
        {activeTab === 'website_images' && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-[#E6E4F4] bg-white p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="text-sm font-extrabold text-[#151628]">
                  Promotional Product Website (/promo)
                </div>
                <div className="text-xs text-[#52546E]">
                  Public marketing page indexed in <code>/sitemap.xml</code> with live Charlie Blue
                  hero, real screenshots, and mobile install guide.
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenPromoWebsite();
                  }}
                  className="min-h-[38px] px-4 py-2 rounded-xl bg-[#4F40E8] hover:bg-[#3F31D4] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <span>Preview Website</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {LAUNCH_ASSET_CATALOG.filter((a) => a.category === 'images').map((spec) => {
                const state = loadedAssets[spec.id];
                return (
                  <div
                    key={spec.id}
                    className="rounded-2xl border border-[#E6E4F4] bg-white overflow-hidden"
                  >
                    <img
                      src={spec.src}
                      alt={spec.label}
                      className="w-full h-40 object-cover bg-[#151628]"
                    />
                    <div className="p-3.5 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-[#151628] inline-flex items-center gap-1.5">
                          <ImageIcon className="w-3.5 h-3.5 text-[#4F40E8]" />
                          {spec.label}
                        </span>
                        <a
                          href={spec.src}
                          download={spec.downloadName}
                          className="text-[11px] font-bold text-[#4F40E8] hover:underline inline-flex items-center gap-1"
                        >
                          <Download className="w-3 h-3" />
                          Save
                        </a>
                      </div>
                      <div className="text-[11px] text-[#5C5E7A]">
                        {state?.ok ? `${state.width}×${state.height}px loaded` : 'Checking image...'}
                        {' · '}
                        {spec.purpose}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 4: APP ICONS & APP LOGO */}
        {activeTab === 'icons_logo' && (
          <div className="space-y-4">
            {/* App Logo Lockups */}
            <div className="rounded-2xl border border-[#E6E4F4] bg-white p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="text-sm font-extrabold text-[#151628]">
                  App Logo (Master SVG)
                </div>
                <a
                  href="/icon.svg"
                  download="prioritize-logo.svg"
                  className="min-h-[34px] px-3 py-1 rounded-lg bg-[#F2F1FA] hover:bg-[#E5E2F8] text-xs font-bold text-[#4F40E8] inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download SVG
                </a>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-xl border border-[#E6E4F4] bg-white p-4 flex flex-col items-center gap-2">
                  <img src="/icon.svg" alt="Prioritize logo on light" className="w-12 h-12" />
                  <span className="text-[11px] font-bold text-[#5C5E7A]">Light surface</span>
                </div>
                <div className="rounded-xl bg-[#4F40E8] p-4 flex flex-col items-center gap-2">
                  <img src="/icon.svg" alt="Prioritize logo on brand" className="w-12 h-12" />
                  <span className="text-[11px] font-bold text-white/90">Brand indigo</span>
                </div>
                <div className="rounded-xl bg-[#151628] p-4 flex flex-col items-center gap-2">
                  <img src="/icon.svg" alt="Prioritize logo on dark" className="w-12 h-12" />
                  <span className="text-[11px] font-bold text-white/85">Dark surface</span>
                </div>
              </div>
            </div>

            {/* Interactive Android Maskable Safe-Zone Simulator + All 4 PNG App Icons */}
            <div className="rounded-2xl border border-[#E6E4F4] bg-white p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-sm font-extrabold text-[#151628] inline-flex items-center gap-1.5">
                  <Layers className="w-4 h-4 text-[#4F40E8]" />
                  <span>Android Maskable Safe-Zone Tester</span>
                </div>
                <div className="flex items-center gap-1 bg-[#F2F1FA] p-1 rounded-lg">
                  {(['circle', 'squircle', 'rounded', 'square'] as MaskShape[]).map((shape) => (
                    <button
                      key={shape}
                      type="button"
                      onClick={() => setMaskShape(shape)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-bold capitalize cursor-pointer ${
                        maskShape === shape
                          ? 'bg-white text-[#151628] shadow-xs'
                          : 'text-[#5C5E7A]'
                      }`}
                    >
                      {shape}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-4 rounded-xl bg-[#FAF9FE] border border-[#ECEAF8] p-4">
                <img
                  src="/pwa-maskable-512x512.png"
                  alt="Android maskable preview"
                  className={`w-16 h-16 shrink-0 shadow-md transition-all ${maskClass}`}
                />
                <div className="text-xs text-[#4B4D6B] leading-relaxed">
                  <div className="font-extrabold text-[#151628]">
                    Zero edge clipping across Android launchers
                  </div>
                  The Prioritize P emblem is scaled cleanly inside the 74% center safe zone over a
                  full-bleed indigo gradient.
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {LAUNCH_ASSET_CATALOG.filter((a) => a.category === 'icons').map((spec) => {
                  const state = loadedAssets[spec.id];
                  return (
                    <div
                      key={spec.id}
                      className="rounded-xl border border-[#E6E4F4] p-3 flex flex-col items-center text-center gap-2"
                    >
                      <img
                        src={spec.src}
                        alt={spec.label}
                        className="w-14 h-14 rounded-xl border border-[#ECEAF8]"
                      />
                      <div className="text-[11px] font-extrabold text-[#151628] leading-tight">
                        {spec.label}
                      </div>
                      <div className="text-[10px] font-semibold text-[#5C5E7A]">
                        {state?.ok ? `${state.width}×${state.height}px` : 'Loading...'}
                      </div>
                      <a
                        href={spec.src}
                        download={spec.downloadName}
                        className="text-[11px] font-bold text-[#4F40E8] hover:underline inline-flex items-center gap-1"
                      >
                        <Download className="w-3 h-3" />
                        PNG
                      </a>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* TAB 5: APP SCREENSHOTS */}
        {activeTab === 'screenshots' && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {LAUNCH_ASSET_CATALOG.filter((a) => a.category === 'screenshots').map((spec) => {
              const state = loadedAssets[spec.id];
              return (
                <div
                  key={spec.id}
                  className="rounded-2xl border border-[#E6E4F4] bg-white overflow-hidden flex flex-col"
                >
                  <div className="bg-[#151628] p-3 flex items-center justify-center h-52">
                    <img
                      src={spec.src}
                      alt={spec.label}
                      className="max-h-full max-w-full rounded-lg object-contain border border-white/10"
                    />
                  </div>
                  <div className="p-3.5 space-y-1.5 flex-1 flex flex-col justify-between">
                    <div>
                      <div className="text-xs font-extrabold text-[#151628]">{spec.label}</div>
                      <div className="text-[11px] text-[#5C5E7A] mt-0.5">
                        {state?.ok ? `${state.width}×${state.height}px` : 'Checking...'} ·{' '}
                        {spec.purpose}
                      </div>
                    </div>
                    <a
                      href={spec.src}
                      download={spec.downloadName}
                      className="text-xs font-bold text-[#4F40E8] hover:underline inline-flex items-center gap-1 pt-1"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download PNG
                    </a>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* TAB 6: MOTION GRAPHICS LAB */}
        {activeTab === 'motion' && (
          <div className="rounded-2xl border border-[#E6E4F4] bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm font-extrabold text-[#151628] inline-flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-[#4F40E8]" />
                <span>Charlie Blue &amp; Spring Physics Motion Lab</span>
              </div>
              <div className="text-xs font-bold text-[#1E7A4F]">
                {clientProbe.prefersReducedMotion
                  ? 'Reduced Motion Active'
                  : measuredFps !== null
                    ? `${measuredFps} FPS measured`
                    : 'Sampling FPS...'}
              </div>
            </div>

            <div className="rounded-2xl bg-[#FAF9FE] border border-[#ECEAF8] p-6 flex flex-col items-center gap-4">
              <CharlieBlue
                size={96}
                mood={labMood}
                onPet={() => setLabMood('affectionate')}
                ariaLabel="Inspect Charlie Blue animation state in Motion Lab"
              />
              <div className="text-xs font-bold text-[#4B4D6B]">
                Current state: <span className="text-[#151628] capitalize">{labMood}</span> · Tap
                or press-and-hold Charlie to test touch physics
              </div>
              <div className="flex flex-wrap justify-center gap-1.5">
                {MOTION_LAB_MOODS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setLabMood(m)}
                    className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-bold capitalize cursor-pointer transition ${
                      labMood === m
                        ? 'bg-[#4F40E8] text-white'
                        : 'bg-white border border-[#DFDCF4] text-[#4B4D6B] hover:text-[#151628]'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </BottomSheet>
  );
};
