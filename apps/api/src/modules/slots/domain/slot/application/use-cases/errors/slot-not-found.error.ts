import { ErrorCode } from '@apex/contracts';
import { DomainError } from '../../../../../../../core/errors/domain-error';

export class SlotNotFoundError extends DomainError {
  readonly code = ErrorCode.SLOT_NOT_FOUND;

  constructor() {
    super('Slot não encontrado.');
  }
}
