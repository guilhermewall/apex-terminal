import type { DomainEvents } from '@/core/events/domain-events';
import type { Mailer } from '@/modules/notifications/domain/mailer';
import type { ReservationDetailsReader } from '../repositories/reservation-details.reader';
import type { ReservationHistoryRepository } from '../repositories/reservation-history.repository';
import type { EventLogger } from './event-logger';
import { LogReservationConfirmedHandler } from './log-reservation-confirmed.handler';
import { RecordStatusHistoryHandler } from './record-status-history.handler';
import { SendReservationEmailHandler } from './send-reservation-email.handler';

export const RESERVATION_EVENT_NAMES = [
  'reservation.created',
  'reservation.confirmed',
  'reservation.checked_in',
  'reservation.completed',
  'reservation.cancelled',
] as const;

export interface ReservationHandlerDeps {
  history: ReservationHistoryRepository;
  details: ReservationDetailsReader;
  mailer: Mailer;
  logger: EventLogger;
}

/** Instâncias já ligadas: registrar duas vezes no mesmo DomainEvents é inofensivo. */
const registered = new WeakSet<DomainEvents>();

/**
 * Liga os handlers de reserva a UMA instância de DomainEvents. Pré-commit (mesma transação):
 * histórico de todo `reservation.*`. Pós-commit: log e e-mail da confirmação, e-mail do cancelamento.
 */
export function registerReservationHandlers(
  domainEvents: DomainEvents,
  deps: ReservationHandlerDeps,
): void {
  if (registered.has(domainEvents)) return;
  registered.add(domainEvents);

  const history = new RecordStatusHistoryHandler(deps.history);
  for (const name of RESERVATION_EVENT_NAMES) domainEvents.register(name, history, 'pre-commit');

  const email = new SendReservationEmailHandler(deps.details, deps.mailer, deps.logger);
  domainEvents.register(
    'reservation.confirmed',
    new LogReservationConfirmedHandler(deps.logger),
    'post-commit',
  );
  domainEvents.register('reservation.confirmed', email, 'post-commit');
  domainEvents.register('reservation.cancelled', email, 'post-commit');
}
