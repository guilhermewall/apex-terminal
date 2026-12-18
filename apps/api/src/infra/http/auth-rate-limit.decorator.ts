import { applyDecorators, UseGuards } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { AuthThrottlerGuard } from './auth-throttler.guard';
import { LOGIN_THROTTLER } from './rate-limit.constants';

/** Limite por IP do cliente (throttler `auth`). Opt-in por rota, nunca global. */
export const AuthRateLimit = () =>
  applyDecorators(UseGuards(AuthThrottlerGuard), SkipThrottle({ [LOGIN_THROTTLER]: true }));

/** Para o login: o limite por IP (`auth`) mais o limite por e-mail (`login`). */
export const LoginRateLimit = () => applyDecorators(UseGuards(AuthThrottlerGuard));
