import { describe, expect, spyOn, test } from 'bun:test';
import { db } from '@common/db/main';
import { verification } from '@common/db/main/schema';
import { auth } from '@common/lib/auth';
import { eq } from 'drizzle-orm';
import { cookieOf, ORIGIN, PASSWORD, request, signUp } from './helpers';

const signIn = (email: string, password: string) =>
  request('/api/auth/sign-in/email', { method: 'POST', body: { email, password } });

const resetPassword = (email: string) =>
  request('/api/auth/request-password-reset', {
    method: 'POST',
    body: { email, redirectTo: `${ORIGIN}/reset` },
  });

describe('auth', () => {
  test('signs up, signs in, reads the session and signs out', async () => {
    const { email, status } = await signUp();
    expect(status).toBe(200);

    const signedIn = await signIn(email, PASSWORD);
    expect(signedIn.status).toBe(200);
    const cookie = cookieOf(signedIn);

    const session = await request('/api/auth/get-session', { cookie });
    expect(await session.json()).toMatchObject({ user: { email } });

    expect((await request('/api/auth/sign-out', { method: 'POST', cookie })).status).toBe(200);
    expect(await (await request('/api/auth/get-session', { cookie })).json()).toBeNull();
  });

  test('a failed session lookup answers 503, not 401', async () => {
    const lookup = spyOn(auth.api, 'getSession').mockRejectedValue(new Error('down'));
    try {
      const response = await request('/api/v1/posts', {
        method: 'POST',
        body: { title: 'a', content: 'b' },
      });
      expect(response.status).toBe(503);
      expect(await response.json()).toMatchObject({ code: 'DATABASE_UNAVAILABLE' });
    } finally {
      lookup.mockRestore();
    }
  });

  test('rejects a wrong password with the shared error shape', async () => {
    const { email } = await signUp();
    const response = await signIn(email, 'wrong-password');
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({
      code: expect.any(String),
      message: expect.any(String),
    });
  });

  test('resets the password and revokes existing sessions', async () => {
    const { id, email, cookie } = await signUp();
    expect((await resetPassword(email)).status).toBe(200);

    const [row] = await db.select().from(verification).where(eq(verification.value, id));
    const token = row?.identifier.replace('reset-password:', '');
    const response = await request('/api/auth/reset-password', {
      method: 'POST',
      body: { newPassword: 'a-brand-new-password', token },
    });
    expect(response.status).toBe(200);

    expect((await signIn(email, PASSWORD)).status).toBe(401);
    expect((await signIn(email, 'a-brand-new-password')).status).toBe(200);
    expect(await (await request('/api/auth/get-session', { cookie })).json()).toBeNull();
  });

  test('answers a reset for an unknown address exactly like a known one', async () => {
    const { email } = await signUp();
    const known = await resetPassword(email);
    const unknown = await resetPassword('nobody@example.com');
    expect(unknown.status).toBe(known.status);
    expect(await unknown.json()).toEqual(await known.json());
  });

  test('rejects a redirect to an untrusted origin', async () => {
    const response = await request('/api/auth/request-password-reset', {
      method: 'POST',
      body: { email: 'nobody@example.com', redirectTo: 'https://evil.example/reset' },
    });
    expect(response.status).toBe(403);
  });
});
