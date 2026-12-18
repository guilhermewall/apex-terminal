import { ErrorCode } from '@apex/contracts';
import { DomainError } from '@/core/errors/domain-error';

export class TooManyStreamsError extends DomainError {
  readonly code = ErrorCode.TOO_MANY_STREAMS;

  constructor() {
    super('Muitas abas abertas com atualização ao vivo. Feche alguma e tente de novo.');
  }
}
