import { applyDecorators, UseGuards, UseInterceptors } from '@nestjs/common';
import { AuthThrottlerGuard } from './auth-throttler.guard';
import { LoginFailureThrottleInterceptor } from './login-failure-throttle.interceptor';

/** Limite por IP do cliente (throttler `auth`): conta toda requisição. Opt-in por rota. */
export const AuthRateLimit = () => applyDecorators(UseGuards(AuthThrottlerGuard));

/** Para o login: o limite por IP (`auth`) mais o balde por e-mail, que conta só as falhas. */
export const LoginRateLimit = () =>
  applyDecorators(AuthRateLimit(), UseInterceptors(LoginFailureThrottleInterceptor));
