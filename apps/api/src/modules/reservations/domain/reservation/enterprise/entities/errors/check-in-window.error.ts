import { ErrorCode } from '@apex/contracts';
import { DomainError } from '@/core/errors/domain-error';

export class CheckInWindowError extends DomainError {
  readonly code = ErrorCode.CHECK_IN_WINDOW;

  constructor() {
    super('O check-in só é permitido a partir de 2 horas antes do início e até o fim do horário.');
  }
}
