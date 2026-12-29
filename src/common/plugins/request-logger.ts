import { logger } from '@common/lib/logger';
import { Elysia } from 'elysia';

// Keyed by request: a value in `store` would be shared between concurrent requests.
const requests = new WeakMap<Request, { id: string; start: number }>();

export const requestId = (request: Request) => requests.get(request)?.id;

/** The query string is dropped and reset links carry their token in the path. */
export function safePath(url: string): string {
  return new URL(url).pathname.replace(/(\/reset-password\/).+/, '$1[REDACTED]');
}

export const requestLogger = new Elysia({ name: 'request-logger' })
  .onRequest(({ request, set }) => {
    // An id from the proxy or caller is kept, unless it could flood or corrupt the log.
    const received = request.headers.get('x-request-id');
    const id = received && /^[\w-]{1,64}$/.test(received) ? received : crypto.randomUUID();
    requests.set(request, { id, start: performance.now() });
    set.headers['x-request-id'] = id;
  })
  .onAfterResponse({ as: 'global' }, ({ request, set, responseValue }) => {
    const start = requests.get(request)?.start;
    logger.info(
      {
        requestId: requestId(request),
        method: request.method,
        path: safePath(request.url),
        status: responseValue instanceof Response ? responseValue.status : (set.status ?? 200),
        durationMs: start === undefined ? undefined : Math.round(performance.now() - start),
      },
      'request',
    );
  });
