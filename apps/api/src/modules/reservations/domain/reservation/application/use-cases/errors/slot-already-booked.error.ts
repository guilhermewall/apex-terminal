import { ErrorCode } from '@apex/contracts';
import { DomainError } from '@/core/errors/domain-error';

/** R1: já existe reserva confirmada (ou além) para o slot. Também é o que o índice único do banco recusa. */
export class SlotAlreadyBookedError extends DomainError {
  readonly code = ErrorCode.SLOT_ALREADY_BOOKED;

  constructor() {
    super('Este horário já foi reservado por outra reserva.');
  }
}
