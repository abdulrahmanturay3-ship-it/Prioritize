# Prioritize 2.0 — Production Observability & Incident Response Runbook

## 1. Structured Cloud Logging & Privacy Rules

`src/server/lifecycle.ts` (`logStructured`) emits single-line JSON entries formatted for **Google Cloud Logging** (`severity`, `event`, `timestamp`, plus structured operational fields).

### Logged Events
- **Lifecycle**: `server_started`, `server_startup_failed`, `server_shutdown_started`, `server_shutdown_complete`, `server_shutdown_timeout`, `server_shutdown_error`
- **Live Voice WebSocket**: `live_voice_connected`, `live_voice_disconnected`, `live_voice_socket_error`, `live_voice_upstream_error`, `live_voice_auth_failed`
- **Account Deletion**: `account_deletion` (hashed UID + outcome/code)
- **Migrations**: `migration_started`, `migration_complete`, `migration_failed`

### Privacy & Redaction Guarantee
Logs **never** record user task titles, notes, prompts, AI transcripts, audio bytes, passwords, Firebase ID tokens, Stripe secrets, VAPID private keys, or database credentials. User identifiers in operational telemetry are truncated SHA-256 hashes (`uidHash`).

## 2. Recommended Cloud Monitoring Alerts & Log-Based Metrics

Configure the following alerts manually in **Google Cloud Monitoring** after deploying:

| Signal | Query / Metric | Recommended Threshold | Severity |
| --- | --- | --- | --- |
| Uptime / Liveness | Cloud Monitoring Uptime Check on `GET https://<CUSTOM_DOMAIN>/healthz` | 2 consecutive failures from >=2 regions | Critical (Page) |
| Readiness / DB Health | Uptime Check or synthetic probe on `GET https://<CUSTOM_DOMAIN>/readyz` | Non-200 for >2 minutes | Critical (Page) |
| HTTP 5xx Spike | Cloud Run `request_count` where `response_code_class="5xx"` | >2% of traffic or >10 errors in 5m | High |
| Latency Degradation | Cloud Run `request_latencies` p95 | >2000ms for REST endpoints over 5m | Warning |
| Container Crashes / Startup Failure | Cloud Logging `jsonPayload.event="server_startup_failed"` | >=1 occurrence | Critical |
| AI Quota Fail-Closed (503) | Cloud Logging `"AI quota check failed (fail-closed)"` | >=3 occurrences in 5m | High |
| Cloud SQL Connections | `cloudsql.googleapis.com/database/postgresql/num_backends` | >80% of `max_connections` | High |
| Cloud SQL CPU / Disk | `cpu/utilization > 85%` or `disk/utilization > 80%` | Sustained 10m | Warning/High |
| Scheduler Dispatch Failure | Cloud Scheduler `attempt_count` with non-2xx status on `prioritize-dispatch-alarms` | >=3 consecutive failures | Warning |
| Stripe Webhook Failures | Cloud Run logs for `/api/billing/webhook` returning `400`/`500` | >=3 failures in 15m | High |

---

## 3. Incident Response Runbooks

### Runbook 1: Application Unavailable (5xx / Unreachable)
1. Check Cloud Monitoring Uptime and `GET https://<CUSTOM_DOMAIN>/healthz`.
2. Inspect Cloud Run revision status and recent logs (`severity>=ERROR` or `event="server_startup_failed"`):
   ```bash
   gcloud run services describe prioritize-web --region=<GCP_REGION> --project=<GCP_PROJECT_ID>
   ```
3. If a bad deployment caused startup failure (e.g., missing env var or secret version), immediately roll traffic back to the last known-good revision:
   ```bash
   gcloud run services update-traffic prioritize-web \
     --to-revisions=<PREVIOUS_HEALTHY_REVISION>=100 \
     --region=<GCP_REGION> --project=<GCP_PROJECT_ID>
   ```

### Runbook 2: PostgreSQL / Cloud SQL Failure (`/readyz` = 503)
1. Check Cloud SQL instance status (maintenance, failover, storage full, or stopped) in Cloud Console.
2. Verify `SQL_HOST` matches the Cloud SQL instance connection name attached to the Cloud Run service (`run.googleapis.com/cloudsql-instances`).
3. Verify the runtime service account still holds `roles/cloudsql.client` and `prioritize-sql-password` matches `prioritize_app` in PostgreSQL.
4. Note: AI endpoints fail closed (`503 AI_QUOTA_UNAVAILABLE`) during DB outages to prevent unmetered AI spend. Once DB recovers, `/readyz` automatically returns `200` and normal operation resumes.

### Runbook 3: Firebase Authentication Failure
1. Verify `FIREBASE_PROJECT_ID` in Cloud Run matches the Firebase project used by the frontend (`firebase-applet-config.json`).
2. Check if users see `auth/unauthorized-domain`: confirm `<CUSTOM_DOMAIN>` is listed in Firebase Console → Authentication → Authorized domains.
3. Check Cloud Logging for Admin SDK credential errors: verify the Runtime SA is attached to Cloud Run and has Firebase Auth permissions (ADC requires no JSON key file).
4. Check [Google Cloud / Firebase Status Dashboard](https://status.firebase.google.com/) for upstream identity outages.

### Runbook 4: Gemini API Failure or Quota Exhaustion
1. Distinguish user-level quota (`429 AI_QUOTA_EXCEEDED` — expected protection) from upstream Gemini failures (`502` on `/api/jarvis/command` or `/api/ai/search`, `live_voice_upstream_error` on `/api/live`).
2. Verify `GEMINI_API_KEY` secret validity and billing/quota status in Google Cloud / Gemini API console.
3. Confirm core task management (tasks, schedule, calendar, habits, routines) remains unaffected; AI failure degrades gracefully without breaking `/readyz`.
4. Notice that failed Gemini calls automatically release their pre-call token reservation (`reconcileAiTokenReservation(..., status: 'failed')`) so users are not charged tokens for provider errors.

### Runbook 5: Stripe Webhook Failure
1. Inspect Stripe Dashboard → Developers → Webhooks → Recent deliveries for HTTP status (`400` signature mismatch vs `500`/`503`).
2. If `400`: verify `prioritize-stripe-webhook-secret` in Secret Manager matches the active endpoint's signing secret (`whsec_...`) and that no proxy altered the raw request body before `/api/billing/webhook`.
3. If `503`: verify `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` are both mounted in Cloud Run.
4. After fixing, use Stripe's **"Resend"** button on failed webhook events (`handleStripeWebhookEvent` is idempotent on subscription state updates).

### Runbook 6: Live Voice WebSocket Disconnections
1. Inspect `live_voice_disconnected` logs for `closeCode`:
   - `1001`: Expected during Cloud Run rolling deploy or 900s request timeout — browser client automatically reconnects with backoff (`src/lib/liveVoiceClient.ts`).
   - `4001`: Expired/invalid Firebase ID token — check client token refresh.
   - `4403`: Free-tier user attempted Live Voice — expected server-side Pro enforcement.
   - `4429`: Concurrent session limit or daily quota reached — if stuck after an abrupt crash, stale `ai_live_sessions` leases auto-expire after `AI_LIVE_SESSION_TTL_MS` (default 15m).
2. Confirm `<CUSTOM_DOMAIN>` routes directly to Cloud Run / External HTTPS LB (never via Firebase Hosting rewrites).

### Runbook 7: Alarm Notification Dispatch Failure
1. Inspect Cloud Scheduler job `prioritize-dispatch-alarms` execution history.
2. If `401`: verify OIDC service account email/audience (`SCHEDULER_SERVICE_ACCOUNT_EMAIL`, `SCHEDULER_OIDC_AUDIENCE`) or `X-Cron-Secret` matches `prioritize-cron-secret`.
3. If `503`: verify `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` secrets are valid and mounted.
4. Expired browser push endpoints (`404`/`410` from push services) are automatically pruned from `push_subscriptions` by `createAutopilotDispatcher`.

### Runbook 8: Elevated HTTP 5xx Error Rates
1. Group Cloud Logging entries by `httpRequest.requestUrl` and `severity=ERROR` to isolate affected endpoint.
2. Check if the error correlates with a recent revision deploy, DB migration, or third-party outage (Gemini/Stripe/Firebase).
3. If correlated with a new revision, execute immediate traffic rollback (Runbook 10) while investigating offline.

### Runbook 9: PostgreSQL Connection Exhaustion
1. Check Cloud SQL active backends (`num_backends`) and Cloud Run active instance count.
2. Verify `maxScale × SQL_POOL_MAX` fits comfortably below Cloud SQL `max_connections` (template default: `4 × 5 = 20`).
3. Temporarily lower Cloud Run `maxScale` or `SQL_POOL_MAX` if traffic spiked unexpectedly, or scale up Cloud SQL instance tier / add connection pooling if sustained growth requires higher concurrency.
4. Check for long-running queries or leaked transactions in `pg_stat_activity`.

### Runbook 10: Service Recovery & Traffic Rollback
1. **Application Rollback (Zero-Downtime)**:
   ```bash
   gcloud run revisions list --service=prioritize-web --region=<GCP_REGION> --project=<GCP_PROJECT_ID>
   gcloud run services update-traffic prioritize-web \
     --to-revisions=<PREVIOUS_REVISION>=100 \
     --region=<GCP_REGION> --project=<GCP_PROJECT_ID>
   ```
   Because migrations follow additive-first design (`docs/deployment/database-and-migrations.md`), rolling back the application revision works cleanly without destructive schema downgrades.
2. **Database Recovery**: Follow `/docs/operations/backup-and-recovery.md` for Point-in-Time Recovery (PITR) or backup restoration.
