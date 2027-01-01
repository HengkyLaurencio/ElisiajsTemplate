import { afterAll, beforeAll, expect, test } from 'bun:test';
import { connect, createServer, type Server, type Socket } from 'node:net';
import { connectMysql } from '@common/db/drivers/mysql';
import { connectPostgres } from '@common/db/drivers/postgres';
import { errorHandler } from '@common/plugins/error-handler';
import { sql } from 'drizzle-orm';
import { Elysia } from 'elysia';

// A proxy that can stop forwarding while its connections stay open, like a frozen server.
let frozen = false;
const servers: Server[] = [];
const sockets: Socket[] = [];

async function proxied(target: string): Promise<string> {
  const url = new URL(target);
  const { hostname } = url;
  const port = Number(url.port);
  const server = createServer((client) => {
    const upstream = connect(port, hostname);
    sockets.push(client, upstream);
    client.on('data', (data) => frozen || upstream.write(data));
    upstream.on('data', (data) => frozen || client.write(data));
    for (const socket of [client, upstream]) socket.on('error', () => {});
    client.on('close', () => upstream.destroy());
  });
  servers.push(server);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('No port');
  url.port = String(address.port);
  return url.href;
}

const options = { poolMax: 1, schema: {}, migrationsFolder: '' };
let postgres: ReturnType<typeof connectPostgres>;
let mysql: ReturnType<typeof connectMysql>;

beforeAll(async () => {
  const { DATABASE_URL = '', CATALOG_DATABASE_URL = '' } = process.env;
  postgres = connectPostgres({ ...options, url: await proxied(DATABASE_URL) });
  mysql = connectMysql({ ...options, url: await proxied(CATALOG_DATABASE_URL) });
});

afterAll(() => {
  for (const socket of sockets) socket.destroy();
  for (const server of servers) server.close();
});

test('a frozen database gives 503 in bounded time, then recovers', async () => {
  const app = new Elysia()
    .use(errorHandler)
    .get('/postgres', async () => {
      await postgres.db.execute(sql`select 1`);
    })
    .get('/mysql', async () => {
      await mysql.db.execute(sql`select 1`);
    });
  const get = async (path: string) =>
    (await app.handle(new Request(`http://localhost${path}`))).status;

  // Opens the connections first: a frozen new connection is the easy case.
  expect(await Promise.all([get('/postgres'), get('/mysql')])).toEqual([200, 200]);

  frozen = true;
  const start = performance.now();
  // The second query of each database has to wait, as the pool holds one connection.
  const paths = ['/postgres', '/postgres', '/mysql', '/mysql'];
  expect(await Promise.all(paths.map(get))).toEqual([503, 503, 503, 503]);
  expect(performance.now() - start).toBeLessThan(18_000);

  frozen = false;
  expect(await Promise.all([get('/postgres'), get('/mysql')])).toEqual([200, 200]);
}, 40_000);
