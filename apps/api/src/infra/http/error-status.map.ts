import { ErrorCode } from '@apex/contracts';

/**
 * Status HTTP de cada código do catálogo (spec 8.2). `Record<ErrorCode, number>` torna o mapa
 * exaustivo por tipo: um código novo no catálogo sem status aqui não compila.
 */
export const errorStatusMap: Record<ErrorCode, number> = {
  [ErrorCode.UNAUTHENTICATED]: 401,
  [ErrorCode.TOKEN_EXPIRED]: 401,
  [ErrorCode.INVALID_CREDENTIALS]: 401,
  [ErrorCode.INVALID_REFRESH_TOKEN]: 401,
  [ErrorCode.REFRESH_TOKEN_ROTATED]: 401,

  [ErrorCode.FORBIDDEN_ACTION]: 403,

  [ErrorCode.RESERVATION_NOT_FOUND]: 404,
  [ErrorCode.SLOT_NOT_FOUND]: 404,
  [ErrorCode.RESOURCE_NOT_FOUND]: 404,

  [ErrorCode.SLOT_ALREADY_BOOKED]: 409,
  [ErrorCode.SLOT_NOT_AVAILABLE]: 409,
  [ErrorCode.SLOT_OVERLAP]: 409,
  [ErrorCode.SLOT_HAS_RESERVATIONS]: 409,
  [ErrorCode.CONCURRENT_OPERATION]: 409,

  [ErrorCode.VALIDATION_ERROR]: 422,
  [ErrorCode.IDEMPOTENCY_KEY_REUSED]: 422,
  [ErrorCode.SLOT_ALREADY_STARTED]: 422,
  [ErrorCode.SLOT_IN_PAST]: 422,
  [ErrorCode.INVALID_STATUS_TRANSITION]: 422,
  [ErrorCode.RESERVATION_IMMUTABLE]: 422,
  [ErrorCode.CANCELLATION_WINDOW_CLOSED]: 422,
  [ErrorCode.CHECK_IN_WINDOW]: 422,
  [ErrorCode.RESERVATION_NOT_STARTED]: 422,
  [ErrorCode.PARTY_SIZE_EXCEEDS_CAPACITY]: 422,
  [ErrorCode.PARTY_SIZE_REQUIRED]: 422,

  [ErrorCode.RATE_LIMITED]: 429,
  [ErrorCode.TOO_MANY_STREAMS]: 429,
  [ErrorCode.INTERNAL_ERROR]: 500,
};
