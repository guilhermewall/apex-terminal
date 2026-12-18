import { ErrorCode } from '@apex/contracts';
import { DomainError } from '@/core/errors/domain-error';

export class CancellationWindowClosedError extends DomainError {
  readonly code = ErrorCode.CANCELLATION_WINDOW_CLOSED;

  constructor() {
    super('O cancelamento só é permitido até 4 horas antes do início.');
  }
}
