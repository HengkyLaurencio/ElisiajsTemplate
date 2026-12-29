import { databases } from '@common/db';
import { logger } from '@common/lib/logger';
import { errorSchema } from '@common/plugins/error-handler';
import { Elysia, t } from 'elysia';

const TIMEOUT_MS = 3_000;

let draining = false;

/** Makes /health answer 503, so that the load balancer stops sending requests before shutdown. */
export function startDraining() {
  draining = true;
}

async function isUp(name: keyof typeof databases): Promise<boolean> {
  try {
    await Promise.race([
      databases[name].ping(),
      Bun.sleep(TIMEOUT_MS).then(() => {
        throw new Error('Database health check timed out');
      }),
    ]);
    return true;
  } catch (err) {
    logger.error({ err, database: name }, 'Health check failed');
    return false;
  }
}

export const healthModule = new Elysia({ name: 'module:health', detail: { tags: ['Health'] } })
  .get('/health/live', () => ({ status: 'ok' as const }), {
    response: { 200: t.Object({ status: t.Literal('ok') }) },
    detail: { summary: 'Check that the process answers, without its databases' },
  })
  .get(
    '/health',
    async ({ status }) => {
      if (draining) {
        return status(503, { code: 'SHUTTING_DOWN', message: 'Server is shutting down' });
      }
      // Sessions live in the main database, so nothing works without it.
      const [main, catalog] = await Promise.all([isUp('main'), isUp('catalog')]);
      if (!main) {
        return status(503, { code: 'DATABASE_UNAVAILABLE', message: 'Database unavailable' });
      }
      return { status: catalog ? ('ok' as const) : ('degraded' as const) };
    },
    {
      response: {
        200: t.Object({ status: t.Union([t.Literal('ok'), t.Literal('degraded')]) }),
        503: errorSchema,
      },
      detail: { summary: 'Check that the service can take requests' },
    },
  );
