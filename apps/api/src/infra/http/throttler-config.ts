import type { ThrottlerModuleOptions } from '@nestjs/throttler';
import type { EnvService } from '@/infra/env/env.service';
import { resolveClientIp } from './client-ip';
import { AUTH_THROTTLER, LOGIN_THROTTLER } from './rate-limit.constants';

/** Mesmo e-mail com caixa ou espaços diferentes cai no mesmo balde. */
export function normalizeEmail(body: unknown): string | undefined {
  const email = (body as { email?: unknown } | null | undefined)?.email;
  if (typeof email !== 'string') return undefined;
  const normalized = email.trim().toLowerCase();
  return normalized === '' ? undefined : normalized;
}

export function buildThrottlerOptions(env: EnvService): ThrottlerModuleOptions {
  const ttl = env.get('AUTH_RATE_TTL_SECONDS') * 1000;
  const secret = env.get('BFF_SHARED_SECRET');
  const byClientIp = (req: Record<string, unknown>) => resolveClientIp(req as never, secret);

  return {
    throttlers: [
      { name: AUTH_THROTTLER, ttl, limit: env.get('AUTH_RATE_LIMIT'), getTracker: byClientIp },
      {
        name: LOGIN_THROTTLER,
        ttl,
        limit: env.get('LOGIN_EMAIL_RATE_LIMIT'),
        // Sem e-mail no corpo (a validação vai recusar) cai no IP, para não virar um balde único.
        getTracker: (req) => {
          const email = normalizeEmail((req as { body?: unknown }).body);
          return email ? `email:${email}` : byClientIp(req);
        },
      },
    ],
  };
}
