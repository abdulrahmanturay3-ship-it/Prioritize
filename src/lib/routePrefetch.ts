/**
 * Non-blocking chunk prefetchers for Prioritize's lazy-loaded screens and Charlie Blue Hub tabs.
 * Prefetching during idle time (and on pointer intent) eliminates abrupt pauses when switching
 * between Routines, Habits, Insights, Calendar, Inbox, Settings, Quick Capture, and Task Detail.
 */

let charlieHubPrefetched = false;
let workspaceTabsPrefetched = false;
let sheetsPrefetched = false;

export function prefetchCharlieHub(): void {
  if (charlieHubPrefetched) return;
  charlieHubPrefetched = true;
  void import('../components/JarvisCommandSheet');
  void import('../components/screens/HabitsProSheet');
  void import('../components/screens/RoutineBuilderSheet');
  void import('../components/screens/AnalyticsView');
}

export function prefetchWorkspaceTabs(): void {
  if (workspaceTabsPrefetched) return;
  workspaceTabsPrefetched = true;
  void import('../components/screens/CalendarView');
  void import('../components/screens/UpcomingView');
  void import('../components/screens/ProfileView');
}

export function prefetchCoreSheets(): void {
  if (sheetsPrefetched) return;
  sheetsPrefetched = true;
  void import('../components/screens/QuickCaptureSheet');
  void import('../components/screens/TaskDetailSheet');
}

/**
 * Schedules background prefetching only after initial paint settles, so startup
 * performance stays fast while subsequent taps feel 0ms instant.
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

  const run = () => {
    prefetchCoreSheets();
    prefetchWorkspaceTabs();
    prefetchCharlieHub();
  };

  const idleWindow = window as Window & {
    requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
    cancelIdleCallback?: (id: number) => void;
  };

  if (typeof idleWindow.requestIdleCallback === 'function') {
    const idleId = idleWindow.requestIdleCallback(run, { timeout: 1800 });
    return () => {
      idleWindow.cancelIdleCallback?.(idleId);
    };
  }

  const timer = window.setTimeout(run, 900);
  return () => window.clearTimeout(timer);
}
