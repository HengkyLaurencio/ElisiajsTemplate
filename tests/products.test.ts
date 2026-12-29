import { beforeAll, describe, expect, test } from 'bun:test';
import { db } from '@common/db/catalog';
import { products } from '@common/db/catalog/schema';
import { request, signUp } from './helpers';

type Product = { id: string; name: string; priceCents: number; ownerId: string; createdAt: string };

const PATH = '/api/v1/products';
const input = { name: 'Kopi ☕', priceCents: 25_000 };

let owner: Awaited<ReturnType<typeof signUp>>;
let stranger: Awaited<ReturnType<typeof signUp>>;

beforeAll(async () => {
  [owner, stranger] = await Promise.all([signUp('owner'), signUp('stranger')]);
});

const create = async (): Promise<Product> => {
  const response = await request(PATH, { method: 'POST', body: input, cookie: owner.cookie });
  expect(response.status).toBe(201);
  return (await response.json()) as Product;
};

describe('products, stored in MySQL', () => {
  test('creates, reads, updates and deletes', async () => {
    const product = await create();
    expect(product).toMatchObject({ ...input, ownerId: owner.id });
    // Catches a time zone shift between the application and MySQL.
    expect(Math.abs(Date.now() - Date.parse(product.createdAt))).toBeLessThan(60_000);

    const path = `${PATH}/${product.id}`;
    expect(await (await request(path)).json()).toEqual(product);

    const updated = await request(path, {
      method: 'PATCH',
      body: { priceCents: 0 },
      cookie: owner.cookie,
    });
    expect(updated.status).toBe(200);
    expect(await updated.json()).toMatchObject({ name: input.name, priceCents: 0 });

    expect((await request(path, { method: 'DELETE', cookie: owner.cookie })).status).toBe(204);
    expect((await request(path)).status).toBe(404);
  });

  test('writing requires a session, and changes require the owner', async () => {
    const path = `${PATH}/${(await create()).id}`;
    const { cookie } = stranger;
    expect((await request(PATH, { method: 'POST', body: input })).status).toBe(401);
    expect((await request(path, { method: 'PATCH', body: input })).status).toBe(401);
    expect((await request(path, { method: 'DELETE' })).status).toBe(401);
    expect((await request(path, { method: 'PATCH', body: input, cookie })).status).toBe(403);
    expect((await request(path, { method: 'DELETE', cookie })).status).toBe(403);
    expect((await request(path)).status).toBe(200);
  });

  test('pages through ties on createdAt without gaps or repeats', async () => {
    await db.delete(products);
    const createdAt = new Date();
    await db
      .insert(products)
      .values(Array.from({ length: 5 }, () => ({ ...input, ownerId: owner.id, createdAt })));

    const pages = await Promise.all(
      [1, 2].map(async (page) => {
        const response = await request(`${PATH}?page=${page}&limit=3`);
        return (await response.json()) as { data: Product[]; total: number };
      }),
    );
    expect(pages.map(({ data, total }) => [data.length, total])).toEqual([
      [3, 5],
      [2, 5],
    ]);
    expect(new Set(pages.flatMap(({ data }) => data.map(({ id }) => id))).size).toBe(5);
  });

  test.each([{ priceCents: -1 }, { priceCents: 1.5 }, { priceCents: 2 ** 31 }, { name: '' }])(
    'rejects %p',
    async (change) => {
      const body = { ...input, ...change };
      const response = await request(PATH, { method: 'POST', body, cookie: owner.cookie });
      expect(response.status).toBe(400);
    },
  );
});
