import type { DomainEventHandler } from '@/core/events/domain-events';
import type { ReservationStatusChangedEvent } from '../../enterprise/events/reservation-status-changed.event';
import type { EventLogger } from './event-logger';

/** Pós-commit: log estruturado exigido pelo PDF. Sem dados do passageiro. */
export class LogReservationConfirmedHandler implements DomainEventHandler<ReservationStatusChangedEvent> {
  constructor(private readonly logger: EventLogger) {}

  async handle(event: ReservationStatusChangedEvent): Promise<void> {
    this.logger.info({
      event: 'reservation.confirmed',
      reservationId: event.reservationId,
      code: event.code,
      slotId: event.slotId,
      actorId: event.actorId,
    });
  }
}
