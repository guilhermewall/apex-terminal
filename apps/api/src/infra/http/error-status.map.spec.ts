import { ErrorCode } from '@apex/contracts';
import { describe, expect, it } from 'vitest';
import { errorStatusMap } from './error-status.map';

describe('errorStatusMap', () => {
  it('tem um status HTTP para cada ErrorCode do catálogo', () => {
    for (const code of Object.values(ErrorCode)) {
      expect(errorStatusMap[code], code).toBeTypeOf('number');
    }
    expect(Object.keys(errorStatusMap).sort()).toEqual(Object.keys(ErrorCode).sort());
  });

  it.each([
    [
      401,
      [
        'UNAUTHENTICATED',
        'TOKEN_EXPIRED',
        'INVALID_CREDENTIALS',
        'INVALID_REFRESH_TOKEN',
        'REFRESH_TOKEN_ROTATED',
      ],
    ],
    [403, ['FORBIDDEN_ACTION']],
    [404, ['RESERVATION_NOT_FOUND', 'SLOT_NOT_FOUND', 'RESOURCE_NOT_FOUND']],
    [
      409,
      [
        'SLOT_ALREADY_BOOKED',
        'SLOT_NOT_AVAILABLE',
        'SLOT_OVERLAP',
        'SLOT_HAS_RESERVATIONS',
        'CONCURRENT_OPERATION',
      ],
    ],
    [
      422,
      [
        'VALIDATION_ERROR',
        'IDEMPOTENCY_KEY_REUSED',
        'SLOT_ALREADY_STARTED',
        'SLOT_IN_PAST',
        'INVALID_STATUS_TRANSITION',
        'RESERVATION_IMMUTABLE',
        'CANCELLATION_WINDOW_CLOSED',
        'CHECK_IN_WINDOW',
        'RESERVATION_NOT_STARTED',
        'PARTY_SIZE_EXCEEDS_CAPACITY',
        'PARTY_SIZE_REQUIRED',
      ],
    ],
    [429, ['RATE_LIMITED', 'TOO_MANY_STREAMS']],
    [500, ['INTERNAL_ERROR']],
  ])('status %i', (status, codes) => {
    for (const code of codes) expect(errorStatusMap[code as ErrorCode], code).toBe(status);
  });
});

// Checagem de tipo: um ErrorCode novo sem status quebra o typecheck.
type Missing = Exclude<ErrorCode, keyof typeof errorStatusMap>;
const noMissing: Missing[] = [];
void noMissing;
