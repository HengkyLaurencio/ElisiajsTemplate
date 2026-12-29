import { auth, CLIENT_IP_HEADER } from '@common/lib/auth';
import { clientIp } from '@common/utils/client-ip';
import { Elysia, NotFoundError } from 'elysia';

// A wildcard route instead of .mount(): mounting at the root would swallow every 404.
export const authModule = new Elysia({ name: 'module:auth' }).all(
  '/api/auth/*',
  async ({ request, server, status }) => {
    const headers = new Headers(request.headers);
    headers.delete(CLIENT_IP_HEADER);
    const ip = clientIp(request, server);
    if (ip) headers.set(CLIENT_IP_HEADER, ip);

    const response = await auth.handler(new Request(request, { headers }));
    if (response.status === 404 && !response.body) throw new NotFoundError();
    if (response.status >= 500) {
      return status(500, { code: 'INTERNAL_SERVER_ERROR', message: 'Internal server error' });
    }
    return response;
  },
  // Better Auth reads the raw body itself.
  { parse: 'none', detail: { hide: true } },
);
