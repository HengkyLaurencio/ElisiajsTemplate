import { db } from '@common/db/catalog';
import { products } from '@common/db/catalog/schema';
import { desc, eq } from 'drizzle-orm';
import { status } from 'elysia';
import type { ProductModel } from './model';

export abstract class ProductService {
  static async list({ page, limit }: ProductModel['listQuery']): Promise<ProductModel['list']> {
    const [data, total] = await Promise.all([
      db
        .select()
        .from(products)
        .orderBy(desc(products.createdAt), desc(products.id))
        .limit(limit)
        .offset((page - 1) * limit),
      db.$count(products),
    ]);
    return { data, page, limit, total };
  }

  static async get(id: string): Promise<ProductModel['product']> {
    const [product] = await db.select().from(products).where(eq(products.id, id));
    if (!product) throw status(404, { code: 'NOT_FOUND', message: 'Product not found' });
    return product;
  }

  static async create(
    ownerId: string,
    input: ProductModel['create'],
  ): Promise<ProductModel['product']> {
    const [inserted] = await db
      .insert(products)
      .values({ ...input, ownerId })
      .$returningId();
    if (!inserted) throw new Error('Insert returned no id');
    return ProductService.get(inserted.id);
  }

  static async update(
    id: string,
    userId: string,
    input: ProductModel['update'],
  ): Promise<ProductModel['product']> {
    await ProductService.assertOwner(id, userId);
    await db
      .update(products)
      .set({ ...input, updatedAt: new Date() })
      .where(eq(products.id, id));
    return ProductService.get(id);
  }

  static async remove(id: string, userId: string): Promise<void> {
    await ProductService.assertOwner(id, userId);
    await db.delete(products).where(eq(products.id, id));
  }

  private static async assertOwner(id: string, userId: string): Promise<void> {
    const product = await ProductService.get(id);
    if (product.ownerId !== userId) {
      throw status(403, { code: 'FORBIDDEN', message: 'Only the owner can change this product' });
    }
  }
}
