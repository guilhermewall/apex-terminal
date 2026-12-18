import { ErrorCode } from '@apex/contracts';
import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { catchError, type Observable, throwError } from 'rxjs';
import { RateLimitedError } from './auth-throttler.guard';
import { DomainErrorHttpException } from './domain-error-http.exception';
import { LoginFailureLimiter, normalizeLoginEmail } from './login-failure-limiter';

/**
 * Balde por e-mail do login: recusa com 429 quando o e-mail já tem falhas demais na janela e,
 * depois do handler, registra a falha só se a resposta for INVALID_CREDENTIALS. Corpo sem e-mail
 * (a validação vai recusar) não toca o balde; o limite por IP (`auth`) segue valendo à parte.
 */
@Injectable()
export class LoginFailureThrottleInterceptor implements NestInterceptor {
  constructor(private readonly limiter: LoginFailureLimiter) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = context.switchToHttp();
    const email = normalizeLoginEmail(http.getRequest<Request>().body);
    if (!email) return next.handle();

    const retryAfter = this.limiter.retryAfterSeconds(email, Date.now());
    if (retryAfter !== null) {
      http.getResponse<Response>().setHeader('Retry-After', retryAfter);
      return throwError(() => new DomainErrorHttpException(new RateLimitedError()));
    }

    return next.handle().pipe(
      catchError((error: unknown) => {
        if (
          error instanceof DomainErrorHttpException &&
          error.domainError.code === ErrorCode.INVALID_CREDENTIALS
        ) {
          this.limiter.recordFailure(email, Date.now());
        }
        return throwError(() => error);
      }),
    );
  }
}
