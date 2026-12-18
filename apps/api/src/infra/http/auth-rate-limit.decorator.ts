import { applyDecorators, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AuthThrottlerGuard } from './auth-throttler.guard';
import { AUTH_RATE_LIMIT, AUTH_RATE_TTL_MS, AUTH_THROTTLER } from './rate-limit.constants';

/** Aplica o throttler `auth` (10/min por IP) à rota. Opt-in: nunca é global. */
export const AuthRateLimit = () =>
  applyDecorators(
    UseGuards(AuthThrottlerGuard),
    Throttle({ [AUTH_THROTTLER]: { limit: AUTH_RATE_LIMIT, ttl: AUTH_RATE_TTL_MS } }),
  );
