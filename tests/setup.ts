import { afterAll } from 'bun:test';

// Never falls back to the application's URLs: the suite empties every table.
function testUrl(name: string, fallback: string): string {
  const url = process.env[name] ?? fallback;
  if (!new URL(url).pathname.endsWith('_test')) {
    throw new Error(`${name} must point to a database whose name ends in _test`);
  }
  return url;
}

Object.assign(process.env, {
  NODE_ENV: 'test',
  LOG_LEVEL: 'silent',
  DATABASE_URL: testUrl(
    'TEST_DATABASE_URL',
    'postgres://postgres:postgres@127.0.0.1:5432/app_test',
  ),
  CATALOG_DATABASE_URL: testUrl(
    'TEST_CATALOG_DATABASE_URL',
    'mysql://root:mysql@127.0.0.1:3306/catalog_test?allowPublicKeyRetrieval=true',
  ),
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
const { closeDatabases, databases } = await import('@common/db');
const { sql } = await import('drizzle-orm');

for (const database of Object.values(databases)) await database.migrate();
await databases.main.db.execute(sql`truncate "user", "verification", "posts" cascade`);
await databases.catalog.db.execute(sql`truncate products`);

afterAll(closeDatabases);
