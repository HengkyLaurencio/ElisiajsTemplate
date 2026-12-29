import { client } from '@common/db';
import { logger } from '@common/lib/logger';
import { errorSchema } from '@common/plugins/error-handler';
import { Elysia, t } from 'elysia';

const TIMEOUT_MS = 3_000;

export const healthModule = new Elysia({ name: 'module:health' }).get(
  '/health',
  async ({ status }) => {
    try {
      await Promise.race([
        client`select 1`,
        Bun.sleep(TIMEOUT_MS).then(() => {
          throw new Error('Database health check timed out');
        }),
      ]);
      return { status: 'ok' as const };
    } catch (err) {
      logger.error({ err }, 'Health check failed');
      return status(503, { code: 'DATABASE_UNAVAILABLE', message: 'Database unavailable' });
    }
  },
  {
    response: { 200: t.Object({ status: t.Literal('ok') }), 503: errorSchema },
    detail: { tags: ['Health'], summary: 'Check the service and its database' },
  },
);
