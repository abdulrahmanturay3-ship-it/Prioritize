import type express from 'express';

const SAFE_HOST_PATTERN = /^[a-z0-9.-]+(?::\d{1,5})?$/i;

const REDIRECT_BYPASS_PREFIXES = [
  '/healthz',
  '/readyz',
  '/api/billing/webhook',
  '/api/internal/dispatch-alarms',
];

function isLoopbackHost(host: string): boolean {
  const bare = host.split(':')[0]?.toLowerCase() ?? '';
  return bare === 'localhost' || bare === '127.0.0.1' || bare === '::1' || bare === '[::1]';
}

export function extractValidatedHost(req: express.Request): string | null {
  const raw = (req.header('x-forwarded-host') || req.header('host') || '')
    .split(',')[0]
    ?.trim();
  if (!raw || !SAFE_HOST_PATTERN.test(raw)) {
    return null;
  }
  return raw.toLowerCase();
}

export function resolveCanonicalOrigin(
  appUrl: string | null | undefined,
  req?: express.Request
): string {
  if (appUrl) {
    try {
      const parsed = new URL(appUrl);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.origin;
      }
    } catch {
      // Fall through to validated request host
    }
  }

  if (req) {
    const host = extractValidatedHost(req);
    if (host) {
      const rawProto = (req.header('x-forwarded-proto') || req.protocol || 'https')
        .split(',')[0]
        ?.trim()
        .toLowerCase();
      const proto = rawProto === 'http' && isLoopbackHost(host) ? 'http' : 'https';
      return `${proto}://${host}`;
    }
  }

  return 'https://prioritize.day';
}

/**
 * Normalizes a request path before issuing a 301 redirect so protocol-relative paths
 * like `//evil.com` or `/\evil.com` can never become open redirects.
 */
export function sanitizeRedirectPath(originalUrl: string | undefined): string {
  if (!originalUrl) return '/';
  // Strip CR/LF and control characters
  const clean = originalUrl.replace(/[\r\n\t\0]/g, '');
  // Collapse leading slashes/backslashes to a single leading `/`
  const normalized = '/' + clean.replace(/^[/\\]+/, '');
  return normalized || '/';
}

export interface HttpsCanonicalRedirectOptions {
  isProduction: boolean;
  appUrl: string | null;
  enforceHttps: boolean;
  canonicalHostRedirect: boolean;
}

/**
 * Production HTTPS & Canonical Custom-Domain Redirect Middleware:
 * - Never redirects health probes (`/healthz`, `/readyz`), webhooks, internal scheduler routes,
 *   loopback hosts, or non-GET/HEAD requests.
 * - Redirects `X-Forwarded-Proto: http` GET/HEAD requests to HTTPS (301).
 * - Optionally redirects alternate hosts (e.g. `www.` or raw `*.run.app`) to `APP_URL` when
 *   `CANONICAL_HOST_REDIRECT=true` and `APP_URL` is configured.
 */
export function createHttpsAndCanonicalRedirectMiddleware(
  options: HttpsCanonicalRedirectOptions
): express.RequestHandler {
  let canonicalUrl: URL | null = null;
  if (options.appUrl) {
    try {
      canonicalUrl = new URL(options.appUrl);
    } catch {
      canonicalUrl = null;
    }
  }

  return (req, res, next) => {
    if (!options.isProduction) {
      return next();
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') {
      return next();
    }

    if (REDIRECT_BYPASS_PREFIXES.some((prefix) => req.path === prefix || req.path.startsWith(`${prefix}/`))) {
      return next();
    }

    const requestHost = extractValidatedHost(req);
    if (!requestHost || isLoopbackHost(requestHost)) {
      return next();
    }

    const forwardedProto = (req.header('x-forwarded-proto') || '')
      .split(',')[0]
      ?.trim()
      .toLowerCase();

    const needsHttpsUpgrade = options.enforceHttps && forwardedProto === 'http';
    const needsCanonicalHost =
      options.canonicalHostRedirect &&
      canonicalUrl !== null &&
      requestHost !== canonicalUrl.host.toLowerCase();

    if (!needsHttpsUpgrade && !needsCanonicalHost) {
      return next();
    }

    const safePath = sanitizeRedirectPath(req.originalUrl);
    const targetOrigin = canonicalUrl ? canonicalUrl.origin : `https://${requestHost}`;
    res.setHeader('Cache-Control', 'no-store');
    return res.redirect(301, `${targetOrigin}${safePath}`);
  };
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function renderRobotsTxt(origin: string): string {
  return [
    'User-agent: *',
    'Allow: /',
    'Allow: /privacy',
    'Allow: /terms',
    'Allow: /delete-account',
    'Disallow: /api/',
    'Disallow: /founder',
    'Disallow: /admin/',
    'Disallow: /healthz',
    'Disallow: /readyz',
    '',
    `Sitemap: ${origin}/sitemap.xml`,
    '',
  ].join('\n');
}

export function renderSitemapXml(origin: string): string {
  const routes: Array<{ path: string; changefreq: string; priority: string }> = [
    { path: '/', changefreq: 'weekly', priority: '1.0' },
    { path: '/app', changefreq: 'weekly', priority: '0.9' },
    { path: '/privacy', changefreq: 'monthly', priority: '0.4' },
    { path: '/terms', changefreq: 'monthly', priority: '0.4' },
    { path: '/delete-account', changefreq: 'monthly', priority: '0.3' },
  ];

  const urls = routes
    .map(
      (route) =>
        `  <url>\n    <loc>${escapeXml(`${origin}${route.path}`)}</loc>\n    <changefreq>${route.changefreq}</changefreq>\n    <priority>${route.priority}</priority>\n  </url>`
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

export function renderSecurityTxt(origin: string, contactUri: string): string {
  const normalizedContact =
    contactUri.startsWith('mailto:') || contactUri.startsWith('https://')
      ? contactUri
      : `mailto:${contactUri}`;
  // RFC 9116 requires an ISO-8601 Expires field; default to ~180 days from runtime render
  const expires = new Date(Date.now() + 180 * 24 * 60 * 60 * 1000).toISOString();

  return [
    `Contact: ${normalizedContact}`,
    `Canonical: ${origin}/.well-known/security.txt`,
    `Policy: ${origin}/privacy`,
    'Preferred-Languages: en',
    `Expires: ${expires}`,
    '',
  ].join('\n');
}

/**
 * Injects domain-accurate canonical, og:url, og:image, and twitter:image tags into the built
 * SPA HTML when serving on a standalone domain.
 */
export function injectCanonicalHtmlMetadata(
  html: string,
  origin: string,
  pathname: string = '/'
): string {
  const cleanPath = sanitizeRedirectPath(pathname).split('?')[0] || '/';
  const canonicalHref = escapeHtmlAttr(`${origin}${cleanPath}`);
  const socialImageHref = escapeHtmlAttr(`${origin}/og-preview.jpg`);

  const tags = [
    `    <link rel="canonical" href="${canonicalHref}" />`,
    `    <meta property="og:url" content="${canonicalHref}" />`,
    `    <meta property="og:image" content="${socialImageHref}" />`,
    `    <meta name="twitter:image" content="${socialImageHref}" />`,
  ].join('\n');

  // Remove any static relative og:image/twitter:image placeholders before injecting absolute URLs
  const stripped = html
    .replace(/\s*<link\s+rel="canonical"[^>]*\/?>/gi, '')
    .replace(/\s*<meta\s+property="og:url"[^>]*\/?>/gi, '')
    .replace(/\s*<meta\s+property="og:image"[^>]*\/?>/gi, '')
    .replace(/\s*<meta\s+name="twitter:image"[^>]*\/?>/gi, '');

  if (stripped.includes('</head>')) {
    return stripped.replace('</head>', `${tags}\n  </head>`);
  }
  return stripped;
}

export function registerWebStandardRoutes(
  app: express.Express,
  options: { appUrl: string | null; securityContact?: string | null }
): void {
  const contact =
    options.securityContact?.trim() ||
    process.env.SECURITY_CONTACT_EMAIL?.trim() ||
    process.env.VAPID_SUBJECT?.trim() ||
    'mailto:useprioritize@gmail.com';

  app.get('/robots.txt', (req, res) => {
    const origin = resolveCanonicalOrigin(options.appUrl, req);
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(renderRobotsTxt(origin));
  });

  app.get('/sitemap.xml', (req, res) => {
    const origin = resolveCanonicalOrigin(options.appUrl, req);
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(renderSitemapXml(origin));
  });

  app.get('/.well-known/security.txt', (req, res) => {
    const origin = resolveCanonicalOrigin(options.appUrl, req);
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(renderSecurityTxt(origin, contact));
  });
}
