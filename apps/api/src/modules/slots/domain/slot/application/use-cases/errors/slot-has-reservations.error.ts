import { ErrorCode } from '@apex/contracts';
import { DomainError } from '../../../../../../../core/errors/domain-error';

export class SlotHasReservationsError extends DomainError {
  readonly code = ErrorCode.SLOT_HAS_RESERVATIONS;

  constructor() {
    super('Este slot tem reservas ativas e não pode ser removido.');
  }
}
