import { logger } from '@common/lib/logger';
import { drizzle } from 'drizzle-orm/mysql2';
import { migrate } from 'drizzle-orm/mysql2/migrator';
import mysql from 'mysql2';

type Options<Schema> = { url: string; poolMax: number; schema: Schema; migrationsFolder: string };

/** Connects on the first query, not here. */
export function connectMysql<Schema extends Record<string, unknown>>(options: Options<Schema>) {
  const pool = mysql.createPool({
    uri: options.url,
    connectionLimit: options.poolMax,
    connectTimeout: 5_000,
  });
  // Runs before the first query of each connection. max_execution_time covers only SELECT, so
  // writes are bounded by their lock wait.
  pool.on('connection', (connection) => {
    connection.query(
      "set time_zone = '+00:00', max_execution_time = 15000, innodb_lock_wait_timeout = 15",
      (err) => {
        if (!err) return;
        logger.error({ err }, 'MySQL session setup failed');
        connection.destroy();
      },
    );
  });

  return {
    db: drizzle(pool, { schema: options.schema, mode: 'default' }),
    async ping() {
      await pool.promise().query('select 1');
    },
    close: () => pool.promise().end(),
    async migrate() {
      // Own connection: a migration may need longer than the application's limits.
      const own = mysql.createConnection({ uri: options.url, connectTimeout: 5_000 });
      try {
        await migrate(drizzle(own), { migrationsFolder: options.migrationsFolder });
      } finally {
        own.destroy();
      }
    },
  };
}
