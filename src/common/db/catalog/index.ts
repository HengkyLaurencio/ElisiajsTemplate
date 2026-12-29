import { env } from '@common/config/env';
import { connectMysql } from '../drivers/mysql';
import * as schema from './schema';

export const catalog = connectMysql({
  url: env.CATALOG_DATABASE_URL,
  poolMax: env.CATALOG_DATABASE_POOL_MAX,
  schema,
  migrationsFolder: './drizzle/catalog',
});

export const { db } = catalog;
