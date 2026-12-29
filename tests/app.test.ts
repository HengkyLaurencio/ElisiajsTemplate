import { describe, expect, spyOn, test } from 'bun:test';
import { databases } from '@common/db';
import { errorHandler } from '@common/plugins/error-handler';
import { Elysia, t } from 'elysia';
import { app, ORIGIN, request } from './helpers';

describe('app', () => {
  test('health answers 200', async () => {
    const response = await request('/health');
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: 'ok' });
  });

  test.each([
    ['catalog', 200, { status: 'degraded' }],
    ['main', 503, { code: 'DATABASE_UNAVAILABLE', message: 'Database unavailable' }],
  ] as const)('health without %s answers %i', async (name, status, body) => {
    const ping = spyOn(databases[name], 'ping').mockRejectedValue(new Error('down'));
    try {
      const response = await request('/health');
      expect(response.status).toBe(status);
      expect(await response.json()).toEqual(body);
      expect((await request('/health/live')).status).toBe(200);
    } finally {
      ping.mockRestore();
    }
  });

  test('keeps a valid request id and replaces an unsafe one', async () => {
    const idFor = async (id: string) => {
      const headers = { 'x-request-id': id };
      const response = await app.handle(new Request('http://localhost/health/live', { headers }));
      return response.headers.get('x-request-id');
    };
    expect(await idFor('abc-123')).toBe('abc-123');
    for (const unsafe of ['a b', 'x'.repeat(65)]) {
      expect(await idFor(unsafe)).toMatch(/^[0-9a-f-]{36}$/);
    }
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
      expect(headers.get('x-request-id')).toBeTruthy();
      expect(headers.get('referrer-policy')).toBe('no-referrer');
      expect(headers.get('access-control-allow-origin')).toBe(ORIGIN);
    },
  );

  test('hides the details of unexpected errors and broken responses', async () => {
    const broken = new Elysia()
      .use(errorHandler)
      .get('/throw', () => {
        throw new Error('secret detail');
      })
      // @ts-expect-error the wrong type is the point of this test
      .get('/response', () => ({ n: 'secret detail' }), {
        response: t.Object({ n: t.Number() }),
      });
    for (const path of ['/throw', '/response']) {
      const response = await broken.handle(new Request(`http://localhost${path}`));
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
