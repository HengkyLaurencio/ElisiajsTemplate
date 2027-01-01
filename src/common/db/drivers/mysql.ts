import type { Socket } from 'node:net';
import { logger } from '@common/lib/logger';
import { drizzle } from 'drizzle-orm/mysql2';
import { migrate } from 'drizzle-orm/mysql2/migrator';
import mysql from 'mysql2';

type Options<Schema> = { url: string; poolMax: number; schema: Schema; migrationsFolder: string };

const ACQUIRE_TIMEOUT_MS = 5_000;
const SILENCE_TIMEOUT_MS = 12_000;

const timeoutError = (message: string) => Object.assign(new Error(message), { code: 'ETIMEDOUT' });

/** mysql2 lets a query wait forever for a free connection. Queries go through getConnection too. */
function limitAcquireTime(pool: mysql.Pool) {
  const acquire = pool.getConnection.bind(pool);
  pool.getConnection = (callback) => {
    let expired = false;
    const timer = setTimeout(() => {
      expired = true;
      callback(timeoutError('No MySQL connection available in time'), undefined as never);
    }, ACQUIRE_TIMEOUT_MS);
    acquire((err, connection) => {
      // Too late: the caller already got an error, so the query must not run.
      if (expired) return connection?.release();
      clearTimeout(timer);
      callback(err, connection);
    });
  };
}

/** Connects on the first query, not here. */
export function connectMysql<Schema extends Record<string, unknown>>(options: Options<Schema>) {
  const pool = mysql.createPool({
    uri: options.url,
    connectionLimit: options.poolMax,
    connectTimeout: 5_000,
  });
  limitAcquireTime(pool);
  // Runs before the first query of each connection. max_execution_time covers only SELECT, so
  // writes are bounded by their lock wait.
  pool.on('connection', (connection) => {
    connection.query(
      "set time_zone = '+00:00', max_execution_time = 10000, innodb_lock_wait_timeout = 10",
      (err) => {
        if (!err) return;
        logger.error({ err }, 'MySQL session setup failed');
        connection.destroy();
      },
    );
    // For a server that went silent and cannot enforce the limits above. Closing the socket fails
    // the query and frees its place in the pool, idle connections are simply reopened.
    const { stream } = connection as unknown as { stream: Socket };
    stream.setTimeout(SILENCE_TIMEOUT_MS, () => {
      stream.destroy(timeoutError('MySQL connection was silent for too long'));
    });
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
