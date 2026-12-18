import { describe, expect, it } from 'vitest';
import { makeCode, makeReservation } from '@test/factories/make-reservation';
import { InMemoryReservationHistoryRepository } from '@test/in-memory/in-memory-reservation-history.repository';
import { ReservationCancelled } from '../../enterprise/events/reservation-cancelled.event';
import { ReservationConfirmed } from '../../enterprise/events/reservation-confirmed.event';
import { ReservationCreated } from '../../enterprise/events/reservation-created.event';
import { RecordStatusHistoryHandler } from './record-status-history.handler';

const NAMES = new Map([['agent-1', 'Beto Agente']]);
const base = {
  reservationId: makeReservation().id.toString(),
  code: makeCode().value,
  slotId: 'slot-1',
  occurredAt: new Date('2026-12-17T12:00:00Z'),
};

describe('RecordStatusHistoryHandler', () => {
  it('grava USER na confirmação e SYSTEM no cancelamento por conflito', async () => {
    const history = new InMemoryReservationHistoryRepository(NAMES);
    const sut = new RecordStatusHistoryHandler(history);

    await sut.handle(
      new ReservationConfirmed({
        ...base,
        fromStatus: 'PENDING',
        toStatus: 'CONFIRMED',
        actorId: 'agent-1',
        reason: null,
      }),
    );
    await sut.handle(
      new ReservationCancelled({
        ...base,
        fromStatus: 'PENDING',
        toStatus: 'CANCELLED',
        actorId: null,
        reason: 'Conflito: slot confirmado para APX-ZZZZ',
        cause: 'SLOT_CONFLICT',
      }),
    );

    expect(history.items).toMatchObject([
      { fromStatus: 'PENDING', toStatus: 'CONFIRMED', actorId: 'agent-1', actorKind: 'USER' },
      {
        fromStatus: 'PENDING',
        toStatus: 'CANCELLED',
        actorId: null,
        actorKind: 'SYSTEM',
        reason: 'Conflito: slot confirmado para APX-ZZZZ',
      },
    ]);
  });

  it('registra a criação como null -> PENDING', async () => {
    const history = new InMemoryReservationHistoryRepository(NAMES);

    await new RecordStatusHistoryHandler(history).handle(
      new ReservationCreated({
        ...base,
        fromStatus: null,
        toStatus: 'PENDING',
        actorId: 'agent-1',
        reason: null,
      }),
    );

    expect(history.items).toMatchObject([
      { fromStatus: null, toStatus: 'PENDING', actorKind: 'USER', occurredAt: base.occurredAt },
    ]);
  });
});
