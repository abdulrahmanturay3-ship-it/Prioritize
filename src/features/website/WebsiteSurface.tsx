import React from 'react';
import { Toaster } from 'sonner';
import { AuthAccountModal } from '../../components/AuthAccountModal';
import { FeedbackSheet, LegalSheet } from '../../components/LegalAndFeedbackSheets';
import { PromoWebsiteView } from '../../components/screens/PromoWebsiteView';
import type { PrioritizeAppController } from '../../hooks/usePrioritizeApp';

interface WebsiteSurfaceProps {
  app: PrioritizeAppController;
}

export const WebsiteSurface: React.FC<WebsiteSurfaceProps> = ({ app }) => {
  return (
    <>
      <Toaster position="top-center" richColors duration={2400} />
      <PromoWebsiteView
        onOpenApp={app.openAppSurface}
        onOpenLegal={(tab) => app.setLegalSheet({ open: true, tab })}
        onOpenFeedback={() => app.setFeedbackOpen(true)}
        isSignedIn={Boolean(app.firebaseUser)}
        onOpenSignIn={() => app.setAuthModalOpen(true)}
      />

      <AuthAccountModal
        open={app.authModalOpen}
        onClose={() => app.setAuthModalOpen(false)}
        defaultMode="signin"
        title="Sign in to Prioritize"
        badgeText="Private account sync · Email, Google & Facebook"
        signingIn={app.authLoading}
        authError={app.authError}
        onGoogleAuth={async () => {
          await app.handleGoogleSignIn();
          app.openAppSurface();
        }}
        onFacebookAuth={async () => {
          await app.handleFacebookSignIn();
          app.openAppSurface();
        }}
        onEmailAuth={async (creds) => {
          await app.handleEmailSignInOrSignUp(creds);
          app.openAppSurface();
        }}
        onForgotPassword={app.handleSendPasswordReset}
      />

      <LegalSheet
        open={app.legalSheet.open}
        initialTab={app.legalSheet.tab}
        onClose={() => app.setLegalSheet((prev) => ({ ...prev, open: false }))}
      />

      <FeedbackSheet
        open={app.feedbackOpen}
        onClose={() => app.setFeedbackOpen(false)}
        currentScreen="website"
        onSubmitFeedback={app.handleSubmitFeedback}
      />
    </>
  );
};
