import { ErrorCode } from '@apex/contracts';
import { DomainError } from '@/core/errors/domain-error';

export class SlotInPastError extends DomainError {
  readonly code = ErrorCode.SLOT_IN_PAST;

  constructor() {
    super('Não é possível criar um slot no passado.');
  }
}
