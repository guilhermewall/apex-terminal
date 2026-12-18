import { ErrorCode } from '@apex/contracts';
import { DomainError } from '@/core/errors/domain-error';

export class PartySizeRequiredError extends DomainError {
  readonly code = ErrorCode.PARTY_SIZE_REQUIRED;

  constructor() {
    super('Informe o número de pessoas.', [
      { field: 'partySize', message: 'Informe o número de pessoas para este recurso.' },
    ]);
  }
}
