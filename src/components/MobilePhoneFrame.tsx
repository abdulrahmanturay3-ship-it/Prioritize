import React, { createContext, useContext, useMemo, useState } from 'react';

interface PhonePortalContextValue {
  overlayContainer: HTMLDivElement | null;
  scrollContainer: HTMLDivElement | null;
  isDesktopMode: boolean;
}

const PhonePortalContext = createContext<PhonePortalContextValue>({
  overlayContainer: null,
  scrollContainer: null,
  isDesktopMode: true,
});

export function usePhonePortalContainer(): HTMLDivElement | null {
  return useContext(PhonePortalContext).overlayContainer;
}

export function usePhoneScrollContainer(): HTMLDivElement | null {
  return useContext(PhonePortalContext).scrollContainer;
}

export function useIsDesktopMode(): boolean {
  return useContext(PhonePortalContext).isDesktopMode;
}

interface MobilePhoneFrameProps {
  children: React.ReactNode;
  statusBarTheme?: 'light' | 'dark';
  overlayStatusBar?: boolean;
  viewMode?: 'desktop' | 'phone';
  onExitPhonePreview?: () => void;
}

/**
 * Clean full-bleed responsive app viewport and modal portal provider.
 * Renders edge-to-edge on Android, iOS, and Desktop Web with zero prototype bezels.
 */
export const MobilePhoneFrame: React.FC<MobilePhoneFrameProps> = ({ children }) => {
  const [overlayContainer, setOverlayContainer] = useState<HTMLDivElement | null>(null);
  const [scrollContainer, setScrollContainer] = useState<HTMLDivElement | null>(null);

  const portalContextValue = useMemo<PhonePortalContextValue>(
    () => ({ overlayContainer, scrollContainer, isDesktopMode: true }),
    [overlayContainer, scrollContainer]
  );

  return (
    <PhonePortalContext.Provider value={portalContextValue}>
      <div className="h-dvh w-full bg-[#F7F6FF] relative overflow-hidden flex flex-col isolate">
        <div
          ref={setScrollContainer}
          className="relative flex-1 min-h-0 flex flex-col overflow-hidden"
        >
          {children}
        </div>
        <div
          ref={setOverlayContainer}
          className="pointer-events-none fixed inset-0 z-50 overflow-hidden"
        />
      </div>
    </PhonePortalContext.Provider>
  );
};
