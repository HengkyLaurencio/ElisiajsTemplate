# ElysiaJS template

REST API template built with Bun, ElysiaJS, Drizzle, PostgreSQL and Better Auth.

## Start

Requires Bun 1.4+ and PostgreSQL (or Docker).

```sh
bun install
cp .env.example .env        # then set BETTER_AUTH_SECRET
docker compose up -d db     # skip if you already run PostgreSQL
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
| `bun run db:generate`       | Create a migration from schema changes            |
| `bun run db:migrate`        | Apply migrations                                  |

The tests **empty every table** of their database. They use `TEST_DATABASE_URL`
(default `postgres://postgres:postgres@127.0.0.1:5432/app_test`) and refuse a name that does not
end in `_test`. Create it once: `docker compose exec db createdb -U postgres app_test`.

## Endpoints

| Path            | Notes                                                                             |
| --------------- | --------------------------------------------------------------------------------- |
| `/api/auth/*`   | Better Auth: sign-up, sign-in, session, password reset, email verification        |
| `/api/v1/posts` | Example CRUD. Reading is public, writing needs a session, changes are author-only |
| `/health`       | 200, or 503 when the database is unreachable                                      |
| `/docs`         | OpenAPI. Off in production unless `ENABLE_DOCS=true`                              |

Errors are always `{ code, message, details? }`. The one exception is a body over
`MAX_BODY_BYTES`: Bun rejects it with an empty 413 before the application runs.

## Structure

- `src/modules/<name>`: `index.ts` is the controller, `service.ts` the logic, `model.ts` the schemas.
- `src/common`: configuration, database, libraries and plugins shared by modules.
- `src/emails`: React Email templates.

`common` and `emails` cannot import modules, and a module reaches another only through
`@modules/<name>/service`. Biome enforces both.

To add a module, copy `src/modules/posts`, add its table to `src/common/db/schema`, run
`bun run db:generate`, and register the controller in `src/app.ts`.

## Before production

- Set `BETTER_AUTH_URL` to the public https URL, so that cookies are marked `Secure`.
- Set `TRUST_PROXY=true` only behind a proxy that appends to `X-Forwarded-For`. Without it, all
  clients behind a proxy share one rate limit. With it but no proxy, clients can forge their IP.
- Rate limits (100/min overall, 10/min for `/api/auth`) are counted per process. With several
  replicas, move the counters to a shared store.
- `/api/auth/get-session` counts towards the 10/min limit, so cache the session in the client.
- Without `RESEND_API_KEY`, production drops emails and logs a warning.
