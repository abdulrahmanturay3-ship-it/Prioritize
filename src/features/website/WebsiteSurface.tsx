import React, { Suspense, lazy } from 'react';
import { Toaster } from 'sonner';
import { AppLoadingState } from '../../components/AppLoadingState';
import { LegalSheet } from '../../components/LegalAndFeedbackSheets';
import type { PrioritizeAppController } from '../../hooks/usePrioritizeApp';

const PromoWebsiteView = lazy(() =>
  import('../../components/screens/PromoWebsiteView').then((m) => ({
    default: m.PromoWebsiteView,
  }))
);

interface WebsiteSurfaceProps {
  app: PrioritizeAppController;
}

export const WebsiteSurface: React.FC<WebsiteSurfaceProps> = ({ app }) => {
  return (
    <>
      <Toaster position="top-center" richColors duration={2400} />
      <Suspense fallback={<AppLoadingState mode="workspace" />}>
        <PromoWebsiteView
          onOpenApp={app.openAppSurface}
          onOpenLegal={(tab) => app.setLegalSheet({ open: true, tab })}
          isSignedIn={Boolean(app.firebaseUser)}
          userDisplayName={
            app.workspace?.user.displayName || app.firebaseUser?.displayName || undefined
          }
          onSignInGoogle={() => {
            app.openAppSurface();
            void app.handleGoogleSignIn();
          }}
        />
      </Suspense>
      <LegalSheet
        open={app.legalSheet.open}
        initialTab={app.legalSheet.tab}
        onClose={() => app.setLegalSheet((prev) => ({ ...prev, open: false }))}
      />
    </>
  );
};
