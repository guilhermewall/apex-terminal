import { ErrorCode } from '@apex/contracts';
import { DomainError } from '@/core/errors/domain-error';

export class ReservationNotFoundError extends DomainError {
  readonly code = ErrorCode.RESERVATION_NOT_FOUND;

  constructor() {
    super('Reserva não encontrada.');
  }
}
