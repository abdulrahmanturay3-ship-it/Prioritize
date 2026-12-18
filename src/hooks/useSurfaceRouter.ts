import { useCallback, useEffect, useState } from 'react';
import { resolveAppSurface, type AppSurface } from '../domain/appRoutes';

/**
 * Detects whether the app is currently running as an installed standalone PWA.
 */
export function detectStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (window.navigator as { standalone?: boolean }).standalone === true
  );
}

/**
 * Manages client-side surface routing between the marketing website (`/`),
 * the workspace app (`/app`), and the dev-only founder monitor (`/founder`).
 */
export function useSurfaceRouter() {
  const [activeSurface, setActiveSurface] = useState<AppSurface>(() => {
    if (typeof window === 'undefined') return 'app';
    return resolveAppSurface({
      pathname: window.location.pathname,
      search: window.location.search,
      isStandalonePwa: detectStandalonePwa(),
    });
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onPopState = () => {
      setActiveSurface(
        resolveAppSurface({
          pathname: window.location.pathname,
          search: window.location.search,
          isStandalonePwa: detectStandalonePwa(),
        })
      );
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const openPromoWebsite = useCallback(() => {
    setActiveSurface('website');
    if (typeof window !== 'undefined') {
      if (window.location.pathname !== '/') {
        window.history.pushState(null, '', '/');
      }
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    }
  }, []);

  const openAppSurface = useCallback((query?: unknown) => {
    setActiveSurface('app');
    if (typeof window !== 'undefined') {
      const cleanQuery =
        typeof query === 'string' && query.trim().length > 0
          ? query.startsWith('?')
            ? query.trim()
            : `?${query.trim()}`
          : '';
      const targetUrl = `/app${cleanQuery}`;
      if (!window.location.pathname.startsWith('/app') || cleanQuery.length > 0) {
        window.history.pushState(null, '', targetUrl);
      }
    }
  }, []);

  return {
    activeSurface,
    setActiveSurface,
    openPromoWebsite,
    openAppSurface,
  };
}
