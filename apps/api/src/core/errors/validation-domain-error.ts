import { ErrorCode } from '@apex/contracts';
import { DomainError, type DomainErrorField } from './domain-error';

export class ValidationDomainError extends DomainError {
  readonly code = ErrorCode.VALIDATION_ERROR;

  constructor(message: string, fields: DomainErrorField[]) {
    super(message, fields);
  }
}
