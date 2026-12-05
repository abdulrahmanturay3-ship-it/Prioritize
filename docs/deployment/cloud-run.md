# Prioritize 2.0 — Cloud Run Deployment Guide

> **Operational Status Notice:** This guide documents the production container, Cloud Run service specification, Cloud Build pipeline, and Cloud Scheduler trigger templates created in this repository. No Google Cloud resources, DNS records, or live deployments have been provisioned automatically. Replace all `<PLACEHOLDER>` values before running commands.

## 1. Architecture Overview

Prioritize 2.0 runs as a single full-stack container on **Google Cloud Run** serving:
- **React 19 SPA + PWA assets** built by Vite (`dist/`) with hashed immutable `/assets/*` caching and non-cached `index.html`, `sw.js`, `registerSW.js`, and `manifest.webmanifest`.
- **Express 4 REST API** (`/api/*`) bundled into `dist-server/server.mjs` targeting Node 22 ESM, returning `Cache-Control: no-store, private`.
- **Live Voice WebSocket server** (`/api/live`) attached to the same HTTP server (`ws`), authenticated with Firebase ID tokens and PostgreSQL-backed Pro entitlement + concurrency/quota enforcement.
- **Liveness and Readiness probes**: `GET /healthz` and `GET /readyz`.
- **Cloud SQL PostgreSQL** accessed via Cloud SQL Auth Proxy Unix socket (`/cloudsql/<GCP_PROJECT_ID>:<GCP_REGION>:<CLOUD_SQL_INSTANCE>`).
- **External Cloud Scheduler** calling `POST /api/internal/dispatch-alarms` every minute (the in-process timer is disabled in production).

## 2. Container Image & Node.js Runtime Choice

- **Dockerfile**: `/Dockerfile` (multi-stage build).
- **Runtime base image**: `node:22-bookworm-slim` (non-root `USER node`, `PORT=8080`, `NODE_ENV=production`).
- **Node.js LTS rationale**: Node 20 reached End-of-Life on April 30, 2026 and is not used. Node 22 is Maintenance LTS (supported through April 30, 2027) and matches the verified container runtime (`v22.23.5`), `@types/node@^22.14.0`, and `esbuild --target=node22`. When upgrading to Node 24 LTS in a future maintenance cycle, update `Dockerfile`, `package.json` (`build:server`), and `@types/node` together and re-run the full verification suite.
- **Dependency installation**: Uses `bun install --frozen-lockfile` (copied from `oven/bun:1-slim` during build stages only) to honor `bun.lock` and security `overrides`.
- **Runtime footprint**: Final `runtime` stage contains only production `node_modules`, `dist/`, `dist-server/server.mjs`, `firebase-applet-config.json`, and `package.json` (no TypeScript source, tests, `.env`, or dev build tools).
- **Migration image target**: `docker build --target migrator` produces an image containing `scripts/run-migrations.ts`, `drizzle/`, and `src/db/` for the Cloud Run Migration Job (`infra/cloudrun-migrate-job.yaml`).

## 3. Cloud Run Sizing, Connection Pool & WebSocket Budget

Configured in `/infra/cloudrun-service.yaml`:

| Parameter | Value | Rationale |
| --- | --- | --- |
| Port | `8080` (`PORT` env var) | Standard Cloud Run HTTP/1.1 + WebSocket port |
| CPU / Memory | `1 vCPU` / `1 GiB` | Supports Express, Vite static serving, WebSocket audio relay, and Stripe/Gemini SDKs |
| Min / Max Instances | `0` (or `1` for zero cold start) / `4` | Caps concurrent PostgreSQL connections safely |
| Container Concurrency | `40` | Balances REST throughput and WebSocket memory |
| `SQL_POOL_MAX` | `5` | `4 max instances × 5 pool connections = 20` max runtime connections (well under typical Cloud SQL limits, leaving headroom for migrations & admin connections) |
| Request Timeout | `900s` (15 minutes) | Prevents premature Cloud Run termination of active `/api/live` WebSocket voice sessions (max Cloud Run WebSocket timeout is up to 3600s; 900s balances session length and rolling deploy drain time) |
| `SHUTDOWN_TIMEOUT_MS` | `8000` | Fits cleanly inside Cloud Run's 10-second `SIGTERM` grace period |

### WebSocket Lifecycle & Client Reconnection
- On `SIGTERM` (deploy or scale-down), `createGracefulShutdownController` flips `/healthz` and `/readyz` to `503`, closes open `/api/live` sockets with standard close code `1001` ("Server shutting down") so PostgreSQL `ai_live_sessions` rows are released immediately, drains in-flight HTTP requests, and closes the PostgreSQL pool cleanly.
- On the browser client (`src/lib/liveVoiceClient.ts` + `src/domain/liveVoiceReconnect.ts`), transient disconnects (`1001`, `1006`, `1012`) trigger bounded exponential backoff reconnection (up to 3 attempts, 1s → 2s → 4s) using a fresh Firebase ID token when `tokenProvider` is supplied. Non-retryable closes (`1000`, `1008`, `4001`, `4403`, `4429`) and user-initiated disconnects never auto-retry.

## 4. Health Probes

- **Startup / Liveness Probe (`GET /healthz`)**:
  - Returns `200 OK` (`{ status: "ok", service: "prioritize-2.0", uptimeSeconds }`) when the Node process is alive and not shutting down.
  - Returns `503 Service Unavailable` once graceful shutdown begins.
  - Does not query PostgreSQL or external APIs so transient DB blips do not cause restart loops.
- **Readiness Probe (`GET /readyz`)**:
  - Executes a bounded `SELECT 1` against PostgreSQL (`checkDatabaseReadiness`, 2500ms timeout).
  - Returns `200 OK` when PostgreSQL is reachable and server is not draining.
  - Returns `503 Service Unavailable` when PostgreSQL is unreachable or server is shutting down.
  - Optional third-party integrations (Gemini, Stripe) never fail `/readyz`.

## 5. Build & Deploy Workflow (Manual Operator Steps)

1. **Create Artifact Registry repository (one-time)**:
   ```bash
   gcloud artifacts repositories create prioritize \
     --repository-format=docker \
     --location=<GCP_REGION> \
     --project=<GCP_PROJECT_ID>
   ```
2. **Build and push both runtime and migrator images via Cloud Build**:
   ```bash
   gcloud builds submit \
     --config=infra/cloudbuild.yaml \
     --project=<GCP_PROJECT_ID> \
     --substitutions=_REGION=<GCP_REGION>,_AR_REPO=prioritize,_SERVICE_NAME=prioritize-web,_IMAGE_TAG=<RELEASE_TAG>
   ```
   > Note: `infra/cloudbuild.yaml` builds both the `runner` image and the `migrator` image using `_IMAGE_TAG` (defaulting to `manual` if omitted). Always pass a commit SHA or semantic release tag in production.
3. **Run controlled database migrations BEFORE deploying new application revision**:
   - Substitute placeholders in `infra/cloudrun-migrate-job.yaml` and run:
   ```bash
   gcloud run jobs replace infra/cloudrun-migrate-job.yaml --region=<GCP_REGION> --project=<GCP_PROJECT_ID>
   gcloud run jobs execute prioritize-db-migrate --region=<GCP_REGION> --project=<GCP_PROJECT_ID> --wait
   ```
4. **Deploy the Cloud Run service**:
   - Substitute placeholders in `infra/cloudrun-service.yaml` and run:
   ```bash
   gcloud run services replace infra/cloudrun-service.yaml --region=<GCP_REGION> --project=<GCP_PROJECT_ID>
   ```
   - Ensure public web access (`roles/run.invoker` for `allUsers`) is configured only after verifying secrets, auth, and domain settings.

## 6. External Alarm Notification Scheduler (Cloud Scheduler)

In production, `shouldRunInProcessScheduler()` always returns `false`. Alarm dispatch is triggered externally via `POST https://<CUSTOM_DOMAIN>/api/internal/dispatch-alarms`.

Supported authentication modes in `src/server/pushScheduler.ts`:
1. **Recommended — Cloud Scheduler OIDC Bearer Token**:
   - Set `SCHEDULER_OIDC_AUDIENCE=https://<CUSTOM_DOMAIN>/api/internal/dispatch-alarms`
   - Set `SCHEDULER_SERVICE_ACCOUNT_EMAIL=<SCHEDULER_SA_EMAIL>`
   - Configure Cloud Scheduler job with `--oidc-service-account-email=<SCHEDULER_SA_EMAIL>` and `--oidc-token-audience=https://<CUSTOM_DOMAIN>/api/internal/dispatch-alarms`.
   - Verified server-side using `google-auth-library` (`OAuth2Client.verifyIdToken`).
2. **Shared Secret Header (`X-Cron-Secret`)**:
   - Store a >=32-byte random secret in Secret Manager (`prioritize-cron-secret`), mounted as `CRON_SECRET`.
   - Pass header `X-Cron-Secret: <secret>` from Cloud Scheduler (verified with constant-time `crypto.timingSafeEqual`).
3. Both may be configured simultaneously for defense-in-depth or secret rotation; at least one is mandatory in production or the server refuses to start.

Example Cloud Scheduler creation command (OIDC mode):
```bash
gcloud scheduler jobs create http prioritize-dispatch-alarms \
  --project=<GCP_PROJECT_ID> \
  --location=<GCP_REGION> \
  --schedule="* * * * *" \
  --uri="https://<CUSTOM_DOMAIN>/api/internal/dispatch-alarms" \
  --http-method=POST \
  --oidc-service-account-email="<SCHEDULER_SA_EMAIL>" \
  --oidc-token-audience="https://<CUSTOM_DOMAIN>/api/internal/dispatch-alarms" \
  --attempt-deadline=30s
```

## 7. Pre-Release Smoke Verification Checklist

Before deploying, validate your production environment contract without exposing secrets:
```bash
npm run deploy:check-env
```

After deploying to staging or production, run the automated live HTTPS & domain smoke check:
```bash
npm run deploy:verify -- https://<CUSTOM_DOMAIN>
```

It automatically verifies:
- [ ] `GET https://<CUSTOM_DOMAIN>/healthz` returns `200` with `Cache-Control: no-store`
- [ ] `GET https://<CUSTOM_DOMAIN>/readyz` returns `200` with `database: "ok"`
- [ ] `GET https://<CUSTOM_DOMAIN>/` loads SPA HTML with `Cache-Control: no-cache, no-store, must-revalidate`, HSTS, CSP, `X-Content-Type-Options: nosniff`, canonical link, and JSON-LD
- [ ] `GET https://<CUSTOM_DOMAIN>/manifest.webmanifest` returns valid standalone PWA manifest with `no-cache`
- [ ] `GET https://<CUSTOM_DOMAIN>/robots.txt`, `/sitemap.xml`, `/.well-known/security.txt`, `/privacy`, `/terms`, `/delete-account` return `200`
- [ ] `GET https://<CUSTOM_DOMAIN>/assets/nonexistent-smoke.js` returns `404` JSON (not `index.html`)
- [ ] `POST https://<CUSTOM_DOMAIN>/api/internal/dispatch-alarms` without credentials returns `401` (or `503` if scheduler auth not configured)
- [ ] Cross-origin request from an untrusted `Origin` header is rejected with `403`

Additionally verify manually in a real browser:
- [ ] Firebase Google Sign-In works on `https://<CUSTOM_DOMAIN>`
- [ ] Live Voice WebSocket (`/api/live`) connects over `wss://<CUSTOM_DOMAIN>/api/live` for a Pro account and rejects Free accounts with close code `4403`
