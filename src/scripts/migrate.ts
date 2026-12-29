import { env } from '@common/config/env';
import { logger } from '@common/lib/logger';
import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';

// Own connection: a migration may need longer than the application's statement_timeout.
const client = postgres(env.DATABASE_URL, { max: 1, onnotice: () => {} });

try {
  await migrate(drizzle(client), { migrationsFolder: './drizzle' });
  logger.info('Migrations applied');
} catch (err) {
  logger.fatal({ err }, 'Migration failed');
  process.exitCode = 1;
} finally {
  await client.end();
}
