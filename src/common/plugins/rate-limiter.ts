import { logger } from '@common/lib/logger';
import { clientIp } from '@common/utils/client-ip';
import { Elysia } from 'elysia';
import { LRUCache } from 'lru-cache';

const WINDOW_MS = 60_000;

type Options = {
  name: string;
  /** Requests allowed per client IP per minute. */
  max: number;
  /** Only this path and everything below it. Omit to cover every route except /health/live. */
  prefix?: string;
};

/**
 * Fixed-window limiter.
 * shortcut: counters live in this process, move them to a shared store when running replicas.
 */
export const rateLimiter = ({ name, max, prefix }: Options) => {
  // Bounded, so a flood of distinct addresses cannot exhaust memory.
  const windows = new LRUCache<string, { count: number; resetAt: number }>({ max: 50_000 });

  return new Elysia({ name: `rate-limiter:${name}` }).onRequest(
    ({ request, server, set, status }) => {
      // onRequest runs for the whole application no matter where the plugin is mounted.
      const { pathname } = new URL(request.url);
      // A limited liveness probe would get a healthy process restarted.
      if (pathname === '/health/live') return;
      if (prefix) {
        if (pathname !== prefix && !pathname.startsWith(`${prefix}/`)) return;
      }

      const now = Date.now();
      const key = clientIp(request, server) ?? 'unknown';
      let window = windows.get(key);
      if (!window || window.resetAt <= now) {
        window = { count: 0, resetAt: now + WINDOW_MS };
        windows.set(key, window);
      }

      window.count++;
      if (window.count > max) {
        // Blocked requests skip the request logger. Once per window, so a flood cannot fill the log.
        if (window.count === max + 1)
          logger.warn({ limiter: name, ip: key }, 'Rate limit exceeded');
        set.headers['retry-after'] = String(Math.ceil((window.resetAt - now) / 1000));
        return status(429, { code: 'TOO_MANY_REQUESTS', message: 'Too many requests' });
      }
    },
  );
};
