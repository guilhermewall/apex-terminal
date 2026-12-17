import { ErrorCode, type ReservationStatus } from '@apex/contracts';
import { DomainError } from '@/core/errors/domain-error';

const LABEL: Record<ReservationStatus, string> = {
  PENDING: 'Pendente',
  CONFIRMED: 'Confirmada',
  CHECKED_IN: 'Check-in feito',
  COMPLETED: 'Concluída',
  CANCELLED: 'Cancelada',
};

export class InvalidStatusTransitionError extends DomainError {
  readonly code = ErrorCode.INVALID_STATUS_TRANSITION;

  constructor(
    readonly from: ReservationStatus,
    readonly to: ReservationStatus,
  ) {
    super(`Não é possível mudar a reserva de "${LABEL[from]}" para "${LABEL[to]}".`);
  }
}
