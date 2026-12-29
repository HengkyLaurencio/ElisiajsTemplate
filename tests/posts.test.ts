import { beforeAll, describe, expect, test } from 'bun:test';
import { db } from '@common/db/main';
import { posts } from '@common/db/main/schema';
import { request, signUp } from './helpers';

type Post = { id: string; title: string; content: string; authorId: string; createdAt: string };
type List = { data: Post[]; page: number; limit: number; total: number };

const PATH = '/api/v1/posts';
const input = { title: 'Hello', content: 'World' };

let owner: Awaited<ReturnType<typeof signUp>>;
let stranger: Awaited<ReturnType<typeof signUp>>;

beforeAll(async () => {
  [owner, stranger] = await Promise.all([signUp('owner'), signUp('stranger')]);
});

const create = async (): Promise<Post> => {
  const response = await request(PATH, { method: 'POST', body: input, cookie: owner.cookie });
  expect(response.status).toBe(201);
  return (await response.json()) as Post;
};

describe('posts CRUD', () => {
  test('creates, reads, updates and deletes', async () => {
    const post = await create();
    expect(post).toMatchObject({ ...input, authorId: owner.id });

    const path = `${PATH}/${post.id}`;
    expect(await (await request(path)).json()).toEqual(post);

    const updated = await request(path, {
      method: 'PATCH',
      body: { title: 'Changed' },
      cookie: owner.cookie,
    });
    expect(updated.status).toBe(200);
    expect(await updated.json()).toMatchObject({ title: 'Changed', content: 'World' });

    const deleted = await request(path, { method: 'DELETE', cookie: owner.cookie });
    expect(deleted.status).toBe(204);
    expect((await request(path)).status).toBe(404);
  });

  test('ignores an authorId sent by the client', async () => {
    const response = await request(PATH, {
      method: 'POST',
      body: { ...input, authorId: stranger.id },
      cookie: owner.cookie,
    });
    expect(await response.json()).toMatchObject({ authorId: owner.id });
  });
});

describe('posts access', () => {
  test('writing requires a session', async () => {
    const { id } = await create();
    for (const [method, path, body] of [
      ['POST', PATH, input],
      ['PATCH', `${PATH}/${id}`, input],
      ['DELETE', `${PATH}/${id}`, undefined],
    ] as const) {
      expect((await request(path, { method, body })).status).toBe(401);
    }
  });

  test('only the author can update or delete', async () => {
    const { id } = await create();
    const path = `${PATH}/${id}`;
    const { cookie } = stranger;
    expect((await request(path, { method: 'PATCH', body: input, cookie })).status).toBe(403);
    expect((await request(path, { method: 'DELETE', cookie })).status).toBe(403);
    expect((await request(path)).status).toBe(200);
  });

  test('answers 404 for a post that does not exist', async () => {
    const path = `${PATH}/${crypto.randomUUID()}`;
    const { cookie } = owner;
    expect((await request(path)).status).toBe(404);
    expect((await request(path, { method: 'PATCH', body: input, cookie })).status).toBe(404);
    expect((await request(path, { method: 'DELETE', cookie })).status).toBe(404);
  });
});

describe('posts pagination', () => {
  test('pages through ties on createdAt without gaps or repeats', async () => {
    await db.delete(posts);
    const createdAt = new Date();
    await db
      .insert(posts)
      .values(Array.from({ length: 25 }, () => ({ ...input, authorId: owner.id, createdAt })));
    await db.insert(posts).values({
      ...input,
      title: 'Newest',
      authorId: owner.id,
      createdAt: new Date(createdAt.getTime() + 1000),
    });

    const first = (await (await request(PATH)).json()) as List;
    expect(first).toMatchObject({ page: 1, limit: 20, total: 26 });
    expect(first.data).toHaveLength(20);
    expect(first.data[0]?.title).toBe('Newest');

    const second = (await (await request(`${PATH}?page=2&limit=20`)).json()) as List;
    expect(second.data).toHaveLength(6);

    const ids = [...first.data, ...second.data].map((post) => post.id);
    expect(new Set(ids).size).toBe(26);
    expect(ids.slice(1)).toEqual(ids.slice(1).sort().reverse());
  });

  test.each([
    ['page=0', 'page'],
    ['limit=0', 'limit'],
    ['limit=101', 'limit'],
    ['limit=abc', 'limit'],
    ['page=1e300', 'page'],
    ['page=1.5', 'page'],
  ])('rejects %s and names the field', async (query, field) => {
    const response = await request(`${PATH}?${query}`);
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ details: [{ field }] });
  });
});

describe('posts validation', () => {
  const send = (body: unknown) => request(PATH, { method: 'POST', body, cookie: owner.cookie });

  test('reports field and reason without echoing the input', async () => {
    const response = await send({ title: 'x'.repeat(201), content: { secret: 'do-not-echo' } });
    expect(response.status).toBe(400);
    const text = await response.text();
    expect(text).not.toContain('do-not-echo');
    expect(text).not.toContain('xxx');
    const { code, details } = JSON.parse(text);
    expect(code).toBe('VALIDATION_ERROR');
    expect(details.map((d: { field: string }) => d.field)).toEqual(
      expect.arrayContaining(['title', 'content']),
    );
    for (const detail of details) expect(Object.keys(detail).sort()).toEqual(['field', 'reason']);
  });

  test('rejects NUL characters and an empty update', async () => {
    expect((await send({ title: 'a\u0000b', content: 'c' })).status).toBe(400);
    const { id } = await create();
    const response = await request(`${PATH}/${id}`, {
      method: 'PATCH',
      body: {},
      cookie: owner.cookie,
    });
    expect(response.status).toBe(400);
  });

  test('rejects an id that is not a UUID', async () => {
    expect((await request(`${PATH}/123`)).status).toBe(400);
  });

  test('rejects malformed JSON', async () => {
    const response = await send('{"title":');
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ code: 'INVALID_BODY' });
  });
});
