import { ErrorCode } from '@apex/contracts';
import { DomainError } from './domain-error';

export class ForbiddenActionError extends DomainError {
  readonly code = ErrorCode.FORBIDDEN_ACTION;

  constructor() {
    super('Você não tem permissão para esta ação.');
  }
}
