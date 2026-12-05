# Prioritize 2.0 — Environment Variables Reference

All server-side secrets must be stored in **Google Cloud Secret Manager** and injected into Cloud Run at runtime. Never commit `.env` files, private keys, or credentials to source control. See `/.env.example` for the baseline template.

## 1. Runtime Validation Rules

At startup, `src/server/envConfig.ts` (`validateRuntimeEnvironment`) and `src/server/pushScheduler.ts` (`initializeVapidConfig`) validate configuration before binding the HTTP port:
- **Fail-fast in production** if required core variables (`APP_URL` with `https://`, `SQL_*`, `VAPID_PUBLIC_KEY` + `VAPID_PRIVATE_KEY`, and at least one scheduler auth method) are missing or malformed.
- **Graceful degradation for optional integrations**: omitting `GEMINI_API_KEY` or `STRIPE_SECRET_KEY` logs a structured warning and causes only those specific routes to return `503` without crashing the core task-management app.
- **Zero secret leakage**: validation errors and startup logs never print passwords, private keys, API keys, or tokens.

## 2. Core Application Runtime Variables

| Variable | Scope | Prod Required | Default | Description |
| --- | --- | --- | --- | --- |
| `NODE_ENV` | Server | Yes (`production`) | `development` | Enables production security enforcement, static `dist/` serving, and disables dev-only fallbacks. |
| `PORT` | Server | Yes (Cloud Run sets `8080`) | `3000` | HTTP/WebSocket listening port (`1`–`65535`). |
| `APP_URL` | Server | **Yes (`https://`)** | — | Canonical public origin (e.g. `https://<CUSTOM_DOMAIN>`). Used for CORS, WebSocket origin checks, and Stripe redirect URLs. |
| `CORS_ALLOWED_ORIGINS` | Server | Recommended | Derived from `APP_URL` | Comma-separated explicit origin allowlist. Wildcard `*` is rejected at startup. |
| `FIREBASE_PROJECT_ID` | Server | Recommended | `firebase-applet-config.json` | Firebase project ID for Firebase Admin SDK using Application Default Credentials (ADC). |
| `SHUTDOWN_TIMEOUT_MS` | Server | No | `8000` | Graceful shutdown drain timeout in ms (`1000`–`9500`; must stay below Cloud Run's 10s `SIGTERM` limit). |

## 3. PostgreSQL Runtime Variables (Least-Privilege App Role)

Used by `src/db/index.ts` (`resolveDatabaseConnectionConfig(..., { role: 'runtime' })`). Never assign superuser or DDL privileges to this role in production.

| Variable | Scope | Prod Required | Default | Description |
| --- | --- | --- | --- | --- |
| `SQL_HOST` | Server | **Yes** | — | Cloud SQL Unix socket directory (`/cloudsql/<GCP_PROJECT_ID>:<GCP_REGION>:<CLOUD_SQL_INSTANCE>`) or TCP host. |
| `SQL_PORT` | Server | TCP only | `5432` | TCP port (ignored when `SQL_HOST` starts with `/`). |
| `SQL_DB_NAME` | Server | **Yes** | — | Target PostgreSQL database name. |
| `SQL_USER` | Server | **Yes** | — | Least-privilege runtime DB user (DML only). |
| `SQL_PASSWORD` | Secret | **Yes** | — | Runtime DB password (mount from Secret Manager). |
| `SQL_SSL_MODE` | Server | Remote TCP only | `require` (remote TCP) | `require` or `disable` (localhost dev only). Remote TCP enforces TLS by default. |
| `SQL_SSL_REJECT_UNAUTHORIZED` | Server | No | `true` | Set `false` only if using a managed self-signed certificate without a CA bundle. |
| `SQL_POOL_MAX` | Server | Recommended (`5`) | `10` | Max `pg.Pool` connections per container instance. Keep `maxScale × SQL_POOL_MAX` well below Cloud SQL `max_connections`. |
| `SQL_POOL_IDLE_TIMEOUT_MS` | Server | No | `30000` | Idle client timeout before releasing connection. |
| `SQL_CONNECT_TIMEOUT_MS` | Server | No | `5000` | Connection establishment timeout. |

## 4. PostgreSQL Migration Variables (Elevated Migration Role Only)

Used **exclusively** by `scripts/run-migrations.ts` (`npm run db:migrate`) and `src/db/drizzle.config.ts` inside the Cloud Run Migration Job (`infra/cloudrun-migrate-job.yaml`). **Never mount these into the runtime Cloud Run service.**

| Variable | Scope | Required (Migration Job) | Description |
| --- | --- | --- | --- |
| `SQL_ADMIN_USER` | Migration Job | **Yes** | Schema-owner / DDL-capable PostgreSQL user. |
| `SQL_ADMIN_PASSWORD` | Secret (Migration Job) | **Yes** | Password for `SQL_ADMIN_USER` (separate Secret Manager secret). |

## 5. Gemini AI & Quota Controls

| Variable | Scope | Prod Required | Default | Description |
| --- | --- | --- | --- | --- |
| `GEMINI_API_KEY` | Secret | Optional (required for AI) | — | Gemini API key (server-side only; never exposed to browser). |
| `AI_DAILY_REQUEST_LIMIT_JARVIS` | Server | No | `40` | Daily Jarvis command requests per Pro user (UTC day). |
| `AI_DAILY_REQUEST_LIMIT_SEARCH` | Server | No | `20` | Daily grounded search requests per Pro user (UTC day). |
| `AI_DAILY_REQUEST_LIMIT_LIVE` | Server | No | `10` | Daily Live Voice sessions per Pro user (UTC day). |
| `AI_DAILY_TOKEN_LIMIT` | Server | No | `250000` | Combined daily token budget (committed + active reservations) per user across all AI features. |
| `AI_MAX_CONCURRENT_LIVE_SESSIONS` | Server | No | `1` | Max simultaneous `/api/live` WebSocket connections per user (enforced transactionally in PostgreSQL). |
| `AI_LIVE_SESSION_TTL_MS` | Server | No | `900000` (15m) | Lease TTL for active Live Voice sessions (refreshed by heartbeat). |
| `AI_TOKEN_RESERVATION_TTL_MS` | Server | No | `300000` (5m) | Expiration TTL for un-reconciled token reservations on crash. |
| `AI_MAX_OUTPUT_TOKENS_JARVIS` | Server | No | `1200` | Provider-side `maxOutputTokens` cap for `/api/jarvis/command`. |
| `AI_MAX_OUTPUT_TOKENS_SEARCH` | Server | No | `1200` | Provider-side `maxOutputTokens` cap for `/api/ai/search`. |
| `AI_LIVE_INITIAL_TOKEN_RESERVATION` | Server | No | `6000` | Initial conservative token reservation when opening a Live Voice session. |

## 6. Web Push (VAPID) & External Scheduler

| Variable | Scope | Prod Required | Default | Description |
| --- | --- | --- | --- | --- |
| `VAPID_PUBLIC_KEY` | Server / Secret | **Yes** | Dev ephemeral only | Persistent URL-safe base64 VAPID public key. Generate once via `npx web-push generate-vapid-keys`. |
| `VAPID_PRIVATE_KEY` | Secret | **Yes** | Dev ephemeral only | Persistent VAPID private key (Secret Manager). |
| `VAPID_SUBJECT` | Server | Recommended | `mailto:reminders@prioritize.day` | Contact `mailto:` or `https:` URI for Web Push providers. |
| `CRON_SECRET` | Secret | Yes (unless OIDC set) | — | Shared secret (`>= 16` chars) verified via constant-time comparison on `X-Cron-Secret`. |
| `SCHEDULER_OIDC_AUDIENCE` | Server | Yes (if using OIDC) | — | Expected OIDC `aud` claim (`https://<CUSTOM_DOMAIN>/api/internal/dispatch-alarms`). |
| `SCHEDULER_SERVICE_ACCOUNT_EMAIL` | Server | Recommended with OIDC | — | Expected verified Cloud Scheduler service account email (`email` + `email_verified` claims). |
| `ENABLE_DEV_IN_PROCESS_SCHEDULER` | Server | **Ignored in prod** | `false` | Local development opt-in for 1-minute in-process timer. Never runs when `NODE_ENV=production`. |

## 7. Stripe Billing & Account Security

| Variable | Scope | Prod Required | Default | Description |
| --- | --- | --- | --- | --- |
| `STRIPE_SECRET_KEY` | Secret | Optional (required for billing) | — | Stripe secret API key (`sk_live_...` in prod). |
| `STRIPE_WEBHOOK_SECRET` | Secret | Required if Stripe enabled | — | Stripe webhook signing secret (`whsec_...`) for `/api/billing/webhook`. |
| `STRIPE_PRO_MONTHLY_PRICE_ID` | Server | Required if Stripe enabled | — | Stripe Price ID for Prioritize Pro Monthly. |
| `STRIPE_PRO_ANNUAL_PRICE_ID` | Server | Required if Stripe enabled | — | Stripe Price ID for Prioritize Pro Annual. |
| `ACCOUNT_DELETE_MAX_AUTH_AGE_SECONDS` | Server | No | `300` | Maximum Firebase `auth_time` age (seconds) permitted for `DELETE /api/account`. |
| `ALLOW_DEV_PRO_PREVIEW` | Server | **Ignored in prod** | `false` | Local dev-only Pro toggle. Hard-disabled when `NODE_ENV=production`. |

## 8. Client-Side Public Configuration

- Firebase Web SDK public client configuration (`apiKey`, `authDomain`, `projectId`, `appId`) is loaded from `firebase-applet-config.json` (which contains only public Firebase Web App identifiers — never private keys or service accounts).
- No server secrets (`GEMINI_API_KEY`, `STRIPE_SECRET_KEY`, `SQL_PASSWORD`, `VAPID_PRIVATE_KEY`, `CRON_SECRET`) are ever prefixed with `VITE_` or exposed to the frontend bundle.
