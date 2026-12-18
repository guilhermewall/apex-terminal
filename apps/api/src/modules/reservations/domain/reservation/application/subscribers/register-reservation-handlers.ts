import { BackgroundEventHandler, type BackgroundJobs } from '@/core/events/background-jobs';
import type { DomainEvents } from '@/core/events/domain-events';
import { RevalidateWebCacheHandler } from '@/core/events/revalidate-web-cache.handler';
import type { WebCacheRevalidator } from '@/core/events/web-cache-revalidator';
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
  jobs: BackgroundJobs;
  revalidator: WebCacheRevalidator;
}

/** Instâncias já ligadas: registrar duas vezes no mesmo DomainEvents é inofensivo. */
const registered = new WeakSet<DomainEvents>();

/**
 * Liga os handlers de reserva a UMA instância de DomainEvents. Pré-commit (mesma transação):
 * histórico de todo `reservation.*`. Pós-commit: log e e-mail da confirmação, e-mail do cancelamento.
 * O e-mail roda em `BackgroundJobs`: a resposta HTTP da reserva não espera o provedor. Todo
 * `reservation.*` também revalida o cache público (`slots`) no pós-commit. O SSE é ligado pelo
 * módulo de tempo real, que não é dependência deste.
 */
export function registerReservationHandlers(
  domainEvents: DomainEvents,
  deps: ReservationHandlerDeps,
): void {
  if (registered.has(domainEvents)) return;
  registered.add(domainEvents);

  const history = new RecordStatusHistoryHandler(deps.history);
  for (const name of RESERVATION_EVENT_NAMES) domainEvents.register(name, history, 'pre-commit');

  const revalidate = new RevalidateWebCacheHandler(deps.revalidator, deps.jobs);
  for (const name of RESERVATION_EVENT_NAMES) {
    domainEvents.register(name, revalidate, 'post-commit');
  }

  const email = new BackgroundEventHandler(
    'send-reservation-email',
    new SendReservationEmailHandler(deps.details, deps.mailer, deps.logger),
    deps.jobs,
  );
  domainEvents.register(
    'reservation.confirmed',
    new LogReservationConfirmedHandler(deps.logger),
    'post-commit',
  );
  domainEvents.register('reservation.confirmed', email, 'post-commit');
  domainEvents.register('reservation.cancelled', email, 'post-commit');
}
