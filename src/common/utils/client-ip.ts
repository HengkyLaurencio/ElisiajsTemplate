import { env } from '@common/config/env';

type IpServer = { requestIP(request: Request): { address: string } | null } | null;

/**
 * X-Forwarded-For is client-controlled, so it is read only behind a trusted proxy, and only its
 * last entry, which is the one that proxy appended.
 */
export function clientIp(
  request: Request,
  server: IpServer,
  trustProxy: boolean = env.TRUST_PROXY,
): string | undefined {
  if (trustProxy) {
    const forwarded = request.headers.get('x-forwarded-for')?.split(',').at(-1)?.trim();
    if (forwarded) return forwarded;
  }
  return server?.requestIP(request)?.address;
}
