import { realtimeEventSchema, realtimeEventTypes, type RealtimeEvent } from '@apex/contracts';
import { describe, expect, it } from 'vitest';
import { UniqueEntityId } from '@/core/entities/unique-entity-id';
import { RealtimePublisher } from '../realtime-publisher';
import {
  PublishRealtimeEventHandler,
  type RealtimeSourceEvent,
} from './publish-realtime-event.handler';

class RecordingPublisher extends RealtimePublisher {
  published: RealtimeEvent[] = [];
  publish(event: RealtimeEvent): void {
    this.published.push(event);
  }
}

const SLOT_ID = '0b9d6a52-7c5e-4d8a-9d55-2f5c6a1e3b10';
const RESERVATION_ID = '6f1c2b8e-3a4d-4e5f-8a9b-0c1d2e3f4a5b';
const AT = new Date('2026-12-18T12:00:00.000Z');

/**
 * Retrato dos eventos de domínio reais: os de reserva trazem também código, status e ator; os de
 * slot, o agregado inteiro. Nada disso pode sair no SSE.
 */
function reservationEvent(name: string): RealtimeSourceEvent {
  return Object.assign(
    {
      name,
      slotId: SLOT_ID,
      reservationId: RESERVATION_ID,
      occurredAt: AT,
      aggregateId: () => new UniqueEntityId(RESERVATION_ID),
    },
    {
      code: 'APX-K7QM',
      fromStatus: 'PENDING',
      toStatus: 'CONFIRMED',
      actorId: 'agent-1',
      reason: 'Mudança de planos',
    },
  );
}
function slotEvent(name: string): RealtimeSourceEvent {
  return Object.assign(
    { name, slotId: SLOT_ID, occurredAt: AT, aggregateId: () => new UniqueEntityId(SLOT_ID) },
    { slot: { createdById: 'admin-1' }, resourceId: 'r-1' },
  );
}

describe('PublishRealtimeEventHandler', () => {
  const reservationNames = realtimeEventTypes.filter((t) => t.startsWith('reservation.'));
  const slotNames = realtimeEventTypes.filter((t) => t.startsWith('slot.'));

  it('cobre os 7 tipos do contrato (5 de reserva, 2 de slot)', () => {
    expect(reservationNames).toHaveLength(5);
    expect(slotNames).toEqual(['slot.created', 'slot.removed']);
  });

  it.each(reservationNames)('%s vira RealtimeEvent com o reservationId', async (name) => {
    const publisher = new RecordingPublisher();

    await new PublishRealtimeEventHandler(publisher).handle(reservationEvent(name));

    expect(publisher.published).toEqual([
      { type: name, slotId: SLOT_ID, reservationId: RESERVATION_ID, occurredAt: AT.toISOString() },
    ]);
    const [event] = publisher.published;
    expect(realtimeEventSchema.parse(event)).toEqual(event);
    expect(Object.keys(event!).sort()).toEqual(['occurredAt', 'reservationId', 'slotId', 'type']);
  });

  it.each(slotNames)('%s vira RealtimeEvent com reservationId null', async (name) => {
    const publisher = new RecordingPublisher();

    await new PublishRealtimeEventHandler(publisher).handle(slotEvent(name));

    expect(publisher.published).toEqual([
      { type: name, slotId: SLOT_ID, reservationId: null, occurredAt: AT.toISOString() },
    ]);
    expect(realtimeEventSchema.parse(publisher.published[0])).toEqual(publisher.published[0]);
    expect(Object.keys(publisher.published[0]!).sort()).toEqual([
      'occurredAt',
      'reservationId',
      'slotId',
      'type',
    ]);
  });
});
