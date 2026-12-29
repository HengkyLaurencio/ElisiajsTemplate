import { products } from '@common/db/catalog/schema';
import { createInsertSchema, createSelectSchema } from 'drizzle-typebox';
import { t, type UnwrapSchema } from 'elysia';

// Kept in variables: inlining them into t.Pick makes type inference infinitely deep.
const insertSchema = createInsertSchema(products, {
  name: t.String({ minLength: 1, maxLength: 200 }),
  priceCents: t.Integer({ minimum: 0, maximum: 2_147_483_647 }),
});
const selectSchema = createSelectSchema(products, { createdAt: t.Date(), updatedAt: t.Date() });
const writable = t.Pick(insertSchema, ['name', 'priceCents']);

export const ProductModel = {
  params: t.Object({ id: t.String({ format: 'uuid' }) }),
  // The error handler needs `title` to name a number that is out of range.
  listQuery: t.Object({
    page: t.Integer({ title: 'page', minimum: 1, maximum: 1_000_000, default: 1 }),
    limit: t.Integer({ title: 'limit', minimum: 1, maximum: 100, default: 20 }),
  }),
  create: writable,
  update: t.Partial(writable, { minProperties: 1 }),
  product: selectSchema,
  list: t.Object({
    data: t.Array(selectSchema),
    page: t.Integer(),
    limit: t.Integer(),
    total: t.Integer(),
  }),
} as const;

export type ProductModel = {
  [K in keyof typeof ProductModel]: UnwrapSchema<(typeof ProductModel)[K]>;
};
