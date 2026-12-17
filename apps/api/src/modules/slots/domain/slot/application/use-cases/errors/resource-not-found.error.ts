import { ErrorCode } from '@apex/contracts';
import { DomainError } from '../../../../../../../core/errors/domain-error';

export class ResourceNotFoundError extends DomainError {
  readonly code = ErrorCode.RESOURCE_NOT_FOUND;

  constructor() {
    super('Recurso não encontrado.');
  }
}
