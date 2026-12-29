import { env } from '@common/config/env';
import { closeDatabases } from '@common/db';
import { logger } from '@common/lib/logger';
import { startDraining } from '@modules/health';
import { createApp } from './app';

// Added to SHUTDOWN_DELAY_MS. Docker kills the process 10 seconds after SIGTERM by default.
const SHUTDOWN_TIMEOUT_MS = 5_000;

const app = createApp().listen(env.PORT);
logger.info({ port: app.server?.port }, 'Server started');

let stopping = false;

async function shutdown(signal: string) {
  if (stopping) return;
  stopping = true;
  logger.info({ signal }, 'Shutting down');

  setTimeout(() => {
    logger.error('Shutdown timed out, forcing exit');
    process.exit(1);
  }, env.SHUTDOWN_DELAY_MS + SHUTDOWN_TIMEOUT_MS);

  startDraining();
  await Bun.sleep(env.SHUTDOWN_DELAY_MS);

  // Stops accepting connections and waits for the requests in flight.
  await app.server?.stop();
  await closeDatabases();
  logger.info('Shutdown complete');
  process.exit(0);
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

// Without these, the runtime would print the raw error, including query parameters.
for (const event of ['uncaughtException', 'unhandledRejection'] as const) {
  process.on(event, (err: unknown) => {
    logger.fatal({ err }, event);
    process.exit(1);
  });
}
