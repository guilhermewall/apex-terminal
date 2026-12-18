import type { DomainEventHandler } from '@/core/events/domain-events';
import type { ReservationHistoryRepository } from '../repositories/reservation-history.repository';
import type { ReservationStatusChangedEvent } from '../../enterprise/events/reservation-status-changed.event';

/**
 * Pré-commit: roda na mesma transação da mudança de status. Se o histórico não grava, a
 * transição inteira volta atrás (a linha do tempo nunca diverge do estado).
 */
export class RecordStatusHistoryHandler implements DomainEventHandler<ReservationStatusChangedEvent> {
  constructor(private readonly history: ReservationHistoryRepository) {}

  async handle(event: ReservationStatusChangedEvent): Promise<void> {
    await this.history.append({
      reservationId: event.reservationId,
      fromStatus: event.fromStatus,
      toStatus: event.toStatus,
      actorId: event.actorId,
      actorKind: event.actorId ? 'USER' : 'SYSTEM',
      reason: event.reason,
      occurredAt: event.occurredAt,
    });
  }
}
