import { describe, expect, it } from 'vitest';
import { resolveSlotBoardStatus } from './resolve-slot-board-status';

const r = (
  id: string,
  status: Parameters<typeof resolveSlotBoardStatus>[0][number]['status'],
  cancelledAt: Date | null = null,
) => ({ id, status, cancelledAt });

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

  it('só canceladas: CANCELLED com o id da cancelada mais recente (cancelledAt)', () => {
    expect(
      resolveSlotBoardStatus([
        r('x', 'CANCELLED', new Date('2026-12-16T12:00:00Z')),
        r('y', 'CANCELLED', new Date('2026-12-16T18:00:00Z')),
        r('z', 'CANCELLED', new Date('2026-12-16T09:00:00Z')),
      ]),
    ).toEqual({ status: 'CANCELLED', pendingCount: 0, reservationId: 'y' });
  });

  it('canceladas sem cancelledAt (ou empatadas): a última da lista (criação mais recente)', () => {
    expect(resolveSlotBoardStatus([r('x', 'CANCELLED'), r('y', 'CANCELLED')])).toEqual({
      status: 'CANCELLED',
      pendingCount: 0,
      reservationId: 'y',
    });
    const same = new Date('2026-12-16T12:00:00Z');
    expect(
      resolveSlotBoardStatus([r('x', 'CANCELLED', same), r('y', 'CANCELLED', same)]).reservationId,
    ).toBe('y');
    // com data vence sem data
    expect(
      resolveSlotBoardStatus([r('x', 'CANCELLED', same), r('y', 'CANCELLED')]).reservationId,
    ).toBe('x');
  });
});
