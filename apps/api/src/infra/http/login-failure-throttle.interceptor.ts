import { ErrorCode } from '@apex/contracts';
import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { catchError, finalize, type Observable, throwError } from 'rxjs';
import { RateLimitedError } from './auth-throttler.guard';
import { DomainErrorHttpException } from './domain-error-http.exception';
import { LoginFailureLimiter, normalizeLoginEmail } from './login-failure-limiter';

/**
 * Balde por e-mail do login: reserva uma vaga antes do handler (429 se o e-mail já esgotou as
 * falhas da janela) e devolve a vaga quando o resultado não é INVALID_CREDENTIALS (login certo,
 * validação, erro inesperado, requisição abortada). Corpo sem e-mail (a validação vai recusar)
 * não toca o balde; o limite por IP (`auth`) segue valendo à parte.
 */
@Injectable()
export class LoginFailureThrottleInterceptor implements NestInterceptor {
  constructor(private readonly limiter: LoginFailureLimiter) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = context.switchToHttp();
    const email = normalizeLoginEmail(http.getRequest<Request>().body);
    if (!email) return next.handle();

    const reservation = this.limiter.tryReserve(email, Date.now());
    if (!reservation.reserved) {
      http.getResponse<Response>().setHeader('Retry-After', reservation.retryAfterSeconds);
      return throwError(() => new DomainErrorHttpException(new RateLimitedError()));
    }

    let failedCredentials = false;
    return next.handle().pipe(
      catchError((error: unknown) => {
        failedCredentials =
          error instanceof DomainErrorHttpException &&
          error.domainError.code === ErrorCode.INVALID_CREDENTIALS;
        return throwError(() => error);
      }),
      finalize(() => {
        if (!failedCredentials) this.limiter.refund(email, Date.now());
      }),
    );
  }
}
