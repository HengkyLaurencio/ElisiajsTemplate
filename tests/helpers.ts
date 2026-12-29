import { createApp } from '../src/app';

export const ORIGIN = 'http://localhost:5173';
export const PASSWORD = 'correct-horse-battery';

export const app = createApp({ global: 100_000, auth: 100_000 });

type Options = { method?: string; body?: unknown; cookie?: string };

export function request(path: string, { method = 'GET', body, cookie }: Options = {}) {
  const headers = new Headers({ origin: ORIGIN });
  if (cookie) headers.set('cookie', cookie);
  if (body !== undefined) headers.set('content-type', 'application/json');
  return app.handle(
    new Request(`http://localhost:3000${path}`, {
      method,
      headers,
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
  );
}

export const cookieOf = (response: Response) =>
  response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(';')[0])
    .join('; ');

export async function signUp(name = 'user') {
  const email = `${name}-${crypto.randomUUID()}@example.com`;
  const response = await request('/api/auth/sign-up/email', {
    method: 'POST',
    body: { name, email, password: PASSWORD },
  });
  const { user } = (await response.json()) as { user: { id: string } };
  return { id: user.id, email, cookie: cookieOf(response), status: response.status };
}
