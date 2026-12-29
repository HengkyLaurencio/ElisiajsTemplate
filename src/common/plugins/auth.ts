import { auth } from '@common/lib/auth';
import { Elysia } from 'elysia';

/** Routes with `{ auth: true }` receive `user` and `session`, or answer 401. */
export const authPlugin = new Elysia({ name: 'auth' }).macro({
  auth: {
    async resolve({ request, status }) {
      const result = await auth.api.getSession({ headers: request.headers });
      if (!result) {
        return status(401, { code: 'UNAUTHORIZED', message: 'Authentication required' });
      }
      return result;
    },
  },
});
