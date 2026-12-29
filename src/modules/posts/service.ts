import { db } from '@common/db/main';
import { posts } from '@common/db/main/schema';
import { desc, eq } from 'drizzle-orm';
import { status } from 'elysia';
import type { PostModel } from './model';

const notFound = () => status(404, { code: 'NOT_FOUND', message: 'Post not found' });

export abstract class PostService {
  static async list({ page, limit }: PostModel['listQuery']): Promise<PostModel['list']> {
    const [data, total] = await Promise.all([
      db
        .select()
        .from(posts)
        .orderBy(desc(posts.createdAt), desc(posts.id))
        .limit(limit)
        .offset((page - 1) * limit),
      db.$count(posts),
    ]);
    return { data, page, limit, total };
  }

  static async get(id: string): Promise<PostModel['post']> {
    const [post] = await db.select().from(posts).where(eq(posts.id, id));
    if (!post) throw notFound();
    return post;
  }

  static async create(authorId: string, input: PostModel['create']): Promise<PostModel['post']> {
    const [post] = await db
      .insert(posts)
      .values({ ...input, authorId })
      .returning();
    if (!post) throw new Error('Insert returned no row');
    return post;
  }

  static async update(
    id: string,
    userId: string,
    input: PostModel['update'],
  ): Promise<PostModel['post']> {
    await PostService.assertOwner(id, userId);
    const [post] = await db
      .update(posts)
      .set({ ...input, updatedAt: new Date() })
      .where(eq(posts.id, id))
      .returning();
    // Deleted between the ownership check and the update.
    if (!post) throw notFound();
    return post;
  }

  static async remove(id: string, userId: string): Promise<void> {
    await PostService.assertOwner(id, userId);
    await db.delete(posts).where(eq(posts.id, id));
  }

  private static async assertOwner(id: string, userId: string): Promise<void> {
    const post = await PostService.get(id);
    if (post.authorId !== userId) {
      throw status(403, { code: 'FORBIDDEN', message: 'Only the author can change this post' });
    }
  }
}
