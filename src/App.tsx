import { Suspense, lazy } from 'react';
import { Toaster } from 'sonner';
import { AppLoadingState } from './components/AppLoadingState';
import { MobilePhoneFrame } from './components/MobilePhoneFrame';
import { CharlieLayer } from './features/charlie/CharlieLayer';
import { FocusOverlays } from './features/focus/FocusOverlays';
import { OnboardingSurface } from './features/onboarding/OnboardingSurface';
import { AppSheetsLayer } from './features/settings/AppSheetsLayer';
import { TimelineWorkspace } from './features/timeline/TimelineWorkspace';
import { WebsiteSurface } from './features/website/WebsiteSurface';
import { usePrioritizeApp } from './hooks/usePrioritizeApp';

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
    return <WebsiteSurface app={app} />;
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
    return <WebsiteSurface app={app} />;
  }

  // 3. Initial Auth Hydration
  if (!app.authReady && !app.previewMode) {
    return (
      <MobilePhoneFrame>
        <AppLoadingState mode="auth" />
      </MobilePhoneFrame>
    );
  }

  // 4. Streamlined 2-Step Zero-Login-Wall Onboarding
  if (app.shouldShowOnboarding) {
    return <OnboardingSurface app={app} />;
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
      <TimelineWorkspace app={app} />
      <FocusOverlays app={app} />
      <CharlieLayer app={app} />
      <AppSheetsLayer app={app} />
    </MobilePhoneFrame>
  );
}
