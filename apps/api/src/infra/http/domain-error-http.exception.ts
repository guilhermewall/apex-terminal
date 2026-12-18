import type { ErrorResponse } from '@apex/contracts';
import { HttpException } from '@nestjs/common';
import type { Either } from '@/core/either';
import type { DomainError } from '@/core/errors/domain-error';
import { errorStatusMap } from './error-status.map';

/** Leva um DomainError (já com `code` do catálogo) até o filtro global, que o formata. */
export class DomainErrorHttpException extends HttpException {
  constructor(readonly domainError: DomainError) {
    super(domainError.message, errorStatusMap[domainError.code]);
  }
}

/** Para os controllers: devolve o valor do Right ou lança a exceção HTTP do Left. */
export function unwrap<T>(result: Either<DomainError, T>): T {
  if (result.isLeft()) throw new DomainErrorHttpException(result.value);
  return result.value;
}

/** Status e corpo do formato único de erro para um DomainError (usado pelo filtro e pela idempotência). */
export function domainErrorResponse(error: DomainError): { status: number; body: ErrorResponse } {
  const status = errorStatusMap[error.code];
  const body: ErrorResponse = { statusCode: status, code: error.code, message: error.message };
  if (error.fields) body.fields = error.fields;
  return { status, body };
}
