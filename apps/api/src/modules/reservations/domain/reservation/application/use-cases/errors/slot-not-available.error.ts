import { ErrorCode } from '@apex/contracts';
import { DomainError } from '@/core/errors/domain-error';

/** Slot removido ou já ocupado por uma reserva confirmada: não aceita novos pedidos. */
export class SlotNotAvailableError extends DomainError {
  readonly code = ErrorCode.SLOT_NOT_AVAILABLE;

  constructor() {
    super('Este horário não está mais disponível.');
  }
}
