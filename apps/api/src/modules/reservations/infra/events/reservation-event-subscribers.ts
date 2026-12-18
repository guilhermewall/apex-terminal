import { Injectable, type OnModuleInit } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { BackgroundJobs } from '@/core/events/background-jobs';
import { DomainEvents } from '@/core/events/domain-events';
import { WebCacheRevalidator } from '@/core/events/web-cache-revalidator';
import { Mailer } from '@/modules/notifications/domain/mailer';
import { ReservationDetailsReader } from '../../domain/reservation/application/repositories/reservation-details.reader';
import { ReservationHistoryRepository } from '../../domain/reservation/application/repositories/reservation-history.repository';
import { registerReservationHandlers } from '../../domain/reservation/application/subscribers/register-reservation-handlers';

/**
 * Liga os handlers de reserva ao DomainEvents da aplicação quando o módulo sobe. Fica aqui (e não
 * no EventsModule) para o módulo de infra de eventos não depender de ReservationsModule.
 * O DomainEvents é criado por aplicação (EventsModule), então apps de teste não compartilham handlers.
 */
@Injectable()
export class ReservationEventSubscribers implements OnModuleInit {
  constructor(
    private readonly domainEvents: DomainEvents,
    private readonly history: ReservationHistoryRepository,
    private readonly details: ReservationDetailsReader,
    private readonly mailer: Mailer,
    private readonly jobs: BackgroundJobs,
    private readonly revalidator: WebCacheRevalidator,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(ReservationEventSubscribers.name);
  }

  onModuleInit(): void {
    registerReservationHandlers(this.domainEvents, {
      history: this.history,
      details: this.details,
      mailer: this.mailer,
      jobs: this.jobs,
      revalidator: this.revalidator,
      logger: {
        info: (meta) => this.logger.info(meta),
        debug: (meta, message) => this.logger.debug(meta, message),
      },
    });
  }
}
