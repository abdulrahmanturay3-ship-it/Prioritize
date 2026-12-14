import { Suspense, lazy } from 'react';
import { Toaster } from 'sonner';
import { AppLoadingState } from './components/AppLoadingState';
import { MobilePhoneFrame } from './components/MobilePhoneFrame';
import { usePrioritizeApp } from './hooks/usePrioritizeApp';

/**
 * Route- and surface-level code splitting keeps the initial JavaScript payload
 * lean on slow connections: visitors on `/` never download workspace modules,
 * and visitors on `/app` never download the marketing site or heavy modals until needed.
 */
const WebsiteSurface = lazy(() =>
  import('./features/website/WebsiteSurface').then((m) => ({
    default: m.WebsiteSurface,
  }))
);

const OnboardingSurface = lazy(() =>
  import('./features/onboarding/OnboardingSurface').then((m) => ({
    default: m.OnboardingSurface,
  }))
);

const TimelineWorkspace = lazy(() =>
  import('./features/timeline/TimelineWorkspace').then((m) => ({
    default: m.TimelineWorkspace,
  }))
);

const FocusOverlays = lazy(() =>
  import('./features/focus/FocusOverlays').then((m) => ({
    default: m.FocusOverlays,
  }))
);

const CharlieLayer = lazy(() =>
  import('./features/charlie/CharlieLayer').then((m) => ({
    default: m.CharlieLayer,
  }))
);

const AppSheetsLayer = lazy(() =>
  import('./features/settings/AppSheetsLayer').then((m) => ({
    default: m.AppSheetsLayer,
  }))
);

/**
 * Founder launch diagnostics are strictly dev-only so Rollup/Vite eliminates
 * LaunchReadinessSheet completely from production bundles.
 */
const DevLaunchReadinessSheet = import.meta.env.DEV
  ? lazy(() =>
      import('./components/LaunchReadinessSheet').then((m) => ({
        default: m.LaunchReadinessSheet,
      }))
    )
  : null;

export default function App() {
  const app = usePrioritizeApp();

  // 1. Public Marketing Website (/)
  if (app.activeSurface === 'website') {
    return (
      <Suspense fallback={<AppLoadingState mode="auth" />}>
        <WebsiteSurface app={app} />
      </Suspense>
    );
  }

  // 2. Development-Only Founder Monitor (/founder) — never ships in production dist/
  if (app.activeSurface === 'founder_monitor') {
    if (import.meta.env.DEV && DevLaunchReadinessSheet) {
      return (
        <div className="min-h-screen bg-[#FAF9FE]">
          <Toaster position="top-center" richColors duration={2400} />
          <Suspense fallback={<AppLoadingState mode="workspace" />}>
            <DevLaunchReadinessSheet
              open
              onClose={app.openAppSurface}
              isSignedIn={Boolean(app.firebaseUser)}
              onOpenPromoWebsite={app.openPromoWebsite}
              getAuthToken={
                app.firebaseUser
                  ? async () => {
                      try {
                        return await app.getFreshToken();
                      } catch {
                        return null;
                      }
                    }
                  : undefined
              }
            />
          </Suspense>
        </div>
      );
    }
    return (
      <Suspense fallback={<AppLoadingState mode="auth" />}>
        <WebsiteSurface app={app} />
      </Suspense>
    );
  }

  // 3. Initial Auth Hydration
  if (!app.authReady && !app.previewMode) {
    return (
      <MobilePhoneFrame>
        <AppLoadingState mode="auth" />
      </MobilePhoneFrame>
    );
  }

  // 4. Interactive Onboarding
  if (app.shouldShowOnboarding) {
    return (
      <Suspense
        fallback={
          <MobilePhoneFrame>
            <AppLoadingState mode="workspace" />
          </MobilePhoneFrame>
        }
      >
        <OnboardingSurface app={app} />
      </Suspense>
    );
  }

  // 5. Workspace Hydration / Recovery Fallback
  if (!app.workspace) {
    if (app.workspaceLoadError && !app.workspaceLoading) {
      return (
        <MobilePhoneFrame>
          <Toaster position="top-center" richColors duration={2400} />
          <AppLoadingState
            mode="error"
            errorMessage={app.workspaceLoadError}
            onRetry={() => {
              void app.refreshFromServer();
            }}
            onContinueLocally={() => {
              void app.handleLoadSampleDay();
            }}
            onSignOut={() => {
              void app.handleSignOut();
            }}
          />
        </MobilePhoneFrame>
      );
    }
    return (
      <MobilePhoneFrame>
        <AppLoadingState
          mode="workspace"
          onContinueLocally={() => {
            void app.handleLoadSampleDay();
          }}
        />
      </MobilePhoneFrame>
    );
  }

  // 6. Active Prioritize Workspace Shell
  return (
    <MobilePhoneFrame>
      <Toaster
        position="bottom-center"
        offset={{ bottom: 92 }}
        mobileOffset={{ bottom: 96 }}
        richColors
        duration={2600}
      />
      <Suspense fallback={<AppLoadingState mode="workspace" />}>
        <TimelineWorkspace app={app} />
      </Suspense>
      <Suspense fallback={null}>
        <FocusOverlays app={app} />
        <CharlieLayer app={app} />
        <AppSheetsLayer app={app} />
      </Suspense>
    </MobilePhoneFrame>
  );
}
