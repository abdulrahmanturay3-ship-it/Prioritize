# Prioritize 2.0 — Secret Manager & Least-Privilege IAM Guide

> **Operational Status Notice:** Secret Manager secrets and IAM bindings must be provisioned manually by a GCP administrator in your target project. Do not store real secret values in this repository, Cloud Build configs, or container images.

## 1. Required Secret Manager Secrets

Create each secret in **Google Cloud Secret Manager** in `<GCP_PROJECT_ID>` before deploying `infra/cloudrun-service.yaml` or `infra/cloudrun-migrate-job.yaml`:

| Secret Name | Mounted Env Var | Accessed By | Rotation Guidance |
| --- | --- | --- | --- |
| `prioritize-sql-password` | `SQL_PASSWORD` | Runtime SA only | Rotate quarterly; update Cloud SQL role password + new Secret Manager version + redeploy. |
| `prioritize-sql-admin-password` | `SQL_ADMIN_PASSWORD` | Migration Job SA only | Rotate quarterly; never grant access to Runtime SA. |
| `prioritize-gemini-api-key` | `GEMINI_API_KEY` | Runtime SA only | Optional if AI disabled; restrict key scopes in Google Cloud / AI Studio. |
| `prioritize-vapid-public-key` | `VAPID_PUBLIC_KEY` | Runtime SA only | Persistent; changing invalidates existing browser push subscriptions. |
| `prioritize-vapid-private-key` | `VAPID_PRIVATE_KEY` | Runtime SA only | Persistent; treat as high-sensitivity private key. |
| `prioritize-cron-secret` | `CRON_SECRET` | Runtime SA only | Generate >=32 random bytes; optional if OIDC-only scheduler auth is used. |
| `prioritize-stripe-secret-key` | `STRIPE_SECRET_KEY` | Runtime SA only | Optional if billing disabled; use restricted live key in production. |
| `prioritize-stripe-webhook-secret` | `STRIPE_WEBHOOK_SECRET` | Runtime SA only | Obtained from Stripe Dashboard webhook endpoint for `https://<CUSTOM_DOMAIN>/api/billing/webhook`. |

### Generating Persistent VAPID Keys (One-Time, Outside Version Control)
```bash
npx web-push generate-vapid-keys
```
Store the output directly into Secret Manager:
```bash
printf '%s' '<VAPID_PUBLIC_KEY>' | gcloud secrets create prioritize-vapid-public-key --data-file=- --project=<GCP_PROJECT_ID>
printf '%s' '<VAPID_PRIVATE_KEY>' | gcloud secrets create prioritize-vapid-private-key --data-file=- --project=<GCP_PROJECT_ID>
```

## 2. Dedicated Service Accounts & Least-Privilege IAM

Use **three separate service accounts** instead of the default Compute Engine service account:

### A. Cloud Run Runtime Service Account (`prioritize-runtime@<GCP_PROJECT_ID>.iam.gserviceaccount.com`)
- `roles/cloudsql.client` — Connect to Cloud SQL via Auth Proxy Unix socket.
- `roles/secretmanager.secretAccessor` — Granted **per-secret** ONLY on the 7 runtime secrets above (explicitly EXCLUDE `prioritize-sql-admin-password`).
- `roles/firebaseauth.admin` (or minimal custom role with `firebaseauth.users.get` and `firebaseauth.users.delete`) — Required for `adminAuth.verifyIdToken` and permanent account deletion (`DELETE /api/account`) using **Application Default Credentials (ADC)**.
- `roles/logging.logWriter` — Emit structured JSON logs to Cloud Logging.

### B. Database Migration Job Service Account (`prioritize-migrator@<GCP_PROJECT_ID>.iam.gserviceaccount.com`)
- `roles/cloudsql.client` — Connect to Cloud SQL via Auth Proxy Unix socket.
- `roles/secretmanager.secretAccessor` — Granted **per-secret** ONLY on `prioritize-sql-admin-password`.
- `roles/logging.logWriter` — Emit migration logs.
- **No access** to Firebase Auth, Stripe, Gemini, or VAPID secrets.

### C. Cloud Scheduler Invoker Service Account (`prioritize-scheduler@<GCP_PROJECT_ID>.iam.gserviceaccount.com`)
- `roles/run.invoker` — Only if the Cloud Run service is restricted (or used to mint OIDC identity tokens verified by `SCHEDULER_SERVICE_ACCOUNT_EMAIL`).
- **No access** to Cloud SQL or Secret Manager.

### D. CI/CD Build Service Account (`prioritize-builder@<GCP_PROJECT_ID>.iam.gserviceaccount.com`)
- `roles/artifactregistry.writer` — Push container images to Artifact Registry.
- `roles/logging.logWriter` — Write Cloud Build logs.
- If automating deploys, add `roles/run.developer` and `roles/iam.serviceAccountUser` scoped only to the Runtime and Migrator service accounts.

## 3. Firebase Admin Without JSON Key Files

`src/lib/firebase-admin.ts` initializes Firebase Admin using **Application Default Credentials (ADC)** (`initializeApp({ projectId })`) rather than static service account JSON key files:
- Set `FIREBASE_PROJECT_ID=<FIREBASE_PROJECT_ID>` in `infra/cloudrun-service.yaml`.
- On Cloud Run, Google automatically provides short-lived metadata server credentials for the attached Runtime Service Account.
- If the Firebase project differs from `<GCP_PROJECT_ID>`, grant the Runtime Service Account the required Firebase Auth role in `<FIREBASE_PROJECT_ID>` via IAM.
- **Never download, commit, or mount static service account JSON private keys.**

## 4. Per-Secret IAM Binding Example

```bash
for SECRET in \
  prioritize-sql-password \
  prioritize-gemini-api-key \
  prioritize-vapid-public-key \
  prioritize-vapid-private-key \
  prioritize-cron-secret \
  prioritize-stripe-secret-key \
  prioritize-stripe-webhook-secret; do
  gcloud secrets add-iam-policy-binding "$SECRET" \
    --project=<GCP_PROJECT_ID> \
    --member="serviceAccount:prioritize-runtime@<GCP_PROJECT_ID>.iam.gserviceaccount.com" \
    --role="roles/secretmanager.secretAccessor"
done

gcloud secrets add-iam-policy-binding prioritize-sql-admin-password \
  --project=<GCP_PROJECT_ID> \
  --member="serviceAccount:prioritize-migrator@<GCP_PROJECT_ID>.iam.gserviceaccount.com" \
  --role="roles/secretmanager.secretAccessor"
```
