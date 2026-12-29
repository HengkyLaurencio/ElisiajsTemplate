import { char, datetime, index, int, mysqlTable, varchar } from 'drizzle-orm/mysql-core';

const now = () => new Date();

// MySQL has no RETURNING, so the application generates the id and the timestamps.
export const products = mysqlTable(
  'products',
  {
    id: char('id', { length: 36 })
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    name: varchar('name', { length: 200 }).notNull(),
    priceCents: int('price_cents').notNull(),
    // A user of the main database. No foreign key can span two databases, so deleting that user
    // leaves the product in place.
    ownerId: varchar('owner_id', { length: 64 }).notNull(),
    createdAt: datetime('created_at', { fsp: 3 }).notNull().$defaultFn(now),
    updatedAt: datetime('updated_at', { fsp: 3 }).notNull().$defaultFn(now),
  },
  (table) => [
    index('products_owner_id_idx').on(table.ownerId),
    index('products_created_at_id_idx').on(table.createdAt, table.id),
  ],
);
