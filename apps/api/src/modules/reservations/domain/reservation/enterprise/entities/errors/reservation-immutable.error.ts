import { ErrorCode, type ReservationStatus } from '@apex/contracts';
import { DomainError } from '@/core/errors/domain-error';

export class ReservationImmutableError extends DomainError {
  readonly code = ErrorCode.RESERVATION_IMMUTABLE;

  constructor(readonly status: ReservationStatus) {
    super(
      `Reservas ${status === 'COMPLETED' ? 'concluídas' : 'canceladas'} não podem mais ser alteradas.`,
    );
  }
}
