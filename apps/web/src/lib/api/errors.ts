import type { ErrorCode } from '@apex/contracts';

export type ApiErrorCode = ErrorCode | 'NETWORK_ERROR' | 'INVALID_RESPONSE';
export type ApiErrorField = { field: string; message: string };

/**
 * Erro de uma chamada à API: vem do envelope de erro (`code` do catálogo) ou é local
 * (`NETWORK_ERROR`, `INVALID_RESPONSE`). Nunca carrega corpo bruto, token nem dado de passageiro.
 */
export class ApiError extends Error {
  readonly status: number;
  readonly code: ApiErrorCode;
  readonly fields?: ApiErrorField[];
  /** 429: segundos até liberar, do header `Retry-After` da API. */
  readonly retryAfterSeconds?: number;

  constructor(init: {
    status: number;
    code: ApiErrorCode;
    message: string;
    fields?: ApiErrorField[];
    retryAfterSeconds?: number;
  }) {
    super(init.message);
    this.name = 'ApiError';
    this.status = init.status;
    this.code = init.code;
    if (init.fields) this.fields = init.fields;
    if (init.retryAfterSeconds !== undefined) this.retryAfterSeconds = init.retryAfterSeconds;
  }
}

export function isApiError(value: unknown): value is ApiError {
  return value instanceof ApiError;
}
