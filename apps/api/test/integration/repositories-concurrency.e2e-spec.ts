import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DomainEvents } from '@/core/events/domain-events';
import { PrismaService } from '@/infra/database/prisma.service';
import { PrismaTransactionManager } from '@/infra/database/prisma-transaction-manager';
import { CreateReservationUseCase } from '@/modules/reservations/domain/reservation/application/use-cases/create-reservation.use-case';
import { PrismaReservationsRepository } from '@/modules/reservations/infra/database/repositories/prisma-reservations';
import { RemoveSlotUseCase } from '@/modules/slots/domain/slot/application/use-cases/remove-slot.use-case';
import type { Slot } from '@/modules/slots/domain/slot/enterprise/entities/slot';
import { PrismaResourcesRepository } from '@/modules/slots/infra/database/repositories/prisma-resources';
import { PrismaSlotReservationsCounter } from '@/modules/slots/infra/database/repositories/prisma-slot-reservations-counter';
import { PrismaSlotsRepository } from '@/modules/slots/infra/database/repositories/prisma-slots';
import { FakeCodeGenerator } from '@test/fakes/fake-code-generator';
import { FakeDateProvider } from '@test/fakes/fake-date-provider';
import { createTestApp } from './helpers/create-test-app';
import { resetDatabase } from './helpers/reset-database';
import { seedResource, seedSlot, seedUser } from './helpers/seed';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Segura o lock por um tempo depois de carregar o slot, para forçar a interleavação. */
class HoldingSlotsRepository extends PrismaSlotsRepository {
  holdMs = 0;

  override async findByIdForUpdate(id: string): Promise<Slot | null> {
    const slot = await super.findByIdForUpdate(id);
    if (this.holdMs > 0) await sleep(this.holdMs);
    return slot;
  }
}

describe('RemoveSlot x CreateReservation: corrida entre transações reais', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let adminId: string;
  let slotId: string;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
    adminId = (await seedUser(prisma)).id;
    const resource = await seedResource(prisma, { capacity: null });
    slotId = (
      await seedSlot(prisma, resource.id, adminId, '2030-01-15T10:00:00Z', '2030-01-15T11:00:00Z')
    ).id;
  });

  /** Dois conjuntos de casos de uso independentes, como duas requisições HTTP simultâneas. */
  function makeActors() {
    const tm = app.get(PrismaTransactionManager);
    const events = new DomainEvents();
    const dates = new FakeDateProvider();

    const build = (code: string) => {
      const slots = new HoldingSlotsRepository(prisma, events);
      return {
        slots,
        create: new CreateReservationUseCase(
          new PrismaReservationsRepository(prisma, events),
          slots,
          new PrismaResourcesRepository(prisma),
          new FakeCodeGenerator([code]),
          tm,
          events,
          dates,
        ),
        remove: new RemoveSlotUseCase(
          slots,
          new PrismaSlotReservationsCounter(prisma),
          tm,
          events,
          dates,
        ),
      };
    };
    return { a: build('APX-AAAA'), b: build('APX-BBBB') };
  }

  const admin = { userId: '', role: 'ADMIN' as const };
  const createInput = () => ({
    actor: { ...admin, userId: adminId },
    slotId,
    passenger: { fullName: 'Maria Souza', document: '52998224725', email: 'maria@example.com' },
  });
  const removeInput = () => ({ actor: { ...admin, userId: adminId }, slotId });

  async function assertConsistent() {
    const slot = await prisma.slot.findUniqueOrThrow({ where: { id: slotId } });
    const live = await prisma.reservation.count({
      where: { slotId, status: { not: 'CANCELLED' } },
    });
    expect(slot.deletedAt !== null && live > 0).toBe(false);
    return { removed: slot.deletedAt !== null, live };
  }

  it('criação chega primeiro: a remoção espera, vê a reserva e é recusada', async () => {
    const { a, b } = makeActors();
    a.slots.holdMs = 300;

    const creating = a.create.execute(createInput());
    await sleep(100); // a já travou o slot e está segurando
    const removing = b.remove.execute(removeInput());
    const [created, removed] = await Promise.all([creating, removing]);

    expect(created.isRight()).toBe(true);
    expect(removed.isLeft()).toBe(true);
    expect(removed.value).toMatchObject({ code: 'SLOT_HAS_RESERVATIONS' });
    expect(await assertConsistent()).toEqual({ removed: false, live: 1 });
  });

  it('remoção chega primeiro: a criação espera, vê o slot removido e é recusada', async () => {
    const { a, b } = makeActors();
    a.slots.holdMs = 300;

    const removing = a.remove.execute(removeInput());
    await sleep(100);
    const creating = b.create.execute(createInput());
    const [removed, created] = await Promise.all([removing, creating]);

    expect(removed.isRight()).toBe(true);
    expect(created.isLeft()).toBe(true);
    expect(created.value).toMatchObject({ code: 'SLOT_NOT_AVAILABLE' });
    expect(await assertConsistent()).toEqual({ removed: true, live: 0 });
  });

  it('sem sincronização artificial, 15 rodadas terminam sempre consistentes e com um único vencedor', async () => {
    for (let round = 0; round < 15; round += 1) {
      await resetDatabase(prisma);
      adminId = (await seedUser(prisma)).id;
      const resource = await seedResource(prisma, { capacity: null });
      slotId = (
        await seedSlot(prisma, resource.id, adminId, '2030-01-15T10:00:00Z', '2030-01-15T11:00:00Z')
      ).id;
      const { a, b } = makeActors();

      const [created, removed] = await Promise.all([
        a.create.execute(createInput()),
        b.remove.execute(removeInput()),
      ]);

      expect(created.isRight() !== removed.isRight()).toBe(true);
      const state = await assertConsistent();
      expect(state.removed).toBe(removed.isRight());
    }
  });
});
