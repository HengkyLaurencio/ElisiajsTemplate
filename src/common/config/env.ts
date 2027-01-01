import { type Static, Type } from '@sinclair/typebox';
import { Value } from '@sinclair/typebox/value';

const schema = Type.Object({
  NODE_ENV: Type.Union(
    [Type.Literal('development'), Type.Literal('test'), Type.Literal('production')],
    { default: 'development' },
  ),
  PORT: Type.Integer({ minimum: 0, maximum: 65535, default: 3000 }),
  LOG_LEVEL: Type.Union(
    (['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'] as const).map((level) =>
      Type.Literal(level),
    ),
    { default: 'info' },
  ),
  DATABASE_URL: Type.String({ pattern: '^postgres(ql)?://' }),
  DATABASE_POOL_MAX: Type.Integer({ minimum: 1, default: 10 }),
  CATALOG_DATABASE_URL: Type.String({ pattern: '^mysql://' }),
  CATALOG_DATABASE_POOL_MAX: Type.Integer({ minimum: 1, default: 10 }),
  BETTER_AUTH_SECRET: Type.String({ minLength: 32 }),
  BETTER_AUTH_URL: Type.String({ pattern: '^https?://', default: 'http://localhost:3000' }),
  // Exact origins only: a trailing slash or a wildcard would silently break CORS with credentials.
  CORS_ORIGIN: Type.Array(Type.String({ pattern: '^https?://[^/*]+$' }), {
    minItems: 1,
    default: ['http://localhost:5173'],
  }),
  REQUIRE_EMAIL_VERIFICATION: Type.Boolean({ default: false }),
  TRUST_PROXY: Type.Boolean({ default: false }),
  ENABLE_DOCS: Type.Boolean(),
  // Time for the load balancer to notice that /health answers 503.
  SHUTDOWN_DELAY_MS: Type.Integer({ minimum: 0 }),
  MAX_BODY_BYTES: Type.Integer({ minimum: 1, default: 1_048_576 }),
  RESEND_API_KEY: Type.Optional(Type.String()),
  EMAIL_FROM: Type.String({ default: 'App <onboarding@resend.dev>' }),
});

export type Env = Static<typeof schema>;

export function parseEnv(source: Record<string, string | undefined>): Env {
  // Docker Compose passes unset variables as empty strings.
  const input: Record<string, unknown> = Object.fromEntries(
    Object.entries(source).filter(([, value]) => value !== undefined && value !== ''),
  );
  if (typeof input.CORS_ORIGIN === 'string') {
    input.CORS_ORIGIN = input.CORS_ORIGIN.split(',').map((origin) => origin.trim());
  }
  input.ENABLE_DOCS ??= input.NODE_ENV !== 'production';
  input.SHUTDOWN_DELAY_MS ??= input.NODE_ENV === 'production' ? 3_000 : 0;

  // The localhost defaults would start, but with insecure cookies and a CORS origin nobody uses.
  const problems: string[] = [];
  if (input.NODE_ENV === 'production') {
    for (const name of ['BETTER_AUTH_URL', 'CORS_ORIGIN']) {
      if (input[name] === undefined) problems.push(`  ${name}: Required in production`);
    }
    if (/^http:\/\/(?!(localhost|127\.0\.0\.1)(:|\/|$))/.test(String(input.BETTER_AUTH_URL))) {
      problems.push('  BETTER_AUTH_URL: Must use https in production, except on localhost');
    }
  }

  const value = Value.Convert(schema, Value.Default(schema, Value.Clean(schema, input)));
  if (problems.length === 0 && Value.Check(schema, value)) return value;

  // Names and reasons only: the values may be secrets.
  for (const e of Value.Errors(schema, value)) problems.push(`  ${e.path.slice(1)}: ${e.message}`);
  throw new Error(`Invalid environment variables:\n${[...new Set(problems)].join('\n')}`);
}

export const env = parseEnv(process.env);
