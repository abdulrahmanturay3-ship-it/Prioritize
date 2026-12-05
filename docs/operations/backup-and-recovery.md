# Prioritize 2.0 — Database Backup, PITR & Disaster Recovery Policy

> **Operational Status Notice:** Automated backups, Point-in-Time Recovery (PITR), and Cloud SQL retention settings are managed at the Cloud SQL instance level in Google Cloud and have **NOT** been automatically inspected or modified by this repository. A GCP administrator MUST verify and enable these settings on the production Cloud SQL instance before public launch.

## 1. Target Recovery Objectives

| Metric | Production Target | Mechanism |
| --- | --- | --- |
| **RPO (Recovery Point Objective)** | <= 5 minutes | Cloud SQL continuous WAL archiving (Point-in-Time Recovery) |
| **RTO (Recovery Time Objective)** | <= 30 minutes | Cloud SQL PITR clone + Cloud Run `SQL_HOST` cutover |
| **Automated Daily Backup Retention** | >= 30 daily backups | Cloud SQL Automated Backups |
| **Transaction Log (PITR) Retention** | 7 days (minimum) | Cloud SQL Point-in-Time Recovery |

## 2. Required Cloud SQL Backup & PITR Configuration (Manual Setup)

Inspect the production Cloud SQL instance first:
```bash
gcloud sql instances describe <CLOUD_SQL_INSTANCE> \
  --project=<GCP_PROJECT_ID> \
  --format="yaml(settings.backupConfiguration,settings.deletionProtectionEnabled,settings.availabilityType)"
```

Enable automated backups, PITR, deletion protection, and transaction log retention:
```bash
gcloud sql instances patch <CLOUD_SQL_INSTANCE> \
  --project=<GCP_PROJECT_ID> \
  --backup-start-time=03:00 \
  --retained-backups-count=30 \
  --enable-point-in-time-recovery \
  --retained-transaction-log-days=7 \
  --deletion-protection
```

For production multi-zone resilience, also evaluate enabling Regional High Availability (`--availability-type=REGIONAL`) according to budget and uptime SLA.

## 3. Pre-Migration Backup Policy

Before executing any schema migration (`gcloud run jobs execute prioritize-db-migrate`):
1. Trigger an **on-demand Cloud SQL backup** tagged with the release version:
   ```bash
   gcloud sql backups create \
     --instance=<CLOUD_SQL_INSTANCE> \
     --project=<GCP_PROJECT_ID> \
     --description="pre-migration-<RELEASE_TAG>"
   ```
2. Wait for the backup status to report `SUCCESSFUL` before running the migration job.

## 4. Restore & Point-in-Time Recovery (PITR) Procedure

**Never overwrite a live corrupted instance blindly.** Prefer cloning to a new recovery instance first so you can verify data integrity before cutting over:

1. **Identify exact recovery timestamp** (UTC ISO-8601, just prior to accidental deletion/corruption):
   ```bash
   gcloud sql instances clone <CLOUD_SQL_INSTANCE> <CLOUD_SQL_INSTANCE>-recovery \
     --point-in-time='<YYYY-MM-DDTHH:MM:SSZ>' \
     --project=<GCP_PROJECT_ID>
   ```
   *(Or restore from a specific daily backup ID using `gcloud sql backups restore` into a target recovery instance.)*
2. **Verify recovered data integrity**:
   - Confirm row counts on `users`, `tasks`, `schedule_blocks`, `routines`, `habits`, and `ai_usage_daily` against expected metrics.
   - Verify `prioritize_app` and `prioritize_migrator` roles and grants exist on the recovered instance.
3. **Cut over application traffic**:
   - Update `run.googleapis.com/cloudsql-instances` and `SQL_HOST` in Cloud Run to point to `<CLOUD_SQL_INSTANCE>-recovery`.
   - Deploy the updated revision and verify `GET /readyz` returns `200` and user sign-in/workspace loads succeed.
4. **Post-incident retention**: Retain the original instance briefly (read-only/stopped) for forensics, then delete once incident review closes.

## 5. Migration Rollback Strategy

- **Preferred (Forward-Fix / Additive Migrations)**: All migrations in `/drizzle/` are written to be strictly additive (`CREATE TABLE IF NOT EXISTS`, nullable new columns, new indexes). If a newly deployed application revision fails, roll back **Cloud Run traffic** to the previous revision while keeping the additive schema intact.
- **If a migration causes data corruption**: Pause writes (scale Cloud Run to maintenance / previous revision) and execute the PITR clone procedure above to the timestamp immediately preceding the migration job.

## 6. Data-Loss Prevention Controls

- **Cloud SQL Deletion Protection** enabled (`--deletion-protection`).
- **Least-Privilege Runtime Role**: `SQL_USER` (`prioritize_app`) has DML-only privileges and cannot execute `DROP TABLE`, `TRUNCATE` via schema ownership, or `ALTER TABLE`.
- **Separate Migration Role**: `SQL_ADMIN_USER` credentials are stored in a dedicated Secret Manager secret accessible only to the Migration Job SA.
- **No Startup Migrations**: `server.ts` never runs DDL or `drizzle-kit push` at runtime.
- **Account Deletion Safeguards**: `DELETE /api/account` requires a verified Firebase ID token with recent `auth_time` (`ACCOUNT_DELETE_MAX_AUTH_AGE_SECONDS`, default 300s) and cancels Stripe subscriptions before cascading deletion.

## 7. Scheduled Recovery Drills & Backup Verification

- **Monthly**: Verify automated daily backups are completing without error (`gcloud sql backups list --instance=<CLOUD_SQL_INSTANCE>`).
- **Quarterly**: Perform a non-production restore drill by cloning the latest backup into a temporary staging instance, running `GET /readyz` + read-only sanity queries against it, recording actual RTO, and deleting the temporary test instance afterward.

## 8. Operational Access Controls

- Restrict `roles/cloudsql.admin` and `roles/secretmanager.admin` to a minimal set of named GCP administrators protected by MFA (2SV).
- Enable **Cloud Audit Logs** (Admin Read + Data Access) for Cloud SQL and Secret Manager so every backup, restore, and secret access is auditable.
