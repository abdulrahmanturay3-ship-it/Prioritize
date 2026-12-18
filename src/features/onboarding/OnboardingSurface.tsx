import React, { Suspense } from 'react';
import { Toaster } from 'sonner';
import { AppLoadingState } from '../../components/AppLoadingState';
import { MobilePhoneFrame } from '../../components/MobilePhoneFrame';
import type { PrioritizeAppController } from '../../hooks/usePrioritizeApp';
import { lazyWithRetry } from '../../lib/lazyWithRetry';

const OnboardingScreen = lazyWithRetry(() =>
  import('../../components/screens/OnboardingScreen').then((m) => ({
    default: m.OnboardingScreen,
  }))
);

const AuthAccountModal = lazyWithRetry(() =>
  import('../../components/AuthAccountModal').then((m) => ({
    default: m.AuthAccountModal,
  }))
);

interface OnboardingSurfaceProps {
  app: PrioritizeAppController;
}

export const OnboardingSurface: React.FC<OnboardingSurfaceProps> = ({ app }) => {
  return (
    <MobilePhoneFrame>
      <Toaster position="top-center" richColors duration={2400} />
      <Suspense fallback={<AppLoadingState mode="workspace" />}>
        <OnboardingScreen
          initialTimezone={app.workspace?.user.ianaTimezone || app.getBrowserTimezone()}
          initialDisplayName={
            app.workspace?.user.displayName || app.firebaseUser?.displayName || ''
          }
          isSignedIn={Boolean(app.firebaseUser)}
          signingIn={app.authLoading}
          authError={app.authError}
          onSaveWithGoogle={app.handleSaveBlueprintWithGoogle}
          onSaveWithFacebook={app.handleSaveBlueprintWithFacebook}
          onSaveWithEmailPassword={app.handleSaveBlueprintWithEmailPassword}
          onForgotPassword={app.handleSendPasswordReset}
          onStartLocally={app.handleStartBlueprintLocally}
          onSignInExisting={app.handleGoogleSignIn}
          onOpenExistingSignIn={() => app.setAuthModalOpen(true)}
          onLoadSampleDay={app.handleLoadSampleDay}
          onCancelReplay={
            app.replayOnboarding ? () => app.setReplayOnboarding(false) : undefined
          }
          resolvedTheme={app.resolvedTheme}
          onToggleTheme={app.toggleQuickTheme}
        />
      </Suspense>

      {app.authModalOpen && (
        <Suspense fallback={null}>
          <AuthAccountModal
            open={app.authModalOpen}
            onClose={() => app.setAuthModalOpen(false)}
            defaultMode="signin"
            signingIn={app.authLoading}
            authError={app.authError}
            onGoogleAuth={async () => {
              await app.handleGoogleSignIn();
            }}
            onFacebookAuth={async () => {
              await app.handleFacebookSignIn();
            }}
            onEmailAuth={async (creds) => {
              await app.handleEmailSignInOrSignUp(creds);
            }}
            onForgotPassword={app.handleSendPasswordReset}
          />
        </Suspense>
      )}
    </MobilePhoneFrame>
  );
};
