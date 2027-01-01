import { auth } from '@common/lib/auth';
import { logger } from '@common/lib/logger';
import { requestId } from '@common/plugins/request-logger';
import { Elysia } from 'elysia';

/** Routes with `{ auth: true }` receive `user` and `session`, or answer 401. */
export const authPlugin = new Elysia({ name: 'auth' }).macro({
  auth: {
    async resolve({ request, status }) {
      try {
        const result = await auth.api.getSession({ headers: request.headers });
        if (result) return result;
      } catch (err) {
        // Better Auth hides the cause, but reading a session depends only on the database.
        logger.error({ requestId: requestId(request), err }, 'Session lookup failed');
        return status(503, { code: 'DATABASE_UNAVAILABLE', message: 'Database unavailable' });
      }
      return status(401, { code: 'UNAUTHORIZED', message: 'Authentication required' });
    },
  },
});
