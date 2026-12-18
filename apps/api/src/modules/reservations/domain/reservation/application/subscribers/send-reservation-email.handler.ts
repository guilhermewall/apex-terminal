import type { DomainEventHandler } from '@/core/events/domain-events';
import type { Mailer } from '@/modules/notifications/domain/mailer';
import type { ReservationStatusChangedEvent } from '../../enterprise/events/reservation-status-changed.event';
import type { ReservationDetailsReader } from '../repositories/reservation-details.reader';
import type { EventLogger } from './event-logger';
import { cancellationEmail, confirmationEmail } from './reservation-email.templates';

/**
 * Pós-commit: e-mail de confirmação e de cancelamento para o passageiro principal.
 * Relê a reserva (estado já commitado) para montar o corpo. Falha de envio propaga: quem
 * engole e loga é o DomainEvents pós-commit, então nunca desfaz a reserva.
 */
export class SendReservationEmailHandler implements DomainEventHandler<ReservationStatusChangedEvent> {
  constructor(
    private readonly details: ReservationDetailsReader,
    private readonly mailer: Mailer,
    private readonly logger: EventLogger,
  ) {}

  async handle(event: ReservationStatusChangedEvent): Promise<void> {
    const found = await this.details.findById(event.reservationId);
    if (!found) {
      this.logger.debug(
        { event: event.name, reservationId: event.reservationId },
        'E-mail ignorado: reserva não encontrada',
      );
      return;
    }
    const to = found.reservation.passenger.email.value;
    if (!to) {
      this.logger.debug(
        { event: event.name, reservationId: event.reservationId },
        'E-mail ignorado: passageiro sem e-mail',
      );
      return;
    }
    const content =
      event.name === 'reservation.confirmed' ? confirmationEmail(found) : cancellationEmail(found);
    await this.mailer.send({ to, ...content });
  }
}
