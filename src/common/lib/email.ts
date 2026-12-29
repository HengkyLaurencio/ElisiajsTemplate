import { env } from '@common/config/env';
import { logger } from '@common/lib/logger';
import type { ReactElement } from 'react';
import { render } from 'react-email';
import { Resend } from 'resend';

type Email = { to: string; subject: string; react: ReactElement };

const resend = env.RESEND_API_KEY ? new Resend(env.RESEND_API_KEY) : undefined;

async function deliver({ to, subject, react }: Email): Promise<void> {
  if (!resend) {
    if (env.NODE_ENV === 'production') {
      logger.warn({ subject }, 'RESEND_API_KEY is not set, email dropped');
    } else {
      // Development only: the body contains sign-in and reset links.
      logger.info({ to, subject, text: await render(react, { plainText: true }) }, 'Email');
    }
    return;
  }

  const [html, text] = await Promise.all([render(react), render(react, { plainText: true })]);
  const { error } = await resend.emails.send({ from: env.EMAIL_FROM, to, subject, html, text });
  if (error) logger.error({ subject, reason: error.name }, 'Email delivery failed');
}

/**
 * Returns nothing on purpose: awaiting delivery would reveal, through the response time,
 * whether an address is registered.
 * shortcut: a mail in flight is lost if the process stops, add a queue when that matters.
 */
export function sendEmail(email: Email): void {
  deliver(email).catch((err) => logger.error({ err, subject: email.subject }, 'Email failed'));
}
