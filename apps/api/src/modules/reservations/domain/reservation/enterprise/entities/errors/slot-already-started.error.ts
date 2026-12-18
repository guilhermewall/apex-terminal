import { ErrorCode } from '@apex/contracts';
import { DomainError } from '@/core/errors/domain-error';

export class SlotAlreadyStartedError extends DomainError {
  readonly code = ErrorCode.SLOT_ALREADY_STARTED;

  constructor() {
    super('O horário já começou e a reserva não pode mais ser confirmada.');
  }
}
