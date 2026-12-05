import 'dotenv/config';
import path from 'path';
import { fileURLToPath } from 'url';
import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { resolveDatabaseConnectionConfig } from '../src/db/index.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function runMigrations() {
  const config = resolveDatabaseConnectionConfig(process.env, { role: 'migration' });
  const migrationsFolder = path.resolve(__dirname, '../drizzle');

  console.log(
    JSON.stringify({
      event: 'db_migration_start',
      database: config.database,
      hostType: config.isUnixSocket ? 'unix_socket' : 'tcp',
      tlsEnabled: Boolean(config.ssl),
      migrationsFolder: 'drizzle',
    })
  );

  const pool = new Pool({
    host: config.host,
    port: config.port,
    user: config.user,
    password: config.password,
    database: config.database,
    ssl: config.ssl,
    max: 2,
    connectionTimeoutMillis: config.connectionTimeoutMillis,
    idleTimeoutMillis: config.idleTimeoutMillis,
  });

  try {
    const adminDb = drizzle(pool);
    await migrate(adminDb, { migrationsFolder });
    console.log(
      JSON.stringify({
        event: 'db_migration_complete',
        database: config.database,
      })
    );
  } finally {
    await pool.end();
  }
}

runMigrations().catch((err) => {
  console.error(
    JSON.stringify({
      event: 'db_migration_failed',
      message: err instanceof Error ? err.message : 'Unknown migration error',
    })
  );
  process.exit(1);
});
