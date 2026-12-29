import { describe, expect, test } from 'bun:test';
import { errorHandler } from '@common/plugins/error-handler';
import { Elysia, t } from 'elysia';
import { ORIGIN, request } from './helpers';

describe('app', () => {
  test('health answers 200', async () => {
    const response = await request('/health');
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: 'ok' });
  });

  test.each(['/nope', '/api/auth/nope', '/api/v1/nope'])('%s answers a JSON 404', async (path) => {
    const response = await request(path);
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ code: 'NOT_FOUND', message: 'Route not found' });
  });

  test.each(['/health', '/nope', '/api/auth/get-session'])(
    '%s carries security and CORS headers',
    async (path) => {
      const { headers } = await request(path);
      expect(headers.get('x-content-type-options')).toBe('nosniff');
      expect(headers.get('x-frame-options')).toBe('DENY');
      expect(headers.get('referrer-policy')).toBe('no-referrer');
      expect(headers.get('access-control-allow-origin')).toBe(ORIGIN);
    },
  );

  test('hides the details of unexpected errors and broken responses', async () => {
    const app = new Elysia()
      .use(errorHandler)
      .get('/throw', () => {
        throw new Error('secret detail');
      })
      // @ts-expect-error the wrong type is the point of this test
      .get('/response', () => ({ n: 'secret detail' }), {
        response: t.Object({ n: t.Number() }),
      });
    for (const path of ['/throw', '/response']) {
      const response = await app.handle(new Request(`http://localhost${path}`));
      expect(response.status).toBe(500);
      expect(await response.json()).toEqual({
        code: 'INTERNAL_SERVER_ERROR',
        message: 'Internal server error',
      });
    }
  });

  test('serves the OpenAPI document', async () => {
    const response = await request('/docs/json');
    expect(response.status).toBe(200);
    expect(Object.keys((await response.json()).paths)).toContain('/api/v1/posts/{id}');
  });
});
