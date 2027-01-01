import { afterEach, describe, expect, test } from 'bun:test';
import { db } from '@common/db/main';
import { session } from '@common/db/main/schema';
import { eq } from 'drizzle-orm';
import { createApp } from '../src/app';
import { PASSWORD } from './helpers';

// A real server, because the limiter needs server.requestIP.
let app: ReturnType<typeof createApp>;
const start = (limits: { global: number; auth: number }) => {
  app = createApp(limits).listen(0);
  return `http://127.0.0.1:${app.server?.port}`;
};
afterEach(() => app.server?.stop(true));

describe('rate limiter', () => {
  test('the auth limit does not affect other paths', async () => {
    const base = start({ global: 100, auth: 2 });
    const auth = () => fetch(`${base}/api/auth/get-session`);
    expect((await auth()).status).toBe(200);
    expect((await auth()).status).toBe(200);

    const blocked = await auth();
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get('retry-after'))).toBeWithin(1, 61);
    expect(blocked.headers.get('x-content-type-options')).toBe('nosniff');
    expect(await blocked.json()).toMatchObject({ code: 'TOO_MANY_REQUESTS' });

    expect((await fetch(`${base}/health`)).status).toBe(200);
    expect((await fetch(`${base}/api/v1/posts`)).status).toBe(200);
  });

  test('the global limit covers every path, unknown ones included', async () => {
    const base = start({ global: 2, auth: 10 });
    await fetch(`${base}/health`);
    await fetch(`${base}/nope`);
    expect((await fetch(`${base}/api/v1/posts`)).status).toBe(429);
    expect((await fetch(`${base}/health/live`)).status).toBe(200);
  });

  test('a forged X-Forwarded-For does not open a new window', async () => {
    const base = start({ global: 1, auth: 10 });
    const send = (ip: string) => fetch(`${base}/health`, { headers: { 'x-forwarded-for': ip } });
    expect((await send('1.1.1.1')).status).toBe(200);
    expect((await send('2.2.2.2')).status).toBe(429);
  });

  test('the session stores the socket address, not a forged header', async () => {
    const base = start({ global: 100, auth: 10 });
    const response = await fetch(`${base}/api/auth/sign-up/email`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-forwarded-for': '6.6.6.6',
        'x-internal-client-ip': '6.6.6.6',
      },
      body: JSON.stringify({
        name: 'ip',
        email: `ip-${crypto.randomUUID()}@example.com`,
        password: PASSWORD,
      }),
    });
    expect(response.status).toBe(200);
    const { user } = (await response.json()) as { user: { id: string } };
    const [row] = await db.select().from(session).where(eq(session.userId, user.id));
    expect(row?.ipAddress).toBe('127.0.0.1');
  });
});
