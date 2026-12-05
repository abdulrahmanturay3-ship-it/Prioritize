# Prioritize 2.0 — Custom Domain, HTTPS & Auth Origins Guide

> **Operational Status Notice:** No DNS records, TLS certificates, or Firebase Auth domain entries have been created or modified automatically. Replace `<CUSTOM_DOMAIN>`, `<GCP_PROJECT_ID>`, and `<GCP_REGION>` with your production values during rollout.

## 1. Recommended Custom Domain Topology

Because Prioritize 2.0 serves both the React SPA, Express REST API (`/api/*`), and **persistent WebSockets (`/api/live`)** from the same Cloud Run service:

- **Recommended (Option A — Global External Application Load Balancer + Serverless NEG → Cloud Run)**:
  - Supports managed SSL certificates, Cloud Armor WAF/rate-limiting, HTTP→HTTPS 301 redirect, HTTP/2 & HTTP/1.1 WebSocket upgrades (`wss://<CUSTOM_DOMAIN>/api/live`), and custom response headers across any region.
- **Alternative (Option B — Cloud Run Managed Domain Mapping)**:
  - Simpler DNS setup (`gcloud beta run domain-mappings create --service=prioritize-web --domain=<CUSTOM_DOMAIN> --region=<GCP_REGION>`) where supported by region; automatically provisions managed TLS certificates and supports WebSockets natively.
- **Why NOT Firebase Hosting Rewrites for `/api/live`**:
  - Firebase Hosting rewrites to Cloud Run do **not** support persistent WebSockets and impose strict request timeouts. Keep `<CUSTOM_DOMAIN>` pointed directly to Cloud Run (or External HTTPS Load Balancer → Cloud Run) so REST, SPA, PWA, and `/api/live` WebSockets share one origin cleanly.

## 2. Application Origin, CORS & Security Header Alignment

Once `<CUSTOM_DOMAIN>` is chosen, configure these environment variables in `infra/cloudrun-service.yaml`:

```yaml
APP_URL: "https://<CUSTOM_DOMAIN>"
CORS_ALLOWED_ORIGINS: "https://<CUSTOM_DOMAIN>"
ENFORCE_HTTPS: "true"
# Set to "true" once <CUSTOM_DOMAIN> DNS & managed TLS certificate are ACTIVE
CANONICAL_HOST_REDIRECT: "true"
SECURITY_CONTACT_EMAIL: "mailto:security@<APP_ROOT_DOMAIN>"
```

How the server enforces origin, HTTPS, and canonical domain security:
- `src/server/envConfig.ts` rejects non-HTTPS `APP_URL` and wildcard `*` CORS entries in production.
- `src/server/webStandards.ts` redirects `X-Forwarded-Proto: http` GET/HEAD requests to HTTPS (`301`) when `ENFORCE_HTTPS=true` and optionally redirects alternate hostnames (e.g. `www.` or raw `*.run.app`) to `APP_URL` when `CANONICAL_HOST_REDIRECT=true`, while safely bypassing `/healthz`, `/readyz`, Stripe webhooks, and Cloud Scheduler endpoints.
- `src/server/webStandards.ts` dynamically serves `/robots.txt`, `/sitemap.xml`, `/.well-known/security.txt`, and injects canonical `<link rel="canonical">` and OpenGraph URLs into production HTML using `APP_URL`.
- `server.ts` configures `app.set('trust proxy', 1)` so Express reads `X-Forwarded-Proto` and client IP accurately behind Cloud Run's load balancer.
- `helmet` sends `Strict-Transport-Security: max-age=31536000; includeSubDomains` and a restrictive Content Security Policy (allowing `wss:` and disallowing plaintext `ws:`) in production.
- Both REST CORS (`cors`) and Live Voice WebSocket upgrades (`verifyClient` in `src/server/aiRoutes.ts`) validate the `Origin` header strictly against the allowed origin set.
- Future Capacitor Android/iOS origins (`capacitor://localhost`, `https://localhost`) can be appended to `CORS_ALLOWED_ORIGINS` during future mobile phases without changing server code.

## 3. Firebase Authentication Authorized Domains

Google Sign-In and Firebase Authentication will reject sign-in attempts from an unconfigured domain (`auth/unauthorized-domain`). Before launch:
1. Open **Firebase Console → Authentication → Settings → Authorized domains**.
2. Add `<CUSTOM_DOMAIN>` (and your staging subdomain if applicable, e.g. `staging.<CUSTOM_DOMAIN>`).
3. Verify the OAuth consent screen and authorized JavaScript origins / redirect URIs in **Google Cloud Console → APIs & Services → Credentials** include `https://<CUSTOM_DOMAIN>` if using custom OAuth settings.

## 4. Stripe Webhook & Redirect Alignment (When Billing Is Enabled)

1. In **Stripe Dashboard → Developers → Webhooks**, create a live endpoint pointing to:
   - `https://<CUSTOM_DOMAIN>/api/billing/webhook`
2. Subscribe to the events handled by `src/server/billingRoutes.ts`:
   - `checkout.session.completed`
   - `customer.subscription.created`
   - `customer.subscription.updated`
   - `customer.subscription.deleted`
   - `invoice.payment_failed`
   - `invoice.paid`
3. Store the resulting signing secret (`whsec_...`) in Secret Manager as `prioritize-stripe-webhook-secret`.
4. Checkout success/cancel redirects automatically use `APP_URL` (`https://<CUSTOM_DOMAIN>`).

## 5. DNS & TLS Verification Checklist

1. **Create DNS records** at your registrar/DNS provider:
   - For External Load Balancer: `A` (and `AAAA` if IPv6 enabled) pointing `<CUSTOM_DOMAIN>` to the reserved static global IP.
   - For Cloud Run Domain Mapping: `CNAME` (`ghs.googlehosted.com.`) for subdomains or `A`/`AAAA` records shown by `gcloud beta run domain-mappings describe`.
2. **Verify certificate status** is `ACTIVE` before switching user traffic and setting `CANONICAL_HOST_REDIRECT="true"`.
3. **Run the automated live domain & HTTPS smoke verifier**:
   ```bash
   npm run deploy:verify -- https://<CUSTOM_DOMAIN>
   ```
4. **Verify HTTP→HTTPS redirect**:
   ```bash
   curl -I http://<CUSTOM_DOMAIN>/
   ```
5. **Verify PWA Manifest & Service Worker headers**:
   - `GET https://<CUSTOM_DOMAIN>/manifest.webmanifest` → `200`, `Cache-Control: no-cache, no-store, must-revalidate`
   - `GET https://<CUSTOM_DOMAIN>/sw.js` → `200`, `Cache-Control: no-cache, no-store, must-revalidate`
   - Confirm Workbox `navigateFallbackDenylist` excludes `/api/*`, `/healthz`, `/readyz`, `/robots.txt`, `/sitemap.xml`, and `/.well-known/*` (`vite.config.ts`).
