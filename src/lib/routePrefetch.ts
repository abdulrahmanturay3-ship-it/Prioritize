/**
 * Non-blocking chunk prefetchers for Prioritize's lazy-loaded screens and Charlie Blue Hub tabs.
 * Prefetching in calm staggered waves after first paint settles keeps startup fast while
 * making subsequent taps on Capture, Task Detail, Calendar, Waiting List, Settings, and Charlie instant.
 */

let charlieHubPrefetched = false;
let workspaceTabsPrefetched = false;
let sheetsPrefetched = false;

const safePrefetch = (importer: () => Promise<unknown>): void => {
  void importer().catch(() => {
    // Background prefetch failures are non-fatal; interactive loads use lazyWithRetry.
  });
};

export function prefetchCharlieHub(): void {
  if (charlieHubPrefetched) return;
  charlieHubPrefetched = true;
  safePrefetch(() => import('../features/charlie/CharlieLayer'));
  safePrefetch(() => import('../components/JarvisCommandSheet'));
  safePrefetch(() => import('../components/screens/HabitsProSheet'));
  safePrefetch(() => import('../components/screens/RoutineBuilderSheet'));
  safePrefetch(() => import('../components/screens/AnalyticsView'));
}

export function prefetchWorkspaceTabs(): void {
  if (workspaceTabsPrefetched) return;
  workspaceTabsPrefetched = true;
  safePrefetch(() => import('../components/screens/CalendarView'));
  safePrefetch(() => import('../components/screens/UpcomingView'));
  safePrefetch(() => import('../components/screens/ProfileView'));
}

export function prefetchCoreSheets(): void {
  if (sheetsPrefetched) return;
  sheetsPrefetched = true;
  safePrefetch(() => import('../features/settings/AppSheetsLayer'));
  safePrefetch(() => import('../features/focus/FocusOverlays'));
  safePrefetch(() => import('../components/screens/QuickCaptureSheet'));
  safePrefetch(() => import('../components/screens/TaskDetailSheet'));
}

/**
 * Schedules staggered background prefetching only after initial paint settles, so startup
 * performance and first user interactions stay snappy on slower devices and networks.
 */
export function scheduleIdlePrefetch(): () => void {
  if (typeof window === 'undefined') return () => {};

  // Respect slow connections and Data Saver so initial interaction stays instant
  const nav = navigator as Navigator & {
    connection?: { saveData?: boolean; effectiveType?: string };
  };
  const conn = nav.connection;
  if (
    conn?.saveData ||
    conn?.effectiveType === 'slow-2g' ||
    conn?.effectiveType === '2g'
  ) {
    return () => {};
  }

  let cancelled = false;
  const timers: number[] = [];

  const startStaggeredWaves = () => {
    if (cancelled) return;
    prefetchCoreSheets();
    timers.push(
      window.setTimeout(() => {
        if (!cancelled) prefetchWorkspaceTabs();
      }, 1400)
    );
    timers.push(
      window.setTimeout(() => {
        if (!cancelled) prefetchCharlieHub();
      }, 2800)
    );
  };

  const idleWindow = window as Window & {
    requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
    cancelIdleCallback?: (id: number) => void;
  };

  let idleId: number | null = null;
  let bootTimer: number | null = null;

  if (typeof idleWindow.requestIdleCallback === 'function') {
    idleId = idleWindow.requestIdleCallback(startStaggeredWaves, { timeout: 1800 });
  } else {
    bootTimer = window.setTimeout(startStaggeredWaves, 900);
  }

  return () => {
    cancelled = true;
    if (idleId !== null) idleWindow.cancelIdleCallback?.(idleId);
    if (bootTimer !== null) window.clearTimeout(bootTimer);
    for (const id of timers) window.clearTimeout(id);
  };
}
