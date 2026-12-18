import { ErrorCode } from '@apex/contracts';
import { DomainError } from '@/core/errors/domain-error';

export class InvalidRefreshTokenError extends DomainError {
  readonly code = ErrorCode.INVALID_REFRESH_TOKEN;

  constructor() {
    super('Sessão inválida. Faça login novamente.');
  }
}
