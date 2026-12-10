export type AppSurface = 'website' | 'app' | 'founder_monitor';

export const OFFICIAL_APP_EMAIL = 'useprioritize@gmail.com' as const;
export const DEFAULT_FOUNDER_EMAILS = [
  'abdulrahmanturay3@gmail.com',
  OFFICIAL_APP_EMAIL,
] as const;

export interface RouteResolutionInput {
  pathname: string;
  search?: string;
  isStandalonePwa?: boolean;
}

export function normalizePathname(pathname: string): string {
  const cleaned = (pathname || '/').trim().replace(/\/+$/, '');
  return cleaned === '' ? '/' : cleaned.toLowerCase();
}

/**
 * Resolves which top-level surface should render for a URL:
 * - `/` (and legacy `/promo`, `/website`) -> Public promotional website
 * - `/app` (or app deep-link query params `?autostart=1`, `?tab=`, `?action=`, `?billing=`, or installed PWA launch) -> Prioritize planner app
 * - `/founder` or `/admin/launch` (or `?launch=1`) -> Founder-only Launch & Brand Monitor
 */
export function resolveAppSurface(input: RouteResolutionInput): AppSurface {
  const normalizedPath = normalizePathname(input.pathname);
  const params = new URLSearchParams(input.search || '');

  if (
    normalizedPath === '/founder' ||
    normalizedPath === '/admin/launch' ||
    params.get('launch') === '1'
  ) {
    return 'founder_monitor';
  }

  if (
    normalizedPath === '/app' ||
    normalizedPath.startsWith('/app/') ||
    params.get('autostart') === '1' ||
    Boolean(params.get('tab')) ||
    Boolean(params.get('action')) ||
    Boolean(params.get('billing'))
  ) {
    return 'app';
  }

  if (normalizedPath === '/promo' || normalizedPath === '/website') {
    return 'website';
  }

  if (input.isStandalonePwa) {
    return 'app';
  }

  return 'website';
}

export function isFounderEmail(
  email: string | null | undefined,
  extraAllowed?: string[]
): boolean {
  if (!email) return false;
  const normalized = email.trim().toLowerCase();
  if (!normalized) return false;
  const allowed = new Set<string>(
    [...DEFAULT_FOUNDER_EMAILS, ...(extraAllowed ?? [])]
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean)
  );
  return allowed.has(normalized);
}

export function parseFounderEmailsEnv(raw: string | undefined): string[] {
  if (!raw) return [...DEFAULT_FOUNDER_EMAILS];
  const parsed = raw
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return parsed.length > 0 ? parsed : [...DEFAULT_FOUNDER_EMAILS];
}
