import { Module } from '@nestjs/common';
import { DomainEvents } from '@/core/events/domain-events';
import { DateProvider } from '@/core/ports/date-provider';
import { TransactionManager } from '@/core/ports/transaction-manager';
import { ResourcesRepository } from '@/modules/slots/domain/slot/application/repositories/resources.repository';
import { SlotsRepository } from '@/modules/slots/domain/slot/application/repositories/slots.repository';
import { NotificationsModule } from '@/modules/notifications/notifications.module';
import { SlotsModule } from '@/modules/slots/interfaces/http/slots.module';
import { ReservationDetailsReader } from '../../domain/reservation/application/repositories/reservation-details.reader';
import { ReservationHistoryRepository } from '../../domain/reservation/application/repositories/reservation-history.repository';
import { ReservationsRepository } from '../../domain/reservation/application/repositories/reservations.repository';
import { CodeGenerator } from '../../domain/reservation/application/services/code-generator';
import { CancelReservationUseCase } from '../../domain/reservation/application/use-cases/cancel-reservation.use-case';
import { CheckInReservationUseCase } from '../../domain/reservation/application/use-cases/check-in-reservation.use-case';
import { CompleteReservationUseCase } from '../../domain/reservation/application/use-cases/complete-reservation.use-case';
import { ConfirmReservationUseCase } from '../../domain/reservation/application/use-cases/confirm-reservation.use-case';
import { CreateReservationUseCase } from '../../domain/reservation/application/use-cases/create-reservation.use-case';
import { GetReservationByIdUseCase } from '../../domain/reservation/application/use-cases/get-reservation-by-id.use-case';
import { GetReservationHistoryUseCase } from '../../domain/reservation/application/use-cases/get-reservation-history.use-case';
import { ListReservationsUseCase } from '../../domain/reservation/application/use-cases/list-reservations.use-case';
import { ReservationEventSubscribers } from '../../infra/events/reservation-event-subscribers';
import { PrismaReservationDetailsReader } from '../../infra/database/repositories/prisma-reservation-details.reader';
import { PrismaReservationHistoryRepository } from '../../infra/database/repositories/prisma-reservation-history';
import { PrismaReservationsRepository } from '../../infra/database/repositories/prisma-reservations';
import { RandomCodeGenerator } from '../../infra/services/random-code-generator';
import { CancelReservationController } from './controllers/cancel-reservation.controller';
import { CheckInReservationController } from './controllers/check-in-reservation.controller';
import { CompleteReservationController } from './controllers/complete-reservation.controller';
import { ConfirmReservationController } from './controllers/confirm-reservation.controller';
import { CreateReservationController } from './controllers/create-reservation.controller';
import { GetReservationHistoryController } from './controllers/get-reservation-history.controller';
import { GetReservationController } from './controllers/get-reservation.controller';
import { ListReservationsController } from './controllers/list-reservations.controller';
import { IdempotencyInterceptor } from './idempotency/idempotency.interceptor';
import { IdempotencyStore } from './idempotency/idempotency.store';
import { PrismaIdempotencyStore } from './idempotency/prisma-idempotency.store';
import { ReservationResponder } from './reservation-responder';

/**
 * Use cases são classes puras montadas por fábrica. Slots e recursos vêm do SlotsModule, que já
 * liga e exporta essas portas ao Prisma (não são religadas aqui).
 */
@Module({
  imports: [SlotsModule, NotificationsModule],
  controllers: [
    CreateReservationController,
    ListReservationsController,
    GetReservationController,
    GetReservationHistoryController,
    ConfirmReservationController,
    CheckInReservationController,
    CompleteReservationController,
    CancelReservationController,
  ],
  providers: [
    { provide: ReservationsRepository, useClass: PrismaReservationsRepository },
    { provide: ReservationDetailsReader, useClass: PrismaReservationDetailsReader },
    { provide: ReservationHistoryRepository, useClass: PrismaReservationHistoryRepository },
    { provide: CodeGenerator, useClass: RandomCodeGenerator },
    { provide: IdempotencyStore, useClass: PrismaIdempotencyStore },
    IdempotencyInterceptor,
    ReservationResponder,
    // Registra os handlers de eventos no DomainEvents da aplicação (onModuleInit); o EventsModule cria uma instância por app.
    ReservationEventSubscribers,
    {
      provide: CreateReservationUseCase,
      inject: [
        ReservationsRepository,
        SlotsRepository,
        ResourcesRepository,
        CodeGenerator,
        TransactionManager,
        DomainEvents,
        DateProvider,
      ],
      useFactory: (...deps: ConstructorParameters<typeof CreateReservationUseCase>) =>
        new CreateReservationUseCase(...deps),
    },
    {
      provide: ConfirmReservationUseCase,
      inject: [
        ReservationsRepository,
        SlotsRepository,
        TransactionManager,
        DomainEvents,
        DateProvider,
      ],
      useFactory: (...deps: ConstructorParameters<typeof ConfirmReservationUseCase>) =>
        new ConfirmReservationUseCase(...deps),
    },
    {
      provide: CheckInReservationUseCase,
      inject: [
        ReservationsRepository,
        SlotsRepository,
        TransactionManager,
        DomainEvents,
        DateProvider,
      ],
      useFactory: (...deps: ConstructorParameters<typeof CheckInReservationUseCase>) =>
        new CheckInReservationUseCase(...deps),
    },
    {
      provide: CompleteReservationUseCase,
      inject: [
        ReservationsRepository,
        SlotsRepository,
        TransactionManager,
        DomainEvents,
        DateProvider,
      ],
      useFactory: (...deps: ConstructorParameters<typeof CompleteReservationUseCase>) =>
        new CompleteReservationUseCase(...deps),
    },
    {
      provide: CancelReservationUseCase,
      inject: [
        ReservationsRepository,
        SlotsRepository,
        TransactionManager,
        DomainEvents,
        DateProvider,
      ],
      useFactory: (...deps: ConstructorParameters<typeof CancelReservationUseCase>) =>
        new CancelReservationUseCase(...deps),
    },
    {
      provide: GetReservationByIdUseCase,
      inject: [ReservationDetailsReader],
      useFactory: (details: ReservationDetailsReader) => new GetReservationByIdUseCase(details),
    },
    {
      provide: ListReservationsUseCase,
      inject: [ReservationDetailsReader],
      useFactory: (details: ReservationDetailsReader) => new ListReservationsUseCase(details),
    },
    {
      provide: GetReservationHistoryUseCase,
      inject: [ReservationsRepository, ReservationHistoryRepository],
      useFactory: (...deps: ConstructorParameters<typeof GetReservationHistoryUseCase>) =>
        new GetReservationHistoryUseCase(...deps),
    },
  ],
  exports: [ReservationsRepository, ReservationHistoryRepository, ReservationDetailsReader],
})
export class ReservationsModule {}
