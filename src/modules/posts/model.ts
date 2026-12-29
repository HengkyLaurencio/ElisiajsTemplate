import { posts } from '@common/db/main/schema';
import { createInsertSchema, createSelectSchema } from 'drizzle-typebox';
import { t, type UnwrapSchema } from 'elysia';

// PostgreSQL text cannot store NUL, so reject it here instead of failing with a 500.
const NO_NUL = '^[^\\u0000]*$';

// Kept in variables: inlining them into t.Pick makes type inference infinitely deep.
const insertSchema = createInsertSchema(posts, {
  title: t.String({ minLength: 1, maxLength: 200, pattern: NO_NUL }),
  content: t.String({ minLength: 1, maxLength: 50_000, pattern: NO_NUL }),
});
const selectSchema = createSelectSchema(posts, { createdAt: t.Date(), updatedAt: t.Date() });
const writable = t.Pick(insertSchema, ['title', 'content']);

export const PostModel = {
  params: t.Object({ id: t.String({ format: 'uuid' }) }),
  // The error handler needs `title` to name a number that is out of range.
  listQuery: t.Object({
    page: t.Integer({ title: 'page', minimum: 1, maximum: 1_000_000, default: 1 }),
    limit: t.Integer({ title: 'limit', minimum: 1, maximum: 100, default: 20 }),
  }),
  create: writable,
  update: t.Partial(writable, { minProperties: 1 }),
  post: selectSchema,
  list: t.Object({
    data: t.Array(selectSchema),
    page: t.Integer(),
    limit: t.Integer(),
    total: t.Integer(),
  }),
} as const;

export type PostModel = { [K in keyof typeof PostModel]: UnwrapSchema<(typeof PostModel)[K]> };
