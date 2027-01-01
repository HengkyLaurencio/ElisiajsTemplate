import { describe, expect, test } from 'bun:test';
import { parseEnv } from '@common/config/env';
import { db as catalogDb } from '@common/db/catalog';
import { products } from '@common/db/catalog/schema';
import { db } from '@common/db/main';
import { redact, serializeError } from '@common/lib/logger';
import { safePath } from '@common/plugins/request-logger';
import { clientIp } from '@common/utils/client-ip';
import { eq, sql } from 'drizzle-orm';

describe('clientIp', () => {
  const server = { requestIP: () => ({ address: '10.0.0.1' }) };
  const request = new Request('http://localhost', {
    headers: { 'x-forwarded-for': '6.6.6.6, 203.0.113.7' },
  });

  test('ignores X-Forwarded-For unless the proxy is trusted', () => {
    expect(clientIp(request, server, false)).toBe('10.0.0.1');
  });
  test('takes the last entry behind a trusted proxy', () => {
    expect(clientIp(request, server, true)).toBe('203.0.113.7');
  });
  test('falls back to the socket when the header is missing', () => {
    expect(clientIp(new Request('http://localhost'), server, true)).toBe('10.0.0.1');
  });
});

describe('log redaction', () => {
  test('removes query parameters from a real Drizzle error', async () => {
    // The second line imitates a stack frame, to try to end the redaction early.
    const secret = 'token-abc\n    at token-def (victim@example.com)';
    const error = await db.execute(sql`select 1 / 0, ${secret}::text`).then(
      () => undefined,
      (err: unknown) => err,
    );
    expect(String(error)).toContain('token-abc');

    const logged = JSON.stringify(serializeError(error));
    expect(logged).toContain('params: [REDACTED]');
    expect(logged).toContain('division by zero');
    for (const leak of ['token-abc', 'token-def', 'victim']) expect(logged).not.toContain(leak);
  });

  test('removes the value MySQL quotes in a duplicate key error', async () => {
    const id = "it's' for key 'secret";
    const insert = () =>
      catalogDb.insert(products).values({ id, name: 'a', priceCents: 1, ownerId: 'b' });
    await insert();
    const error = await insert().then(
      () => undefined,
      (err: unknown) => err,
    );
    await catalogDb.delete(products).where(eq(products.id, id));

    const logged = JSON.stringify(serializeError(error));
    expect(logged).toContain("Duplicate entry '[REDACTED]' for key 'products.PRIMARY'");
    expect(logged).not.toContain('secret');
    expect(logged).not.toContain("it's");
  });

  test('removes email addresses', () => {
    expect(redact('Sign-up attempt for existing email: a.b+c@example.com')).toBe(
      'Sign-up attempt for existing email: [REDACTED_EMAIL]',
    );
  });

  test('drops the query string and the reset token from paths', () => {
    expect(safePath('http://x/api/auth/verify-email?token=abc')).toBe('/api/auth/verify-email');
    expect(safePath('http://x/api/auth/reset-password/abc?callbackURL=y')).toBe(
      '/api/auth/reset-password/[REDACTED]',
    );
  });
});

describe('parseEnv', () => {
  const valid = {
    DATABASE_URL: 'postgres://localhost/app',
    CATALOG_DATABASE_URL: 'mysql://localhost/catalog',
    BETTER_AUTH_SECRET: 'x'.repeat(32),
  };

  test('applies defaults, and turns the docs off in production', () => {
    expect(parseEnv(valid)).toMatchObject({ PORT: 3000, ENABLE_DOCS: true, TRUST_PROXY: false });
    const production = {
      ...valid,
      NODE_ENV: 'production',
      BETTER_AUTH_URL: 'https://api.com',
      CORS_ORIGIN: 'https://a.com',
    };
    expect(parseEnv(production).ENABLE_DOCS).toBe(false);
    expect(parseEnv({ ...production, ENABLE_DOCS: 'true' }).ENABLE_DOCS).toBe(true);
  });

  test('production requires its public URL over https and its CORS origin', () => {
    const production = { ...valid, NODE_ENV: 'production' };
    const CORS_ORIGIN = 'https://a.com';
    expect(() => parseEnv(production)).toThrow(/BETTER_AUTH_URL[\s\S]*CORS_ORIGIN/);
    for (const BETTER_AUTH_URL of ['http://api.com', 'http://localhost.evil.com']) {
      expect(() => parseEnv({ ...production, CORS_ORIGIN, BETTER_AUTH_URL })).toThrow('https');
    }
    for (const BETTER_AUTH_URL of ['https://api.com', 'http://localhost:3000']) {
      expect(parseEnv({ ...production, CORS_ORIGIN, BETTER_AUTH_URL })).toMatchObject({
        BETTER_AUTH_URL,
      });
    }
  });

  test('converts strings and splits origins', () => {
    const env = parseEnv({ ...valid, PORT: '8080', CORS_ORIGIN: 'https://a.com, https://b.com' });
    expect(env).toMatchObject({ PORT: 8080, CORS_ORIGIN: ['https://a.com', 'https://b.com'] });
  });

  test.each([
    ['BETTER_AUTH_SECRET', 'too-short'],
    ['BETTER_AUTH_SECRET', ''],
    ['CORS_ORIGIN', '*'],
    ['CATALOG_DATABASE_URL', 'postgres://localhost/catalog'],
    ['PORT', 'abc'],
    ['TRUST_PROXY', 'maybe'],
  ])('rejects %s=%p by name, without printing the value', (name, value) => {
    const run = () => parseEnv({ ...valid, [name]: value });
    expect(run).toThrow(name);
    if (value.length > 1) expect(run).not.toThrow(value);
  });
});
