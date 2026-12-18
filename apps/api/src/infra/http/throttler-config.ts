import type { ThrottlerModuleOptions } from '@nestjs/throttler';
import type { EnvService } from '@/infra/env/env.service';
import { resolveClientIp } from './client-ip';
import { AUTH_THROTTLER } from './rate-limit.constants';

export function buildThrottlerOptions(env: EnvService): ThrottlerModuleOptions {
  const ttl = env.get('AUTH_RATE_TTL_SECONDS') * 1000;
  const secret = env.get('BFF_SHARED_SECRET');
  const byClientIp = (req: Record<string, unknown>) => resolveClientIp(req as never, secret);

  return {
    throttlers: [
      { name: AUTH_THROTTLER, ttl, limit: env.get('AUTH_RATE_LIMIT'), getTracker: byClientIp },
    ],
  };
}
