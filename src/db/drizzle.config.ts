import { defineConfig } from 'drizzle-kit';
import * as dotenv from 'dotenv';

dotenv.config();

const sqlHost = process.env.SQL_HOST?.trim();
const sqlDbName = process.env.SQL_DB_NAME?.trim();
const user = process.env.SQL_ADMIN_USER?.trim();
const password = process.env.SQL_ADMIN_PASSWORD;
const rawPort = process.env.SQL_PORT?.trim();
const port = rawPort ? Number.parseInt(rawPort, 10) : undefined;

if (!sqlHost) {
  throw new Error('SQL_HOST must be set in environment variables.');
}
if (!sqlDbName) {
  throw new Error('SQL_DB_NAME must be set in environment variables.');
}
if (!user) {
  throw new Error('SQL_ADMIN_USER must be set in environment variables.');
}
if (!password) {
  throw new Error('SQL_ADMIN_PASSWORD must be set in environment variables.');
}

const isUnixSocket = sqlHost.startsWith('/');
const isLocalhost =
  !isUnixSocket && ['localhost', '127.0.0.1', '::1'].includes(sqlHost.toLowerCase());
const sslMode = (process.env.SQL_SSL_MODE || '').trim().toLowerCase();
const ssl =
  isUnixSocket
    ? false
    : sslMode === 'disable'
      ? false
      : isLocalhost && process.env.NODE_ENV !== 'production' && !sslMode
        ? false
        : { rejectUnauthorized: process.env.SQL_SSL_REJECT_UNAUTHORIZED !== 'false' };

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  schemaFilter: ['public'],
  dbCredentials: {
    host: sqlHost,
    ...(port && Number.isFinite(port) && !isUnixSocket ? { port } : {}),
    user,
    password,
    database: sqlDbName,
    ssl,
  },
  verbose: true,
});
