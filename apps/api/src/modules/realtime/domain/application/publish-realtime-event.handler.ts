import type { RealtimeEvent } from '@apex/contracts';
import type { DomainEvent } from '@/core/events/domain-event';
import type { DomainEventHandler } from '@/core/events/domain-events';
import type { RealtimePublisher } from '../realtime-publisher';

/**
 * O que o tempo real lê de um evento de domínio. É estrutural de propósito: os eventos de reserva
 * (`reservationId`, `slotId`) e de slot (`slotId`) já têm esse formato, e o módulo de tempo real
 * não passa a depender dos módulos que publicam.
 */
export interface RealtimeSourceEvent extends DomainEvent {
  readonly slotId: string;
  readonly reservationId?: string;
}

/**
 * Pós-commit, em todo `reservation.*`, `slot.created` e `slot.removed`: publica no hub SSE só
 * tipo, ids e hora (nada de código, ator, motivo ou passageiro). Quem valida contra o contrato é
 * o publicador, uma vez por evento.
 */
export class PublishRealtimeEventHandler implements DomainEventHandler<RealtimeSourceEvent> {
  constructor(private readonly publisher: RealtimePublisher) {}

  async handle(event: RealtimeSourceEvent): Promise<void> {
    this.publisher.publish({
      type: event.name as RealtimeEvent['type'],
      slotId: event.slotId,
      reservationId: event.reservationId ?? null,
      occurredAt: event.occurredAt.toISOString(),
    });
  }
}
