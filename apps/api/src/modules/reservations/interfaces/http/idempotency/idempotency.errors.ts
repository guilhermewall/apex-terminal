import { ErrorCode } from '@apex/contracts';
import { DomainError, type DomainErrorField } from '@/core/errors/domain-error';

export class IdempotencyKeyReusedError extends DomainError {
  readonly code = ErrorCode.IDEMPOTENCY_KEY_REUSED;

  constructor() {
    super('Esta chave de idempotência já foi usada com outro conteúdo.');
  }
}

export class ConcurrentOperationError extends DomainError {
  readonly code = ErrorCode.CONCURRENT_OPERATION;

  constructor() {
    super('Uma requisição idêntica ainda está em andamento. Tente novamente em instantes.');
  }
}

/** Erro 4xx guardado e reapresentado no replay: mesmo `code`, mensagem e `fields` da primeira vez. */
export class ReplayedDomainError extends DomainError {
  constructor(
    readonly code: ErrorCode,
    message: string,
    fields?: DomainErrorField[],
  ) {
    super(message, fields);
  }
}
