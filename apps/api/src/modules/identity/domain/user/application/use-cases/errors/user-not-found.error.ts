import { ErrorCode } from '@apex/contracts';
import { DomainError } from '@/core/errors/domain-error';

/** Access token válido de um usuário que já não existe: tratado como não autenticado. */
export class UserNotFoundError extends DomainError {
  readonly code = ErrorCode.UNAUTHENTICATED;

  constructor() {
    super('Sessão inválida. Faça login novamente.');
  }
}
