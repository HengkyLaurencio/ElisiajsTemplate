# ElysiaJS template

REST API template built with Bun, ElysiaJS, Drizzle, PostgreSQL, MySQL and Better Auth.

## Start

Requires Bun 1.4+ and PostgreSQL and MySQL 8 (or Docker).

```sh
bun install
cp .env.example .env        # then set BETTER_AUTH_SECRET
docker compose up -d db catalog-db   # skip if you already run both
bun run db:migrate
bun run db:seed             # optional: demo@example.com / password1234
bun run dev
```

The API listens on http://localhost:3000 and its documentation is at `/docs`.

To run everything in containers: `docker compose up --build`.

## Commands

| Command                     | Purpose                                           |
| --------------------------- | ------------------------------------------------- |
| `bun run dev`               | Start with reload                                 |
| `bun run lint` / `lint:fix` | Check, or fix, style and import boundaries        |
| `bun run typecheck`         | Check types                                       |
| `bun run test`              | Run the tests                                     |
| `bun run build` / `start`   | Bundle to `dist/`, then run it in production mode |
| `bun run db:generate`       | Create migrations from schema changes             |
| `bun run db:migrate`        | Apply the migrations of every database            |

The tests **empty every table** of their databases, and refuse a name that does not end in `_test`.
They use `TEST_DATABASE_URL` and `TEST_CATALOG_DATABASE_URL`, which default to `app_test` and
`catalog_test` on the Compose servers. Create both once:

```sh
docker compose exec db createdb -U postgres app_test
docker compose exec catalog-db mysql -pmysql -e "create database catalog_test"
```

## Endpoints

| Path               | Notes                                                                                         |
| ------------------ | --------------------------------------------------------------------------------------------- |
| `/api/auth/*`      | Better Auth: sign-up, sign-in, session, password reset, email verification                    |
| `/api/v1/posts`    | Example CRUD. Reading is public, writing needs a session, changes are author-only             |
| `/api/v1/products` | The same CRUD, stored in MySQL                                                                |
| `/health`          | Readiness: 200 (`ok`, or `degraded` without `catalog`), 503 without `main` or during shutdown |
| `/health/live`     | Liveness: 200 while the process answers, whatever the databases do                            |
| `/docs`            | OpenAPI. Off in production unless `ENABLE_DOCS=true`                                          |

Errors are always `{ code, message, details? }`. A database that cannot be reached, or stays silent
for about 15 seconds, gives a 503 `DATABASE_UNAVAILABLE`. The one exception is a body over
`MAX_BODY_BYTES`: Bun rejects it with an empty 413 before the application runs.

## Structure

- `src/modules/<name>`: `index.ts` is the controller, `service.ts` the logic, `model.ts` the schemas.
- `src/common`: configuration, database, libraries and plugins shared by modules.
- `src/emails`: React Email templates.

`common` and `emails` cannot import modules, and a module reaches another only through
`@modules/<name>/service`. Biome enforces both.

To add a module, copy `src/modules/posts`, add its table to `src/common/db/<database>/schema`, run
`bun run db:generate`, and register the controller in `src/app.ts`.

## Databases

Each folder of `src/common/db` with a schema is one database, connected at the same time as the others:

| Database  | Provider   | Holds              | Variable               |
| --------- | ---------- | ------------------ | ---------------------- |
| `main`    | PostgreSQL | Users, auth, posts | `DATABASE_URL`         |
| `catalog` | MySQL      | Products (example) | `CATALOG_DATABASE_URL` |

A service picks its database by import: `import { db } from '@common/db/catalog'`.

To add one, copy `src/common/db/main` (PostgreSQL) or `catalog` (MySQL) and its
`drizzle.<name>.config.ts`, then add its variables to `env.ts`, its entry to `databases` in
`src/common/db/index.ts`, its check to `src/modules/health` and its `db:generate:<name>` script.
Another provider needs one more file in `src/common/db/drivers` that returns the same
`{ db, ping, close, migrate }`.

To remove `catalog`, delete `src/common/db/catalog`, `src/modules/products`, `drizzle/catalog`,
`drizzle.catalog.config.ts` and `tests/products.test.ts`, then follow the type errors. Finish with
`catalog-db` in Compose, `mysql` in CI, and the `mysql2` dependency.

What two databases cannot share:

- Foreign keys and joins. `products.owner_id` is a plain value, and deleting a user leaves the
  products in place.
- Transactions. A failure between two writes leaves the first one applied.
- Migrations. They run in order and stop at the first failure. MySQL also cannot roll back DDL, so
  keep each of its migrations to one change.

## Before production

- Connect to a remote MySQL over TLS: `?ssl={"rejectUnauthorized":true}`, never
  `allowPublicKeyRetrieval`.
- Keep replicas x `DATABASE_POOL_MAX` below the connection limit of the server, and the same for
  `CATALOG_DATABASE_POOL_MAX`.
- Point the liveness probe at `/health/live` and the load balancer at `/health`. Set
  `SHUTDOWN_DELAY_MS` to the time the load balancer needs to notice a 503, and allow the container
  at least 5 seconds more before it is killed.
- Set `BETTER_AUTH_URL` to the public https URL and `CORS_ORIGIN` to the origins of your clients. In
  production the application refuses to start without them.
- Replace every password of `.env.example`. Compose sets them only when it creates the volumes, and
  the application uses the `app` user, not the superuser.
- Connect to a remote PostgreSQL with `?sslmode=verify-full`. `require` does not check the certificate.
- Set `TRUST_PROXY=true` only behind a proxy that appends to `X-Forwarded-For`. Without it, all
  clients behind a proxy share one rate limit. With it but no proxy, clients can forge their IP.
- Rate limits (100/min overall, 10/min for `/api/auth`) are counted per process. With several
  replicas, move the counters to a shared store.
- `/api/auth/get-session` counts towards the 10/min limit, so cache the session in the client.
- Without `RESEND_API_KEY`, production drops emails and logs a warning.
