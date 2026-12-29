import { afterAll } from 'bun:test';

// Never falls back to DATABASE_URL: the suite empties every table.
const databaseUrl =
  process.env.TEST_DATABASE_URL ?? 'postgres://postgres:postgres@127.0.0.1:5432/app_test';
if (!new URL(databaseUrl).pathname.endsWith('_test')) {
  throw new Error('TEST_DATABASE_URL must point to a database whose name ends in _test');
}

Object.assign(process.env, {
  NODE_ENV: 'test',
  LOG_LEVEL: 'silent',
  DATABASE_URL: databaseUrl,
  BETTER_AUTH_SECRET: 'test-secret-test-secret-test-secret',
  BETTER_AUTH_URL: 'http://localhost:3000',
  CORS_ORIGIN: 'http://localhost:5173',
  REQUIRE_EMAIL_VERIFICATION: 'false',
  TRUST_PROXY: 'false',
  ENABLE_DOCS: 'true',
  MAX_BODY_BYTES: '1048576',
  RESEND_API_KEY: '',
});

// Imported late so that env.ts sees the values above.
const { client, db } = await import('@common/db');
const { migrate } = await import('drizzle-orm/postgres-js/migrator');

await client`set client_min_messages = warning`;
await migrate(db, { migrationsFolder: './drizzle' });
await client`truncate "user", "verification", "posts" cascade`;

afterAll(() => client.end());
