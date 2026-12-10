export type LaunchCategoryId =
  | 'firebase'
  | 'mobile'
  | 'website'
  | 'images'
  | 'icons'
  | 'logo'
  | 'screenshots'
  | 'motion';

export type LaunchCheckStatus = 'ready' | 'action_needed' | 'checking';

export interface LaunchAssetSpec {
  id: string;
  category: 'images' | 'icons' | 'logo' | 'screenshots';
  label: string;
  src: string;
  expectedWidth: number;
  expectedHeight: number;
  purpose: string;
  downloadName: string;
}

export interface LaunchServerProbe {
  ok: boolean;
  origin: string;
  isProduction: boolean;
  databaseReady: boolean;
  firebaseConfigured: boolean;
  webPushConfigured: boolean;
  httpsEnforced: boolean;
  promoPath: string;
  checkedAt: string;
}

export interface LaunchClientProbe {
  origin: string;
  isHttps: boolean;
  firebaseProjectId: string | null;
  firebaseAuthDomain: string | null;
  isSignedIn: boolean;
  hasServiceWorker: boolean;
  hasManifestLink: boolean;
  hasAppleTouchIcon: boolean;
  isStandalone: boolean;
  prefersReducedMotion: boolean;
  measuredFps: number | null;
  loadedAssets: Record<string, { ok: boolean; width: number; height: number }>;
}

export interface LaunchCategorySummary {
  id: LaunchCategoryId;
  title: string;
  status: LaunchCheckStatus;
  headline: string;
  detail: string;
}

export const LAUNCH_ASSET_CATALOG: readonly LaunchAssetSpec[] = [
  {
    id: 'logo-svg',
    category: 'logo',
    label: 'Primary North-Star P Vector',
    src: '/icon.svg',
    expectedWidth: 512,
    expectedHeight: 512,
    purpose: 'Scalable SVG master logo for web, pitch decks, and crisp retina displays',
    downloadName: 'prioritize-logo.svg',
  },
  {
    id: 'icon-192',
    category: 'icons',
    label: 'Android / Chrome 192×192',
    src: '/pwa-192x192.png',
    expectedWidth: 192,
    expectedHeight: 192,
    purpose: 'Standard home-screen launcher & shortcut icon',
    downloadName: 'prioritize-icon-192.png',
  },
  {
    id: 'icon-512',
    category: 'icons',
    label: 'PWA & Social 512×512',
    src: '/pwa-512x512.png',
    expectedWidth: 512,
    expectedHeight: 512,
    purpose: 'Splash screen, store listing, and OpenGraph fallback icon',
    downloadName: 'prioritize-icon-512.png',
  },
  {
    id: 'icon-maskable',
    category: 'icons',
    label: 'Android Maskable 512×512',
    src: '/pwa-maskable-512x512.png',
    expectedWidth: 512,
    expectedHeight: 512,
    purpose: 'Full-bleed gradient with 74% safe-zone emblem for circle & squircle crops',
    downloadName: 'prioritize-icon-maskable-512.png',
  },
  {
    id: 'icon-ios',
    category: 'icons',
    label: 'iOS Apple Touch 180×180',
    src: '/apple-touch-icon.png',
    expectedWidth: 180,
    expectedHeight: 180,
    purpose: 'Full-bleed opaque PNG for iPhone & iPad Home Screen',
    downloadName: 'prioritize-apple-touch-icon-180.png',
  },
  {
    id: 'img-hero',
    category: 'images',
    label: 'Promotional Hero Workspace (16:9)',
    src: '/assets/promo-hero.webp',
    expectedWidth: 1200,
    expectedHeight: 655,
    purpose: 'Website hero photography & wide promotional banner',
    downloadName: 'prioritize-promo-hero.webp',
  },
  {
    id: 'img-focus',
    category: 'images',
    label: 'Evening Focus Studio (4:3)',
    src: '/assets/promo-focus.webp',
    expectedWidth: 1200,
    expectedHeight: 896,
    purpose: 'Focus mode & evening wind-down editorial feature card',
    downloadName: 'prioritize-promo-focus.webp',
  },
  {
    id: 'shot-mobile-timeline',
    category: 'screenshots',
    label: 'Mobile Timeline (390×844)',
    src: '/screenshots/mobile-timeline.png',
    expectedWidth: 390,
    expectedHeight: 844,
    purpose: 'Android Rich Install Sheet & App Store portrait screenshot #1',
    downloadName: 'prioritize-mobile-timeline.png',
  },
  {
    id: 'shot-mobile-charlie',
    category: 'screenshots',
    label: 'Mobile Charlie Blue AI (390×844)',
    src: '/screenshots/mobile-charlie.png',
    expectedWidth: 390,
    expectedHeight: 844,
    purpose: 'Android Rich Install Sheet & App Store portrait screenshot #2',
    downloadName: 'prioritize-mobile-charlie.png',
  },
  {
    id: 'shot-desktop',
    category: 'screenshots',
    label: 'Desktop Workspace (1280×720)',
    src: '/screenshots/desktop-workspace.png',
    expectedWidth: 1280,
    expectedHeight: 720,
    purpose: 'Desktop Rich Install Sheet & Product Hunt gallery shot',
    downloadName: 'prioritize-desktop-workspace.png',
  },
];

/**
 * Pure evaluator that summarizes post-hosting health across all 8 launch pillars:
 * Firebase, Mobile (Android & iOS), Promotional Website, Images, App Icons,
 * App Logo, App Screenshots, and Motion Graphics.
 */
export function evaluateLaunchReadiness(
  server: LaunchServerProbe | null,
  client: LaunchClientProbe
): LaunchCategorySummary[] {
  const countLoaded = (cat: LaunchAssetSpec['category']) => {
    const specs = LAUNCH_ASSET_CATALOG.filter((a) => a.category === cat);
    const okCount = specs.filter((s) => client.loadedAssets[s.id]?.ok).length;
    return { total: specs.length, okCount };
  };

  const icons = countLoaded('icons');
  const images = countLoaded('images');
  const logo = countLoaded('logo');
  const shots = countLoaded('screenshots');

  const isLocalHost =
    client.origin.includes('localhost') || client.origin.includes('127.0.0.1');
  const firebaseReady = Boolean(
    client.firebaseProjectId && (server ? server.databaseReady && server.firebaseConfigured : true)
  );
  const mobileReady =
    client.hasManifestLink &&
    client.hasAppleTouchIcon &&
    icons.okCount === icons.total &&
    (client.hasServiceWorker || isLocalHost);

  const motionHealthy =
    client.prefersReducedMotion ||
    client.measuredFps === null ||
    client.measuredFps >= 45;

  return [
    {
      id: 'firebase',
      title: 'Firebase & Cloud Sync',
      status: !server ? 'checking' : firebaseReady ? 'ready' : 'action_needed',
      headline: firebaseReady
        ? `Project ${client.firebaseProjectId} connected`
        : 'Verify Firebase & Cloud SQL connection',
      detail:
        'After moving to your custom hosted domain, add it under Firebase Console → Authentication → Settings → Authorized domains.',
    },
    {
      id: 'mobile',
      title: 'Mobile Devices (Android & iOS)',
      status: mobileReady ? 'ready' : 'action_needed',
      headline: mobileReady
        ? 'Android PWA & iOS Home Screen ready'
        : 'Check manifest, iOS icon, or service worker',
      detail: server?.webPushConfigured
        ? 'Web App Manifest, iOS 180px icon, Android maskable icon, and Web Push VAPID are active.'
        : 'Installable on Android & iOS. Add VAPID keys in hosted env to unlock background push alerts.',
    },
    {
      id: 'website',
      title: 'Promotional Website',
      status: images.okCount === images.total && shots.okCount === shots.total ? 'ready' : 'action_needed',
      headline: 'Live public website at / (App at /app)',
      detail:
        'Includes interactive Charlie Blue hero, Before/After demo, real screenshots, early-access signup, SEO metadata, and sitemap.xml.',
    },
    {
      id: 'images',
      title: 'Promotional Images',
      status: images.okCount === images.total ? 'ready' : 'checking',
      headline: `${images.okCount}/${images.total} editorial images loaded`,
      detail: 'High-resolution hero workspace and evening focus photography verified from /assets/.',
    },
    {
      id: 'icons',
      title: 'App Icons (Android & iOS)',
      status: icons.okCount === icons.total ? 'ready' : 'checking',
      headline: `${icons.okCount}/${icons.total} synced PNG app icons verified`,
      detail: 'Includes 192px, 512px, Android maskable safe-zone 512px, and iOS 180px touch icon.',
    },
    {
      id: 'logo',
      title: 'App Logo',
      status: logo.okCount === logo.total ? 'ready' : 'checking',
      headline: 'Prioritize North-Star P vector mark',
      detail: 'Crisp SVG master ready on light, indigo, and dark surfaces with 1-click download.',
    },
    {
      id: 'screenshots',
      title: 'App Screenshots',
      status: shots.okCount === shots.total ? 'ready' : 'checking',
      headline: `${shots.okCount}/${shots.total} store & manifest screenshots ready`,
      detail: 'Real narrow (390×844) & wide (1280×720) captures wired into the PWA install manifest.',
    },
    {
      id: 'motion',
      title: 'Motion Graphics',
      status: motionHealthy ? 'ready' : 'action_needed',
      headline: client.prefersReducedMotion
        ? 'Reduced-motion accessibility active'
        : client.measuredFps !== null
          ? `Smooth ${client.measuredFps} FPS compositor motion`
          : 'Spring physics & Charlie loops active',
      detail:
        'GPU-composited transform/opacity springs across Charlie Blue, timeline sweep, and sheets.',
    },
  ];
}
