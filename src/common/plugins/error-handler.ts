import { logger } from '@common/lib/logger';
import { requestId } from '@common/plugins/request-logger';
import { DrizzleQueryError } from 'drizzle-orm';
import { Elysia, t, type ValidationError } from 'elysia';

/** Every error uses this shape. Better Auth already answers with the same `code` and `message`. */
export const errorSchema = t.Object({
  code: t.String(),
  message: t.String(),
  details: t.Optional(t.Array(t.Object({ field: t.String(), reason: t.String() }))),
});

/**
 * Elysia converts numbers in a query or path one property at a time, and an error from that step
 * has no path. The schema's `title` names the field in that case.
 */
function fieldName(path: string, error: Pick<ValidationError, 'type' | 'validator'>): string {
  if (path) return path.slice(1).replaceAll('/', '.');
  if (error.type !== 'property') return error.type;
  return 'title' in error.validator ? String(error.validator.title) : 'request';
}

// The database could not be reached, or did not answer in time.
const UNAVAILABLE = new Set([
  'ECONNREFUSED',
  'ECONNRESET',
  'ENOTFOUND',
  'EAI_AGAIN',
  'EPIPE',
  'ETIMEDOUT',
  'CONNECT_TIMEOUT',
  'CONNECTION_CLOSED',
  'CONNECTION_DESTROYED',
  'QUERY_TIMEOUT',
  'PROTOCOL_CONNECTION_LOST',
]);

const isDatabaseUnavailable = (error: unknown) =>
  error instanceof DrizzleQueryError &&
  error.cause !== undefined &&
  'code' in error.cause &&
  UNAVAILABLE.has(String(error.cause.code));

export const errorHandler = new Elysia({ name: 'error-handler' }).onError(
  { as: 'global' },
  ({ code, error, request, status }) => {
    // Thrown by a service with status(...): already in the final shape.
    if (typeof code === 'number') return;

    if (code === 'VALIDATION' && error.type !== 'response') {
      return status(400, {
        code: 'VALIDATION_ERROR',
        message: 'Invalid request',
        // Never include `value` or `found`: they echo the input.
        details: error.all.map((issue) => ({
          field: fieldName(issue.path, error),
          reason: issue.message,
        })),
      });
    }
    if (code === 'PARSE') {
      return status(400, { code: 'INVALID_BODY', message: 'Request body could not be parsed' });
    }
    if (code === 'INVALID_COOKIE_SIGNATURE') {
      return status(400, { code: 'INVALID_COOKIE', message: 'Invalid cookie signature' });
    }
    if (code === 'NOT_FOUND') {
      return status(404, { code: 'NOT_FOUND', message: 'Route not found' });
    }

    // A response that breaks its own schema carries the whole payload, so log only its fields.
    if (code === 'VALIDATION') {
      logger.error(
        { requestId: requestId(request), fields: error.all.map((issue) => issue.path) },
        'Response validation failed',
      );
    } else {
      logger.error({ requestId: requestId(request), err: error }, 'Unhandled error');
    }
    if (isDatabaseUnavailable(error)) {
      return status(503, { code: 'DATABASE_UNAVAILABLE', message: 'Database unavailable' });
    }
    return status(500, { code: 'INTERNAL_SERVER_ERROR', message: 'Internal server error' });
  },
);
