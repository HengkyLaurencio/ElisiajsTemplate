import { logger } from '@common/lib/logger';
import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';

type Options<Schema> = { url: string; poolMax: number; schema: Schema; migrationsFolder: string };

/** Connects on the first query, not here. */
export function connectPostgres<Schema extends Record<string, unknown>>(options: Options<Schema>) {
  const client = postgres(options.url, {
    max: options.poolMax,
    connect_timeout: 5,
    // The driver prints notices to the console by default.
    onnotice: ({ code, severity }) => logger.debug({ code, severity }, 'PostgreSQL notice'),
    connection: { statement_timeout: 10_000 },
    // For a server that went silent and cannot enforce statement_timeout. The connection is closed
    // when the cancel request gets no answer either.
    query_timeout: 12,
    cancel_timeout: 2,
  });

  return {
    db: drizzle(client, { schema: options.schema }),
    async ping() {
      await client`select 1`;
    },
    close: () => client.end(),
    async migrate() {
      // Own connection: a migration may need longer than the application's statement_timeout.
      const own = postgres(options.url, { max: 1, onnotice: () => {} });
      try {
        await migrate(drizzle(own), { migrationsFolder: options.migrationsFolder });
      } finally {
        await own.end();
      }
    },
  };
}
