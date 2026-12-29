import { env } from '@common/config/env';
import { db } from '@common/db/main';
import * as schema from '@common/db/main/schema';
import { sendEmail } from '@common/lib/email';
import { logger, redact } from '@common/lib/logger';
import ResetPassword from '@emails/reset-password';
import VerifyEmail from '@emails/verify-email';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';

/** Carries the resolved client IP. The auth controller always overwrites it. */
export const CLIENT_IP_HEADER = 'x-internal-client-ip';

export const auth = betterAuth({
  baseURL: env.BETTER_AUTH_URL,
  basePath: '/api/auth',
  secret: env.BETTER_AUTH_SECRET,
  trustedOrigins: env.CORS_ORIGIN,
  database: drizzleAdapter(db, { provider: 'pg', schema }),
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: env.REQUIRE_EMAIL_VERIFICATION,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user, url }) => {
      sendEmail({ to: user.email, subject: 'Reset your password', react: ResetPassword({ url }) });
    },
  },
  emailVerification: {
    sendOnSignUp: env.REQUIRE_EMAIL_VERIFICATION,
    sendVerificationEmail: async ({ user, url }) => {
      sendEmail({ to: user.email, subject: 'Verify your email', react: VerifyEmail({ url }) });
    },
  },
  // The rate-limiter plugin already covers /api/auth.
  rateLimit: { enabled: false },
  advanced: {
    ipAddress: { ipAddressHeaders: [CLIENT_IP_HEADER] },
    // Better Auth turns this check off when NODE_ENV=test unless told otherwise.
    disableOriginCheck: false,
  },
  telemetry: { enabled: false },
  onAPIError: { throw: true },
  logger: {
    // Extra arguments can hold user data, so only errors are forwarded.
    log: (level, message, ...args) =>
      logger[level]({ err: args.find((arg) => arg instanceof Error) }, redact(message)),
  },
});
