import { env } from '@common/config/env';
import { client, db } from '@common/db';
import { posts, user } from '@common/db/schema';
import { auth } from '@common/lib/auth';
import { logger } from '@common/lib/logger';
import { eq } from 'drizzle-orm';

if (env.NODE_ENV === 'production') throw new Error('Refusing to seed a production database');

const email = 'demo@example.com';

if (await db.$count(user, eq(user.email, email))) {
  logger.info('Already seeded');
} else {
  const { user: demo } = await auth.api.signUpEmail({
    body: { name: 'Demo', email, password: 'password1234' },
  });
  await db.insert(posts).values(
    Array.from({ length: 25 }, (_, i) => ({
      title: `Post ${i + 1}`,
      content: 'Sample content',
      authorId: demo.id,
    })),
  );
  logger.info('Seeded the demo user and 25 posts');
}

await client.end();
