import { logger } from '@common/lib/logger';
import { Elysia } from 'elysia';

// Keyed by request: a value in `store` would be shared between concurrent requests.
const startedAt = new WeakMap<Request, number>();

/** The query string is dropped and reset links carry their token in the path. */
export function safePath(url: string): string {
  return new URL(url).pathname.replace(/(\/reset-password\/).+/, '$1[REDACTED]');
}

export const requestLogger = new Elysia({ name: 'request-logger' })
  .onRequest(({ request }) => {
    startedAt.set(request, performance.now());
  })
  .onAfterResponse({ as: 'global' }, ({ request, set, responseValue }) => {
    const start = startedAt.get(request);
    logger.info(
      {
        method: request.method,
        path: safePath(request.url),
        status: responseValue instanceof Response ? responseValue.status : (set.status ?? 200),
        durationMs: start === undefined ? undefined : Math.round(performance.now() - start),
      },
      'request',
    );
  });
