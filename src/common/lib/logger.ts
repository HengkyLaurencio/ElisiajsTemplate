import { env } from '@common/config/env';
import pino from 'pino';
import pretty from 'pino-pretty';

/** Removes Drizzle query parameters, the values MySQL quotes in its errors, and email addresses. */
export function redact(text: string): string {
  return (
    text
      .replace(/params: [\s\S]*/g, 'params: [REDACTED]')
      // Greedy, so a quote inside the value cannot end the redaction early.
      .replace(/(entry|value:?|near) '[\s\S]*'(?= (?:for|at) )/gi, "$1 '[REDACTED]'")
      .replace(/[^\s"'<>()=:,]+@[^\s"'<>()=:,]+/g, '[REDACTED_EMAIL]')
  );
}

/** Picks known fields, because database errors also carry `query`, `params` and `detail`. */
export function serializeError(error: unknown): unknown {
  if (!(error instanceof Error)) return typeof error === 'string' ? redact(error) : typeof error;

  // The stack repeats the message, so keep only its frames. Slicing by the message rather than
  // searching for "at" stops a crafted parameter from posing as a frame.
  const stack = error.stack ?? '';
  const messageAt = stack.indexOf(error.message);
  const frames =
    messageAt === -1 ? redact(stack) : stack.slice(messageAt + error.message.length).trimStart();

  return {
    type: error.name,
    message: redact(error.message),
    code: 'code' in error ? error.code : undefined,
    stack: frames,
    cause: error.cause === undefined ? undefined : serializeError(error.cause),
  };
}

const options: pino.LoggerOptions = {
  level: env.LOG_LEVEL,
  serializers: { err: serializeError },
};

export const logger =
  env.NODE_ENV === 'production' ? pino(options) : pino(options, pretty({ colorize: true }));
