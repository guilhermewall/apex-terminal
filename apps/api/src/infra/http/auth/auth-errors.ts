import { ErrorCode } from '@apex/contracts';
import { DomainError } from '@/core/errors/domain-error';

export class UnauthenticatedError extends DomainError {
  readonly code = ErrorCode.UNAUTHENTICATED;

  constructor() {
    super('Autenticação necessária.');
  }
}

/** O front depende deste code (distinto de UNAUTHENTICATED) para tentar o refresh. */
export class TokenExpiredError extends DomainError {
  readonly code = ErrorCode.TOKEN_EXPIRED;

  constructor() {
    super('Sua sessão expirou.');
  }
}
