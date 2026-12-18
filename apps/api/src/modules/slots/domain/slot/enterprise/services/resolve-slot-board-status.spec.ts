import { describe, expect, it } from 'vitest';
import { resolveSlotBoardStatus } from './resolve-slot-board-status';

const r = (id: string, status: Parameters<typeof resolveSlotBoardStatus>[0][number]['status']) => ({
  id,
  status,
});

describe('resolveSlotBoardStatus', () => {
  it('sem reservas: FREE', () => {
    expect(resolveSlotBoardStatus([])).toEqual({
      status: 'FREE',
      pendingCount: 0,
      reservationId: null,
    });
  });

  it.each(['CONFIRMED', 'CHECKED_IN', 'COMPLETED'] as const)(
    'ocupante %s vira o próprio status com seu reservationId',
    (status) => {
      expect(resolveSlotBoardStatus([r('a', status)])).toEqual({
        status,
        pendingCount: 0,
        reservationId: 'a',
      });
    },
  );

  it('ocupante vence pendentes (pendingCount continua contado)', () => {
    expect(
      resolveSlotBoardStatus([r('p', 'PENDING'), r('c', 'CONFIRMED'), r('q', 'PENDING')]),
    ).toEqual({
      status: 'CONFIRMED',
      pendingCount: 2,
      reservationId: 'c',
    });
  });

  it('pendentes vencem canceladas, sem reservationId', () => {
    expect(
      resolveSlotBoardStatus([
        r('x', 'CANCELLED'),
        r('p', 'PENDING'),
        r('q', 'PENDING'),
        r('z', 'PENDING'),
      ]),
    ).toEqual({
      status: 'PENDING',
      pendingCount: 3,
      reservationId: null,
    });
  });

  it('só canceladas: CANCELLED', () => {
    expect(resolveSlotBoardStatus([r('x', 'CANCELLED'), r('y', 'CANCELLED')])).toEqual({
      status: 'CANCELLED',
      pendingCount: 0,
      reservationId: null,
    });
  });
});
