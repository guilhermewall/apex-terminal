import { Module } from '@nestjs/common';
import { DomainEvents } from '@/core/events/domain-events';
import { DateProvider } from '@/core/ports/date-provider';
import { TransactionManager } from '@/core/ports/transaction-manager';
import { ResourcesRepository } from '@/modules/slots/domain/slot/application/repositories/resources.repository';
import { SlotAvailabilityReader } from '@/modules/slots/domain/slot/application/repositories/slot-availability.reader';
import { SlotBoardReader } from '@/modules/slots/domain/slot/application/repositories/slot-board.reader';
import { SlotReservationsCounter } from '@/modules/slots/domain/slot/application/repositories/slot-reservations-counter';
import { SlotsRepository } from '@/modules/slots/domain/slot/application/repositories/slots.repository';
import { CreateSlotUseCase } from '@/modules/slots/domain/slot/application/use-cases/create-slot.use-case';
import { GetPublicSlotUseCase } from '@/modules/slots/domain/slot/application/use-cases/get-public-slot.use-case';
import { GetResourceUseCase } from '@/modules/slots/domain/slot/application/use-cases/get-resource.use-case';
import { GetSlotBoardUseCase } from '@/modules/slots/domain/slot/application/use-cases/get-slot-board.use-case';
import { ListAvailableSlotsUseCase } from '@/modules/slots/domain/slot/application/use-cases/list-available-slots.use-case';
import { ListResourcesUseCase } from '@/modules/slots/domain/slot/application/use-cases/list-resources.use-case';
import { RemoveSlotUseCase } from '@/modules/slots/domain/slot/application/use-cases/remove-slot.use-case';
import { PrismaResourcesRepository } from '@/modules/slots/infra/database/repositories/prisma-resources';
import { PrismaSlotAvailabilityReader } from '@/modules/slots/infra/database/repositories/prisma-slot-availability.reader';
import { PrismaSlotBoardReader } from '@/modules/slots/infra/database/repositories/prisma-slot-board.reader';
import { PrismaSlotReservationsCounter } from '@/modules/slots/infra/database/repositories/prisma-slot-reservations-counter';
import { PrismaSlotsRepository } from '@/modules/slots/infra/database/repositories/prisma-slots';
import { SlotEventSubscribers } from '@/modules/slots/infra/events/slot-event-subscribers';
import { CreateSlotController } from './controllers/create-slot.controller';
import { GetPublicSlotController } from './controllers/get-public-slot.controller';
import { GetResourceController } from './controllers/get-resource.controller';
import { GetSlotBoardController } from './controllers/get-slot-board.controller';
import { ListAvailableSlotsController } from './controllers/list-available-slots.controller';
import { ListResourcesController } from './controllers/list-resources.controller';
import { RemoveSlotController } from './controllers/remove-slot.controller';

/**
 * Use cases são classes puras: montados por fábrica, com as portas ligadas ao Prisma.
 * O PrismaSlotsRepository recebe o DomainEvents global (EventsModule) por injeção.
 */
@Module({
  controllers: [
    ListResourcesController,
    GetResourceController,
    ListAvailableSlotsController,
    GetSlotBoardController,
    GetPublicSlotController,
    CreateSlotController,
    RemoveSlotController,
  ],
  providers: [
    { provide: ResourcesRepository, useClass: PrismaResourcesRepository },
    { provide: SlotsRepository, useClass: PrismaSlotsRepository },
    { provide: SlotAvailabilityReader, useClass: PrismaSlotAvailabilityReader },
    { provide: SlotBoardReader, useClass: PrismaSlotBoardReader },
    { provide: SlotReservationsCounter, useClass: PrismaSlotReservationsCounter },
    // Revalidação do cache público em slot.created/slot.removed (onModuleInit).
    SlotEventSubscribers,
    {
      provide: ListResourcesUseCase,
      inject: [ResourcesRepository],
      useFactory: (resources: ResourcesRepository) => new ListResourcesUseCase(resources),
    },
    {
      provide: GetResourceUseCase,
      inject: [ResourcesRepository],
      useFactory: (resources: ResourcesRepository) => new GetResourceUseCase(resources),
    },
    {
      provide: ListAvailableSlotsUseCase,
      inject: [SlotAvailabilityReader, DateProvider],
      useFactory: (availability: SlotAvailabilityReader, dates: DateProvider) =>
        new ListAvailableSlotsUseCase(availability, dates),
    },
    {
      provide: GetPublicSlotUseCase,
      inject: [SlotAvailabilityReader, DateProvider],
      useFactory: (availability: SlotAvailabilityReader, dates: DateProvider) =>
        new GetPublicSlotUseCase(availability, dates),
    },
    {
      provide: GetSlotBoardUseCase,
      inject: [SlotBoardReader],
      useFactory: (board: SlotBoardReader) => new GetSlotBoardUseCase(board),
    },
    {
      provide: CreateSlotUseCase,
      inject: [
        ResourcesRepository,
        SlotsRepository,
        TransactionManager,
        DomainEvents,
        DateProvider,
      ],
      useFactory: (...deps: ConstructorParameters<typeof CreateSlotUseCase>) =>
        new CreateSlotUseCase(...deps),
    },
    {
      provide: RemoveSlotUseCase,
      inject: [
        SlotsRepository,
        SlotReservationsCounter,
        TransactionManager,
        DomainEvents,
        DateProvider,
      ],
      useFactory: (...deps: ConstructorParameters<typeof RemoveSlotUseCase>) =>
        new RemoveSlotUseCase(...deps),
    },
  ],
  // Portas ligadas ao Prisma uma única vez aqui; o módulo de reservas importa SlotsModule
  // em vez de religar (e instanciar de novo) os mesmos repositórios.
  exports: [
    ResourcesRepository,
    SlotsRepository,
    SlotAvailabilityReader,
    SlotBoardReader,
    SlotReservationsCounter,
  ],
})
export class SlotsModule {}
