# Prioritize 2.0 — Database & Controlled Migrations Guide

## 1. PostgreSQL Architecture

Prioritize 2.0 persists all user data, tasks, schedule blocks, routines, habits, billing state, push subscriptions, and AI quota ledgers in **Cloud SQL for PostgreSQL** via `pg` + **Drizzle ORM** (`src/db/schema.ts`, `src/db/index.ts`).

### Connection Transport
- **Production on Cloud Run (Recommended)**: Unix domain socket via the Cloud Run Cloud SQL integration:
  - `SQL_HOST=/cloudsql/<GCP_PROJECT_ID>:<GCP_REGION>:<CLOUD_SQL_INSTANCE>`
  - Cloud Run mounts the Cloud SQL Auth Proxy automatically when `run.googleapis.com/cloudsql-instances` is set in `infra/cloudrun-service.yaml`. Traffic is encrypted by the Auth Proxy tunnel.
- **Direct TCP (Staging / Private VPC / Non-proxy runners)**:
  - `src/db/index.ts` automatically enforces TLS (`ssl: { rejectUnauthorized: true }`) for any non-localhost TCP host.
  - Plaintext TCP (`SQL_SSL_MODE=disable`) is permitted only for local development (`localhost` / `127.0.0.1`).

## 2. Separation of Runtime vs. Migration Credentials

Never run the application server with a schema-owner or superuser PostgreSQL role.

| Role | Env Vars | Privileges | Used By |
| --- | --- | --- | --- |
| **Runtime Application Role** (`prioritize_app`) | `SQL_USER`, `SQL_PASSWORD` | `CONNECT`, `USAGE` on `public`, `SELECT, INSERT, UPDATE, DELETE` on application tables, `USAGE, SELECT` on sequences | Cloud Run Web Service (`server.ts`) |
| **Migration Admin Role** (`prioritize_migrator`) | `SQL_ADMIN_USER`, `SQL_ADMIN_PASSWORD` | Schema owner / `CREATE`, `ALTER`, `INDEX`, `REFERENCES` + Drizzle `__drizzle_migrations` tracking table | Cloud Run Migration Job (`scripts/run-migrations.ts` / `npm run db:migrate`) |

Example least-privilege SQL grant setup (run manually by DBA during initial Cloud SQL provisioning):
```sql
CREATE ROLE prioritize_app LOGIN PASSWORD '<STRONG_GENERATED_PASSWORD>';
GRANT CONNECT ON DATABASE prioritize TO prioritize_app;
GRANT USAGE ON SCHEMA public TO prioritize_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO prioritize_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO prioritize_app;
ALTER DEFAULT PRIVILEGES FOR ROLE prioritize_migrator IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO prioritize_app;
ALTER DEFAULT PRIVILEGES FOR ROLE prioritize_migrator IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO prioritize_app;
```

## 3. Connection Pool Sizing

`src/db/index.ts` reads `SQL_POOL_MAX`, `SQL_POOL_IDLE_TIMEOUT_MS`, and `SQL_CONNECT_TIMEOUT_MS`.
- **Formula**: `(Cloud Run maxScale × SQL_POOL_MAX) + Migration Job (1) + Operational Headroom (10) < Cloud SQL max_connections`.
- **Default Cloud Run template (`infra/cloudrun-service.yaml`)**: `maxScale: 4` × `SQL_POOL_MAX: 5` = **20 max runtime connections** (safe even on small `db-f1-micro` / `db-custom-1-3840` instances).
- Always re-verify `max_connections` in Cloud SQL before raising `maxScale` or `SQL_POOL_MAX`.

## 4. Controlled Drizzle Migration Workflow

**Strict Rule:** Migrations NEVER run inside `server.ts` on application startup.

### Files
- Schema definition: `/src/db/schema.ts`
- Drizzle Kit config: `/src/db/drizzle.config.ts` (uses `resolveDatabaseConnectionConfig(..., { role: 'migration' })`)
- Versioned additive SQL migrations: `/drizzle/*.sql` and `/drizzle/meta/_journal.json`
- Standalone migration runner: `/scripts/run-migrations.ts` (`npm run db:migrate`)
- Cloud Run Job template: `/infra/cloudrun-migrate-job.yaml`

### Safe Migration Rules
1. **Additive-first changes**: Prefer `CREATE TABLE IF NOT EXISTS`, `ADD COLUMN`, `CREATE INDEX IF NOT EXISTS`, and guarded constraint blocks so an existing revision can continue running during rollout.
2. **Never use destructive auto-push in production**: Do not run `drizzle-kit push` against production databases. Always author, review, and commit explicit SQL migrations under `/drizzle/`.
3. **Pre-migration backup**: Confirm a recent automated Cloud SQL backup exists (or trigger an on-demand backup) before applying schema changes.
4. **Execute before traffic cutover**:
   ```bash
   # 1. Execute the Cloud Run Migration Job with the newly built migrator image
   gcloud run jobs execute prioritize-db-migrate \
     --region=<GCP_REGION> \
     --project=<GCP_PROJECT_ID> \
     --wait

   # 2. Verify job exit status = 0 in Cloud Logging (migration_complete)
   # 3. Deploy the new Cloud Run service revision
   ```
5. **Local / CI disposable DB testing**:
   - Run `npm run test:db` (`src/server/phase1DbIntegration.test.ts`), which creates a temporary isolated database, applies the real Drizzle migrations, runs transactional concurrency tests, and drops the temporary database automatically.

## 5. Graceful Pool Shutdown

On `SIGTERM`/`SIGINT`, `server.ts` closes the HTTP/WebSocket servers first and then calls `closeDatabasePool()` (`src/db/index.ts`), ensuring PostgreSQL connections are returned cleanly rather than orphaned on container termination.
