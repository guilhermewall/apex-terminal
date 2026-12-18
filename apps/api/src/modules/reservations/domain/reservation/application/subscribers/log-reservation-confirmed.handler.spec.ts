import { describe, expect, it, vi } from 'vitest';
import { ReservationConfirmed } from '../../enterprise/events/reservation-confirmed.event';
import { LogReservationConfirmedHandler } from './log-reservation-confirmed.handler';

describe('LogReservationConfirmedHandler', () => {
  it('log de ReservationConfirmed contém code e actorId', async () => {
    const logger = { info: vi.fn(), debug: vi.fn() };

    await new LogReservationConfirmedHandler(logger).handle(
      new ReservationConfirmed({
        reservationId: 'res-1',
        code: 'APX-K7QM',
        slotId: 'slot-1',
        fromStatus: 'PENDING',
        toStatus: 'CONFIRMED',
        actorId: 'agent-1',
        reason: null,
        occurredAt: new Date('2026-12-17T12:00:00Z'),
      }),
    );

    expect(logger.info).toHaveBeenCalledTimes(1);
    expect(logger.info).toHaveBeenCalledWith({
      event: 'reservation.confirmed',
      reservationId: 'res-1',
      code: 'APX-K7QM',
      slotId: 'slot-1',
      actorId: 'agent-1',
    });
  });
});
