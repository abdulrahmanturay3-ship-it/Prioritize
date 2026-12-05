import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import http from 'http';
import express from 'express';
import {
  createHttpsAndCanonicalRedirectMiddleware,
  injectCanonicalHtmlMetadata,
  registerWebStandardRoutes,
  renderRobotsTxt,
  renderSecurityTxt,
  renderSitemapXml,
  sanitizeRedirectPath,
} from './webStandards.ts';
import {
  buildAllowedOrigins,
  createCorsMiddleware,
  createHelmetMiddleware,
  createPermissionsPolicyMiddleware,
} from './security.ts';
import { createHealthHandlers, isStaticAssetRequestPath } from './lifecycle.ts';
import { registerStoreLegalPages } from './storeLegalPages.ts';
import { verifyStandaloneDeployment } from './deploymentVerifier.ts';
import { validateRuntimeEnvironment } from './envConfig.ts';

describe('Phase 04 — HTTPS & Canonical Domain Redirects', () => {
  it('sanitizes redirect paths to prevent protocol-relative open redirects', () => {
    assert.equal(sanitizeRedirectPath('/calendar?date=2026-12-04'), '/calendar?date=2026-12-04');
    assert.equal(sanitizeRedirectPath('//evil.example/phish'), '/evil.example/phish');
    assert.equal(sanitizeRedirectPath('/\\evil.example/phish'), '/evil.example/phish');
    assert.equal(sanitizeRedirectPath('///triple'), '/triple');
    assert.equal(sanitizeRedirectPath(''), '/');
  });

  it('redirects HTTP and alternate hosts to canonical HTTPS APP_URL while bypassing probes, webhooks, loopback, and POSTs', async () => {
    const app = express();
    app.set('trust proxy', 1);
    app.use(
      createHttpsAndCanonicalRedirectMiddleware({
        isProduction: true,
        appUrl: 'https://app.prioritize.example',
        enforceHttps: true,
        canonicalHostRedirect: true,
      })
    );
    app.get('/healthz', (_req, res) => res.status(200).json({ status: 'ok' }));
    app.get('/readyz', (_req, res) => res.status(200).json({ status: 'ready' }));
    app.post('/api/billing/webhook', (_req, res) => res.status(200).json({ received: true }));
    app.post('/api/internal/dispatch-alarms', (_req, res) => res.status(401).json({ error: 'auth' }));
    app.get('*', (_req, res) => res.status(200).send('ok'));

    const server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = (server.address() as { port: number }).port;
    const base = `http://127.0.0.1:${port}`;

    try {
      // 1. HTTP forwarded proto on canonical host -> 301 to HTTPS
      const r1 = await fetch(`${base}/today?tab=home`, {
        redirect: 'manual',
        headers: {
          'X-Forwarded-Host': 'app.prioritize.example',
          'X-Forwarded-Proto': 'http',
        },
      });
      assert.equal(r1.status, 301);
      assert.equal(r1.headers.get('location'), 'https://app.prioritize.example/today?tab=home');

      // 2. Alternate host (www or raw run.app) -> 301 to canonical APP_URL
      const r2 = await fetch(`${base}/privacy`, {
        redirect: 'manual',
        headers: {
          'X-Forwarded-Host': 'prioritize-web-xyz.a.run.app',
          'X-Forwarded-Proto': 'https',
        },
      });
      assert.equal(r2.status, 301);
      assert.equal(r2.headers.get('location'), 'https://app.prioritize.example/privacy');

      // 3. Protocol-relative path cannot become open redirect
      const r3 = await fetch(`${base}//evil.com/steal`, {
        redirect: 'manual',
        headers: {
          'X-Forwarded-Host': 'www.prioritize.example',
          'X-Forwarded-Proto': 'http',
        },
      });
      assert.equal(r3.status, 301);
      assert.equal(r3.headers.get('location'), 'https://app.prioritize.example/evil.com/steal');

      // 4. Canonical HTTPS request passes straight through
      const r4 = await fetch(`${base}/`, {
        redirect: 'manual',
        headers: {
          'X-Forwarded-Host': 'app.prioritize.example',
          'X-Forwarded-Proto': 'https',
        },
      });
      assert.equal(r4.status, 200);

      // 5. Health probes and webhooks bypass redirect even over HTTP
      const r5 = await fetch(`${base}/healthz`, {
        redirect: 'manual',
        headers: {
          'X-Forwarded-Host': 'prioritize-web-xyz.a.run.app',
          'X-Forwarded-Proto': 'http',
        },
      });
      assert.equal(r5.status, 200);

      const r6 = await fetch(`${base}/api/billing/webhook`, {
        method: 'POST',
        redirect: 'manual',
        headers: {
          'X-Forwarded-Host': 'www.prioritize.example',
          'X-Forwarded-Proto': 'http',
        },
      });
      assert.equal(r6.status, 200);

      // 6. Loopback requests (local smoke checks) never redirect
      const r7 = await fetch(`${base}/`, { redirect: 'manual' });
      assert.equal(r7.status, 200);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});

describe('Phase 04 — Web Standards, Canonical Metadata & Production CSP', () => {
  it('renders valid robots.txt, sitemap.xml, security.txt, and canonical HTML metadata', () => {
    const origin = 'https://app.prioritize.example';

    const robots = renderRobotsTxt(origin);
    assert.ok(robots.includes('Disallow: /api/'));
    assert.ok(robots.includes(`Sitemap: ${origin}/sitemap.xml`));

    const sitemap = renderSitemapXml(origin);
    assert.ok(sitemap.includes(`<loc>${origin}/</loc>`));
    assert.ok(sitemap.includes(`<loc>${origin}/privacy</loc>`));
    assert.ok(sitemap.includes(`<loc>${origin}/terms</loc>`));
    assert.ok(sitemap.includes(`<loc>${origin}/delete-account</loc>`));

    const securityTxt = renderSecurityTxt(origin, 'security@prioritize.example');
    assert.ok(securityTxt.includes('Contact: mailto:security@prioritize.example'));
    assert.ok(securityTxt.includes(`Canonical: ${origin}/.well-known/security.txt`));
    assert.ok(securityTxt.includes('Expires: '));

    const sampleHtml = `<!doctype html><html><head><title>Prioritize</title><meta property="og:image" content="/pwa-512x512.png" /></head><body></body></html>`;
    const injected = injectCanonicalHtmlMetadata(sampleHtml, origin, '/upcoming');
    assert.ok(injected.includes(`<link rel="canonical" href="${origin}/upcoming" />`));
    assert.ok(injected.includes(`<meta property="og:url" content="${origin}/upcoming" />`));
    assert.ok(injected.includes(`<meta property="og:image" content="${origin}/pwa-512x512.png" />`));
    assert.ok(injected.includes(`<meta name="twitter:image" content="${origin}/pwa-512x512.png" />`));
  });

  it('parses ENFORCE_HTTPS and CANONICAL_HOST_REDIRECT cleanly in envConfig', () => {
    const config = validateRuntimeEnvironment({
      NODE_ENV: 'production',
      PORT: '8080',
      APP_URL: 'https://app.prioritize.example',
      ENFORCE_HTTPS: 'true',
      CANONICAL_HOST_REDIRECT: 'true',
      SECURITY_CONTACT_EMAIL: 'mailto:sec@prioritize.example',
      SQL_HOST: '/cloudsql/p:r:i',
      SQL_DB_NAME: 'prioritize',
      SQL_USER: 'app_user',
      SQL_PASSWORD: 'secret-password',
      FIREBASE_PROJECT_ID: 'proj-123',
    });
    assert.equal(config.enforceHttps, true);
    assert.equal(config.canonicalHostRedirect, true);
    assert.equal(config.securityContact, 'mailto:sec@prioritize.example');
  });

  it('disallows plaintext ws: in production CSP and passes the full standalone smoke verifier', async () => {
    const app = express();
    app.set('trust proxy', 1);

    const { healthz, readyz } = createHealthHandlers({
      checkDatabase: async () => true,
      isShuttingDown: () => false,
    });
    app.get('/healthz', healthz);
    app.get('/readyz', readyz);

    app.use(createHelmetMiddleware(true));
    app.use(createPermissionsPolicyMiddleware());
    app.use('/api', createCorsMiddleware(buildAllowedOrigins({
      NODE_ENV: 'production',
      APP_URL: 'https://app.prioritize.example',
    })));
    app.get('/api/health', (_req, res) => res.json({ ok: true }));
    app.post('/api/internal/dispatch-alarms', (_req, res) =>
      res.status(401).json({ error: 'Unauthorized' })
    );
    app.use('/api', (_req, res) => res.status(404).json({ error: 'API route not found' }));

    registerStoreLegalPages(app, { appUrl: 'https://app.prioritize.example' });
    registerWebStandardRoutes(app, {
      appUrl: 'https://app.prioritize.example',
      securityContact: 'mailto:security@prioritize.example',
    });

    app.get('/manifest.webmanifest', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.json({ name: 'Prioritize 2.0', display: 'standalone' });
    });

    const sampleSpaHtml = `<!doctype html><html><head><title>Prioritize 2.0</title><script type="application/ld+json">{"@type":"WebApplication"}</script></head><body><div id="root"></div></body></html>`;
    app.get('*', (req, res) => {
      if (isStaticAssetRequestPath(req.path)) {
        return res.status(404).json({ error: 'Asset not found' });
      }
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      return res.send(injectCanonicalHtmlMetadata(sampleSpaHtml, 'https://app.prioritize.example', req.path));
    });

    const server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = (server.address() as { port: number }).port;
    const base = `http://127.0.0.1:${port}`;

    try {
      // Verify production CSP blocks plaintext ws: and permits wss:
      const rootRes = await fetch(`${base}/`);
      const csp = rootRes.headers.get('content-security-policy') || '';
      assert.ok(csp.includes('wss:'), 'Production CSP must allow wss:');
      assert.equal(/\bws:/.test(csp), false, 'Production CSP must NOT allow plaintext ws:');
      assert.ok(
        (rootRes.headers.get('strict-transport-security') || '').includes('max-age=31536000'),
        'Production HSTS header must be set'
      );

      // Run the full Phase 04 standalone deployment smoke verifier end-to-end
      const report = await verifyStandaloneDeployment({
        baseUrl: base,
        requireDatabaseReady: true,
      });
      const failed = report.checks.filter((c) => !c.ok);
      assert.equal(
        report.passed,
        true,
        `Expected all standalone deployment checks to pass; failed: ${JSON.stringify(failed)}`
      );
      assert.ok(report.checks.length >= 13);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
