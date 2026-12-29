import { env } from '@common/config/env';
import { Elysia } from 'elysia';

// Set in onRequest so that errors and rate-limited responses carry them too.
export const securityHeaders = new Elysia({ name: 'security-headers' }).onRequest(({ set }) => {
  set.headers['x-content-type-options'] = 'nosniff';
  set.headers['x-frame-options'] = 'DENY';
  set.headers['referrer-policy'] = 'no-referrer';
  if (env.NODE_ENV === 'production') {
    set.headers['strict-transport-security'] = 'max-age=31536000; includeSubDomains';
  }
});
