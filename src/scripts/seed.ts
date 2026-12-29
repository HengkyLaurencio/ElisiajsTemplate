import { env } from '@common/config/env';
import { closeDatabases } from '@common/db';
import { db as catalogDb } from '@common/db/catalog';
import { products } from '@common/db/catalog/schema';
import { db } from '@common/db/main';
import { posts, user } from '@common/db/main/schema';
import { auth } from '@common/lib/auth';
import { logger } from '@common/lib/logger';
import { eq } from 'drizzle-orm';

if (env.NODE_ENV === 'production') throw new Error('Refusing to seed a production database');

const email = 'demo@example.com';
const rows = Array.from({ length: 25 }, (_, i) => i + 1);

let [demo] = await db.select({ id: user.id }).from(user).where(eq(user.email, email));
if (demo) {
  logger.info('Demo user and posts already seeded');
} else {
  const signUp = await auth.api.signUpEmail({
    body: { name: 'Demo', email, password: 'password1234' },
  });
  demo = { id: signUp.user.id };
  const authorId = demo.id;
  await db
    .insert(posts)
    .values(rows.map((n) => ({ title: `Post ${n}`, content: 'Sample content', authorId })));
  logger.info('Seeded the demo user and 25 posts');
}

// Checked on its own: the two databases cannot share a transaction.
const ownerId = demo.id;
if (await catalogDb.$count(products, eq(products.ownerId, ownerId))) {
  logger.info('Products already seeded');
} else {
  await catalogDb
    .insert(products)
    .values(rows.map((n) => ({ name: `Product ${n}`, priceCents: n * 1000, ownerId })));
  logger.info('Seeded 25 products');
}

await closeDatabases();
