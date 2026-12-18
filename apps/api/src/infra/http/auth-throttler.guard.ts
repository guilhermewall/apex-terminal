import { ErrorCode } from '@apex/contracts';
import { type ExecutionContext, Injectable } from '@nestjs/common';
import { ThrottlerGuard, type ThrottlerLimitDetail } from '@nestjs/throttler';
import type { Response } from 'express';
import { DomainError } from '@/core/errors/domain-error';
import { DomainErrorHttpException } from './domain-error-http.exception';

export class RateLimitedError extends DomainError {
  readonly code = ErrorCode.RATE_LIMITED;

  constructor() {
    super('Muitas tentativas. Aguarde um instante e tente novamente.');
  }
}

/**
 * Troca o corpo pelo formato único e expõe o `Retry-After` padrão (o ThrottlerGuard só define
 * `Retry-After-auth`, com o sufixo do throttler nomeado).
 */
@Injectable()
export class AuthThrottlerGuard extends ThrottlerGuard {
  protected override throwThrottlingException(
    context: ExecutionContext,
    detail: ThrottlerLimitDetail,
  ): Promise<void> {
    context
      .switchToHttp()
      .getResponse<Response>()
      .setHeader('Retry-After', detail.timeToBlockExpire);
    throw new DomainErrorHttpException(new RateLimitedError());
  }
}
