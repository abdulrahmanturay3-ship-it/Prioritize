export interface DeploymentCheckResult {
  name: string;
  ok: boolean;
  required: boolean;
  statusCode?: number;
  detail: string;
}

export interface DeploymentVerificationReport {
  baseUrl: string;
  isHttpsTarget: boolean;
  passed: boolean;
  checks: DeploymentCheckResult[];
}

export interface VerifyDeploymentOptions {
  baseUrl: string;
  /** Set to false when verifying a production server running without a live DB connection */
  requireDatabaseReady?: boolean;
  fetchImpl?: typeof fetch;
}

/**
 * Runs a non-destructive standalone web deployment smoke verification suite against a
 * running Prioritize 2.0 origin (local production build or live HTTPS custom domain).
 */
export async function verifyStandaloneDeployment(
  options: VerifyDeploymentOptions
): Promise<DeploymentVerificationReport> {
  const fetchFn = options.fetchImpl ?? fetch;
  const requireDatabaseReady = options.requireDatabaseReady ?? true;

  let parsedBase: URL;
  try {
    parsedBase = new URL(options.baseUrl);
  } catch {
    throw new Error(`Invalid target URL: ${options.baseUrl}`);
  }
  if (parsedBase.protocol !== 'https:' && parsedBase.protocol !== 'http:') {
    throw new Error('Target URL must use https:// or http://.');
  }

  const baseUrl = parsedBase.origin;
  const isHttpsTarget = parsedBase.protocol === 'https:';
  const checks: DeploymentCheckResult[] = [];

  const runCheck = async (
    name: string,
    required: boolean,
    fn: () => Promise<{ ok: boolean; statusCode?: number; detail: string }>
  ) => {
    try {
      const outcome = await fn();
      checks.push({ name, required, ...outcome });
    } catch (err) {
      checks.push({
        name,
        required,
        ok: false,
        detail: err instanceof Error ? err.message : 'Request failed',
      });
    }
  };

  // 1. Liveness probe
  await runCheck('GET /healthz returns 200 with Cache-Control: no-store', true, async () => {
    const res = await fetchFn(`${baseUrl}/healthz`, { redirect: 'manual' });
    const cache = res.headers.get('cache-control') || '';
    const json = (await res.json().catch(() => null)) as { status?: string } | null;
    const ok = res.status === 200 && cache.includes('no-store') && json?.status === 'ok';
    return {
      ok,
      statusCode: res.status,
      detail: ok ? 'status=ok, cache=no-store' : `status=${res.status}, cache="${cache}"`,
    };
  });

  // 2. Readiness probe
  await runCheck('GET /readyz database readiness check', requireDatabaseReady, async () => {
    const res = await fetchFn(`${baseUrl}/readyz`, { redirect: 'manual' });
    const json = (await res.json().catch(() => null)) as {
      status?: string;
      checks?: { database?: string };
    } | null;
    const ok = res.status === 200 && json?.status === 'ready' && json?.checks?.database === 'ok';
    return {
      ok,
      statusCode: res.status,
      detail: ok
        ? 'database=ok'
        : `status=${res.status}, database=${json?.checks?.database ?? 'unknown'}`,
    };
  });

  // 3. Root SPA HTML, cache headers, security headers, and canonical metadata
  await runCheck(
    'GET / serves SPA HTML with security headers, CSP, and canonical link',
    true,
    async () => {
      const res = await fetchFn(`${baseUrl}/`, { redirect: 'manual' });
      const html = await res.text();
      const cache = res.headers.get('cache-control') || '';
      const csp = res.headers.get('content-security-policy') || '';
      const nosniff = res.headers.get('x-content-type-options') || '';
      const hsts = res.headers.get('strict-transport-security') || '';
      const hasCanonical = /<link\s+rel="canonical"\s+href="https?:\/\/[^"]+"/i.test(html);
      const hasJsonLd = html.includes('application/ld+json');
      const hstsOk = !isHttpsTarget || hsts.includes('max-age=');
      const ok =
        res.status === 200 &&
        cache.includes('no-store') &&
        csp.includes("default-src 'self'") &&
        nosniff.toLowerCase() === 'nosniff' &&
        hstsOk &&
        hasCanonical &&
        hasJsonLd;
      return {
        ok,
        statusCode: res.status,
        detail: ok
          ? `CSP+nosniff+canonical+JSON-LD verified${hsts ? ' + HSTS' : ''}`
          : `status=${res.status}, cache="${cache}", csp=${Boolean(csp)}, nosniff="${nosniff}", hsts=${Boolean(hsts)}, canonical=${hasCanonical}, jsonLd=${hasJsonLd}`,
      };
    }
  );

  // 4. PWA Web App Manifest
  await runCheck('GET /manifest.webmanifest returns valid PWA JSON with no-cache', true, async () => {
    const res = await fetchFn(`${baseUrl}/manifest.webmanifest`, { redirect: 'manual' });
    const cache = res.headers.get('cache-control') || '';
    const json = (await res.json().catch(() => null)) as { name?: string; display?: string } | null;
    const ok =
      res.status === 200 &&
      cache.includes('no-cache') &&
      Boolean(json?.name) &&
      json?.display === 'standalone';
    return {
      ok,
      statusCode: res.status,
      detail: ok ? `name="${json?.name}", display="${json?.display}"` : `status=${res.status}, cache="${cache}"`,
    };
  });

  // 5. robots.txt, sitemap.xml, and /.well-known/security.txt
  await runCheck('GET /robots.txt declares Sitemap and protects /api/', true, async () => {
    const res = await fetchFn(`${baseUrl}/robots.txt`, { redirect: 'manual' });
    const text = await res.text();
    const ok =
      res.status === 200 &&
      text.includes('Disallow: /api/') &&
      /Sitemap:\s+https?:\/\/.+\/sitemap\.xml/i.test(text);
    return { ok, statusCode: res.status, detail: ok ? 'robots.txt valid' : `status=${res.status}` };
  });

  await runCheck('GET /sitemap.xml returns valid XML urlset', true, async () => {
    const res = await fetchFn(`${baseUrl}/sitemap.xml`, { redirect: 'manual' });
    const text = await res.text();
    const contentType = res.headers.get('content-type') || '';
    const ok =
      res.status === 200 &&
      contentType.includes('xml') &&
      text.includes('<urlset') &&
      text.includes('/privacy');
    return { ok, statusCode: res.status, detail: ok ? 'sitemap.xml valid' : `status=${res.status}` };
  });

  await runCheck('GET /.well-known/security.txt returns RFC 9116 policy', true, async () => {
    const res = await fetchFn(`${baseUrl}/.well-known/security.txt`, { redirect: 'manual' });
    const text = await res.text();
    const ok =
      res.status === 200 &&
      text.includes('Contact:') &&
      text.includes('Expires:') &&
      text.includes('Canonical:');
    return { ok, statusCode: res.status, detail: ok ? 'security.txt valid' : `status=${res.status}` };
  });

  // 6. Store-compliant legal pages
  for (const legalPath of ['/privacy', '/terms', '/delete-account']) {
    await runCheck(`GET ${legalPath} returns 200 HTML with canonical tag`, true, async () => {
      const res = await fetchFn(`${baseUrl}${legalPath}`, { redirect: 'manual' });
      const html = await res.text();
      const ok = res.status === 200 && html.includes('rel="canonical"');
      return { ok, statusCode: res.status, detail: ok ? '200 HTML + canonical' : `status=${res.status}` };
    });
  }

  // 7. Missing static asset returns JSON 404 (not SPA HTML)
  await runCheck('GET /assets/nonexistent-smoke.js returns 404 JSON', true, async () => {
    const res = await fetchFn(`${baseUrl}/assets/nonexistent-smoke.js`, { redirect: 'manual' });
    const ct = res.headers.get('content-type') || '';
    const ok = res.status === 404 && ct.includes('application/json');
    return { ok, statusCode: res.status, detail: ok ? '404 JSON' : `status=${res.status}, ct="${ct}"` };
  });

  // 8. Unknown API route returns JSON 404
  await runCheck('GET /api/nonexistent-smoke returns 404 JSON', true, async () => {
    const res = await fetchFn(`${baseUrl}/api/nonexistent-smoke`, { redirect: 'manual' });
    const ct = res.headers.get('content-type') || '';
    const ok = res.status === 404 && ct.includes('application/json');
    return { ok, statusCode: res.status, detail: ok ? '404 JSON' : `status=${res.status}, ct="${ct}"` };
  });

  // 9. Internal alarm scheduler rejects unauthenticated requests
  await runCheck('POST /api/internal/dispatch-alarms rejects unauthenticated caller', true, async () => {
    const res = await fetchFn(`${baseUrl}/api/internal/dispatch-alarms`, {
      method: 'POST',
      redirect: 'manual',
    });
    const ok = res.status === 401 || res.status === 503;
    return {
      ok,
      statusCode: res.status,
      detail: ok ? `rejected cleanly (${res.status})` : `unexpected status=${res.status}`,
    };
  });

  // 10. Untrusted cross-origin request rejected by CORS allowlist
  await runCheck('Untrusted CORS Origin header rejected with 403', true, async () => {
    const res = await fetchFn(`${baseUrl}/api/health`, {
      headers: { Origin: 'https://untrusted-origin.example.invalid' },
      redirect: 'manual',
    });
    const ok = res.status === 403;
    return {
      ok,
      statusCode: res.status,
      detail: ok ? 'blocked with 403' : `unexpected status=${res.status}`,
    };
  });

  const passed = checks.every((c) => !c.required || c.ok);
  return { baseUrl, isHttpsTarget, passed, checks };
}
