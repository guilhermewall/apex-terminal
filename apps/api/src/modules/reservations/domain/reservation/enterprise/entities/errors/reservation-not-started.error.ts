import { ErrorCode } from '@apex/contracts';
import { DomainError } from '@/core/errors/domain-error';

export class ReservationNotStartedError extends DomainError {
  readonly code = ErrorCode.RESERVATION_NOT_STARTED;

  constructor() {
    super('A reserva só pode ser concluída depois do início do horário.');
  }
}
