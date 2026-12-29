import { env } from '@common/config/env';
import { errorHandler } from '@common/plugins/error-handler';
import { rateLimiter } from '@common/plugins/rate-limiter';
import { requestLogger } from '@common/plugins/request-logger';
import { securityHeaders } from '@common/plugins/security-headers';
import { cors } from '@elysia/cors';
import { openapi } from '@elysia/openapi';
import { authModule } from '@modules/auth';
import { healthModule } from '@modules/health';
import { postsModule } from '@modules/posts';
import { productsModule } from '@modules/products';
import { Elysia } from 'elysia';

export const createApp = (limits = { global: 100, auth: 10 }) =>
  new Elysia({ name: 'app', serve: { maxRequestBodySize: env.MAX_BODY_BYTES } })
    .use(requestLogger)
    .use(securityHeaders)
    .use(errorHandler)
    .use(cors({ origin: env.CORS_ORIGIN, credentials: true }))
    .use(rateLimiter({ name: 'global', max: limits.global }))
    .use(rateLimiter({ name: 'auth', max: limits.auth, prefix: '/api/auth' }))
    .use(
      openapi({
        enabled: env.ENABLE_DOCS,
        path: '/docs',
        scalar: { showDeveloperTools: 'never' },
        documentation: { info: { title: 'ElysiaJS Template API', version: '0.1.0' } },
      }),
    )
    .use(healthModule)
    .use(authModule)
    .use(postsModule)
    .use(productsModule);
