import { env } from '@common/config/env';
import { logger } from '@common/lib/logger';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema';

export const client = postgres(env.DATABASE_URL, {
  connect_timeout: 5,
  // The driver prints notices to the console by default.
  onnotice: ({ code, severity }) => logger.debug({ code, severity }, 'PostgreSQL notice'),
  connection: { statement_timeout: 15_000 },
});

export const db = drizzle(client, { schema });
