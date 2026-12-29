import { env } from '@common/config/env';
import { connectPostgres } from '../drivers/postgres';
import * as schema from './schema';

export const main = connectPostgres({
  url: env.DATABASE_URL,
  poolMax: env.DATABASE_POOL_MAX,
  schema,
  migrationsFolder: './drizzle/main',
});

export const { db } = main;
