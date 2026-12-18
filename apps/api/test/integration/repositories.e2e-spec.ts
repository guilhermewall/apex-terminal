import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { UniqueEntityId } from '@/core/entities/unique-entity-id';
import { DomainEvents } from '@/core/events/domain-events';
import { PrismaService } from '@/infra/database/prisma.service';
import { PrismaTransactionManager } from '@/infra/database/prisma-transaction-manager';
import { PrismaReservationMapper } from '@/modules/reservations/infra/database/mappers/prisma-reservation.mapper';
import { PrismaReservationDetailsReader } from '@/modules/reservations/infra/database/repositories/prisma-reservation-details.reader';
import { PrismaReservationHistoryRepository } from '@/modules/reservations/infra/database/repositories/prisma-reservation-history';
import { PrismaReservationsRepository } from '@/modules/reservations/infra/database/repositories/prisma-reservations';
import { SlotAlreadyBookedError } from '@/modules/reservations/domain/reservation/application/use-cases/errors/slot-already-booked.error';
import { SlotOverlapError } from '@/modules/slots/domain/slot/application/use-cases/errors/slot-overlap.error';
import { resolveSlotBoardStatus } from '@/modules/slots/domain/slot/enterprise/services/resolve-slot-board-status';
import { PrismaResourcesRepository } from '@/modules/slots/infra/database/repositories/prisma-resources';
import { PrismaSlotAvailabilityReader } from '@/modules/slots/infra/database/repositories/prisma-slot-availability.reader';
import { PrismaSlotBoardReader } from '@/modules/slots/infra/database/repositories/prisma-slot-board.reader';
import { PrismaSlotReservationsCounter } from '@/modules/slots/infra/database/repositories/prisma-slot-reservations-counter';
import { PrismaSlotsRepository } from '@/modules/slots/infra/database/repositories/prisma-slots';
import {
  makePassenger,
  makeReservation,
  makePartySize,
  makeCode,
} from '@test/factories/make-reservation';
import { makeSlot, makeWindow } from '@test/factories/make-slot';
import { createTestApp } from './helpers/create-test-app';
import { resetDatabase } from './helpers/reset-database';
import { nextCode, seedReservation, seedResource, seedSlot, seedUser } from './helpers/seed';

/** Espia eventos por fase: conta quantas vezes cada um foi despachado. */
function spyEvents(domainEvents: DomainEvents, names: string[]) {
  const calls: { name: string; phase: string }[] = [];
  for (const name of names) {
    domainEvents.register(
      name,
      { handle: async () => void calls.push({ name, phase: 'pre' }) },
      'pre-commit',
    );
    domainEvents.register(
      name,
      { handle: async () => void calls.push({ name, phase: 'post' }) },
      'post-commit',
    );
  }
  return calls;
}

describe('repositórios Prisma e read models', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let domainEvents: DomainEvents;
  let adminId: string;

  let resources: PrismaResourcesRepository;
  let slots: PrismaSlotsRepository;
  let counter: PrismaSlotReservationsCounter;
  let availability: PrismaSlotAvailabilityReader;
  let board: PrismaSlotBoardReader;
  let reservations: PrismaReservationsRepository;
  let details: PrismaReservationDetailsReader;
  let history: PrismaReservationHistoryRepository;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
    domainEvents = new DomainEvents();
    resources = new PrismaResourcesRepository(prisma);
    slots = new PrismaSlotsRepository(prisma, domainEvents);
    counter = new PrismaSlotReservationsCounter(prisma);
    availability = new PrismaSlotAvailabilityReader(prisma);
    board = new PrismaSlotBoardReader(prisma);
    reservations = new PrismaReservationsRepository(prisma, domainEvents);
    details = new PrismaReservationDetailsReader(prisma);
    history = new PrismaReservationHistoryRepository(prisma);
    adminId = (await seedUser(prisma)).id;
  });

  describe('PrismaResourcesRepository', () => {
    it('findById e findBySlug devolvem o recurso completo; ausente é null', async () => {
      const row = await seedResource(prisma, {
        slug: 'sala-aurora',
        name: 'Sala Aurora',
        type: 'VIP_LOUNGE',
        capacity: 12,
        capacityLabel: 'até 12 pessoas',
        amenities: ['Wi-Fi', 'Café'],
        gallery: ['/a.jpg', '/b.jpg'],
      });

      const byId = await resources.findById(row.id);
      const bySlug = await resources.findBySlug('sala-aurora');

      expect(byId?.slug).toBe('sala-aurora');
      expect(byId?.capacity).toBe(12);
      expect(byId?.capacityLabel).toBe('até 12 pessoas');
      expect(byId?.amenities).toEqual(['Wi-Fi', 'Café']);
      expect(byId?.gallery).toEqual(['/a.jpg', '/b.jpg']);
      expect(bySlug?.id.toString()).toBe(row.id);
      expect(await resources.findById(new UniqueEntityId().toString())).toBeNull();
      expect(await resources.findBySlug('nao-existe')).toBeNull();
    });

    it('list ordena por tipo e nome (pt-BR: "Ágora" antes de "Aurora") e filtra por tipo', async () => {
      await seedResource(prisma, { slug: 'a1', name: 'Aurora', type: 'VIP_LOUNGE' });
      await seedResource(prisma, { slug: 'a2', name: 'Ágora', type: 'VIP_LOUNGE' });
      await seedResource(prisma, { slug: 'h1', name: 'Hangar 3', type: 'HANGAR' });
      await seedResource(prisma, { slug: 'g1', name: 'Portão A', type: 'GATE' });

      const all = await resources.list();
      expect(all.map((r) => r.name)).toEqual(['Portão A', 'Hangar 3', 'Ágora', 'Aurora']);

      const lounges = await resources.list({ type: 'VIP_LOUNGE' });
      expect(lounges.map((r) => r.name)).toEqual(['Ágora', 'Aurora']);
    });
  });

  describe('PrismaSlotsRepository', () => {
    it('create persiste, findById reidrata e despacha pre-commit', async () => {
      const resource = await seedResource(prisma);
      const calls = spyEvents(domainEvents, ['slot.created']);
      const slot = makeSlot({
        resourceId: new UniqueEntityId(resource.id),
        createdBy: adminId,
        window: makeWindow(new Date('2030-01-15T10:00:00Z'), new Date('2030-01-15T11:00:00Z')),
      });
      // makeSlot usa restore (sem eventos); registra um evento real via Slot.create.
      const { Slot } = await import('@/modules/slots/domain/slot/enterprise/entities/slot');
      const created = Slot.create(
        { resourceId: slot.resourceId, window: slot.window, createdBy: adminId },
        new Date('2026-12-17T12:00:00Z'),
      );

      await slots.create(created);

      const found = await slots.findById(created.id.toString());
      expect(found?.window.startsAt.toISOString()).toBe('2030-01-15T10:00:00.000Z');
      expect(found?.window.endsAt.toISOString()).toBe('2030-01-15T11:00:00.000Z');
      expect(found?.resourceId.toString()).toBe(resource.id);
      expect(found?.createdBy).toBe(adminId);
      expect(found?.deletedAt).toBeNull();
      expect(found?.createdAt.toISOString()).toBe('2026-12-17T12:00:00.000Z');
      expect(calls).toEqual([{ name: 'slot.created', phase: 'pre' }]);
    });

    it('PrismaSlotsRepository.create lança SlotOverlapError em sobreposição, com a mensagem amigável', async () => {
      const resource = await seedResource(prisma);
      await seedSlot(prisma, resource.id, adminId, '2030-01-15T10:00:00Z', '2030-01-15T12:00:00Z');
      const clash = makeSlot({
        resourceId: new UniqueEntityId(resource.id),
        createdBy: adminId,
        window: makeWindow(new Date('2030-01-15T11:00:00Z'), new Date('2030-01-15T13:00:00Z')),
      });

      const error = await slots.create(clash).catch((e: unknown) => e);

      expect(error).toBeInstanceOf(SlotOverlapError);
      expect((error as SlotOverlapError).message).toBe(
        'Já existe um slot neste recurso que sobrepõe este horário.',
      );
      expect((error as Error).message).not.toMatch(/slot_no_overlap|23P01|constraint/i);
    });

    it('não despacha pre-commit quando a escrita lança (sobreposição)', async () => {
      const resource = await seedResource(prisma);
      await seedSlot(prisma, resource.id, adminId, '2030-01-15T10:00:00Z', '2030-01-15T12:00:00Z');
      const calls = spyEvents(domainEvents, ['slot.created']);
      const { Slot } = await import('@/modules/slots/domain/slot/enterprise/entities/slot');
      const clash = Slot.create(
        {
          resourceId: new UniqueEntityId(resource.id),
          window: makeWindow(new Date('2030-01-15T11:00:00Z'), new Date('2030-01-15T13:00:00Z')),
          createdBy: adminId,
        },
        new Date('2026-12-17T12:00:00Z'),
      );

      await expect(slots.create(clash)).rejects.toBeInstanceOf(SlotOverlapError);

      expect(calls).toEqual([]);
    });

    it('findOverlapping ignora removidos e aceita janelas que só se tocam', async () => {
      const resource = await seedResource(prisma);
      await seedSlot(prisma, resource.id, adminId, '2030-01-15T10:00:00Z', '2030-01-15T11:00:00Z');
      await seedSlot(
        prisma,
        resource.id,
        adminId,
        '2030-01-15T13:00:00Z',
        '2030-01-15T14:00:00Z',
        new Date(),
      );
      const rid = resource.id;

      const hit = await slots.findOverlapping(
        rid,
        makeWindow(new Date('2030-01-15T10:30:00Z'), new Date('2030-01-15T11:30:00Z')),
      );
      const touching = await slots.findOverlapping(
        rid,
        makeWindow(new Date('2030-01-15T11:00:00Z'), new Date('2030-01-15T12:00:00Z')),
      );
      const removed = await slots.findOverlapping(
        rid,
        makeWindow(new Date('2030-01-15T13:00:00Z'), new Date('2030-01-15T14:00:00Z')),
      );

      expect(hit).not.toBeNull();
      expect(touching).toBeNull();
      expect(removed).toBeNull();
    });

    it('save grava a remoção lógica e despacha pre-commit', async () => {
      const resource = await seedResource(prisma);
      const row = await seedSlot(
        prisma,
        resource.id,
        adminId,
        '2030-01-15T10:00:00Z',
        '2030-01-15T11:00:00Z',
      );
      const calls = spyEvents(domainEvents, ['slot.removed']);
      const slot = (await slots.findById(row.id))!;

      slot.remove(new Date('2030-01-01T00:00:00Z'));
      await slots.save(slot);

      const after = await prisma.slot.findUniqueOrThrow({ where: { id: row.id } });
      expect(after.deletedAt?.toISOString()).toBe('2030-01-01T00:00:00.000Z');
      expect(calls).toEqual([{ name: 'slot.removed', phase: 'pre' }]);
    });
  });

  describe('PrismaSlotReservationsCounter', () => {
    it('conta só as reservas não canceladas do slot', async () => {
      const resource = await seedResource(prisma);
      const slot = await seedSlot(
        prisma,
        resource.id,
        adminId,
        '2030-01-15T10:00:00Z',
        '2030-01-15T11:00:00Z',
      );
      const other = await seedSlot(
        prisma,
        resource.id,
        adminId,
        '2030-01-15T12:00:00Z',
        '2030-01-15T13:00:00Z',
      );
      await seedReservation(prisma, slot.id, adminId, { status: 'PENDING' });
      await seedReservation(prisma, slot.id, adminId, { status: 'CONFIRMED' });
      await seedReservation(prisma, slot.id, adminId, { status: 'CANCELLED' });
      await seedReservation(prisma, other.id, adminId, { status: 'PENDING' });

      expect(await counter.countNonCancelled(slot.id)).toBe(2);
      expect(await counter.countNonCancelled(other.id)).toBe(1);
      expect(await counter.countNonCancelled(new UniqueEntityId().toString())).toBe(0);
    });
  });

  describe('PrismaSlotAvailabilityReader', () => {
    const now = new Date('2030-01-15T08:00:00Z');
    const day = '2030-01-15';

    it('exclui slots iniciados, removidos e ocupados; mantém recursos sem capacidade e PENDING', async () => {
      const resource = await seedResource(prisma, {
        name: 'Serviço',
        type: 'FUEL',
        capacity: null,
      });
      const free = await seedSlot(
        prisma,
        resource.id,
        adminId,
        '2030-01-15T14:00:00Z',
        '2030-01-15T15:00:00Z',
      );
      const started = await seedSlot(
        prisma,
        resource.id,
        adminId,
        '2030-01-15T07:00:00Z',
        '2030-01-15T07:30:00Z',
      );
      const removed = await seedSlot(
        prisma,
        resource.id,
        adminId,
        '2030-01-15T16:00:00Z',
        '2030-01-15T17:00:00Z',
        new Date(),
      );
      const occupied = await seedSlot(
        prisma,
        resource.id,
        adminId,
        '2030-01-15T18:00:00Z',
        '2030-01-15T19:00:00Z',
      );
      const pendingOnly = await seedSlot(
        prisma,
        resource.id,
        adminId,
        '2030-01-15T20:00:00Z',
        '2030-01-15T21:00:00Z',
      );
      const cancelledOnly = await seedSlot(
        prisma,
        resource.id,
        adminId,
        '2030-01-15T21:00:00Z',
        '2030-01-15T22:00:00Z',
      );
      await seedReservation(prisma, occupied.id, adminId, { status: 'CHECKED_IN' });
      await seedReservation(prisma, pendingOnly.id, adminId, { status: 'PENDING' });
      await seedReservation(prisma, cancelledOnly.id, adminId, { status: 'CANCELLED' });

      const result = await availability.listByDay({
        date: day,
        now,
        partySize: 50,
        availability: 'free',
      });

      const ids = result.map((r) => r.slot.id.toString());
      expect(ids).toEqual([free.id, pendingOnly.id, cancelledOnly.id]);
      expect(ids).not.toContain(started.id);
      expect(ids).not.toContain(removed.id);
      expect(ids).not.toContain(occupied.id);
      // Read model público: só slot e recurso, nada de reserva ou passageiro.
      expect(Object.keys(result[0]!).sort()).toEqual(['available', 'resource', 'slot']);
      expect(result.every((r) => r.available)).toBe(true);
    });

    it('filtra por tipo, recurso e capacidade (null mantém)', async () => {
      const small = await seedResource(prisma, { name: 'Pequena', capacity: 4 });
      const big = await seedResource(prisma, { name: 'Grande', capacity: 20 });
      const service = await seedResource(prisma, {
        name: 'Abastecimento',
        type: 'FUEL',
        capacity: null,
      });
      for (const r of [small, big, service]) {
        await seedSlot(prisma, r.id, adminId, '2030-01-15T14:00:00Z', '2030-01-15T15:00:00Z');
      }

      const names = async (q: Partial<Parameters<typeof availability.listByDay>[0]>) =>
        (await availability.listByDay({ date: day, now, availability: 'free', ...q })).map(
          (r) => r.resource.name,
        );

      expect(await names({ partySize: 10 })).toEqual(['Abastecimento', 'Grande']);
      expect(await names({ resourceType: 'FUEL' })).toEqual(['Abastecimento']);
      expect(await names({ resourceId: small.id })).toEqual(['Pequena']);
    });

    it('filtra o dia em America/Sao_Paulo (23:30 BRT entra; 21:30 BRT do dia anterior não)', async () => {
      const resource = await seedResource(prisma);
      const inside = await seedSlot(
        prisma,
        resource.id,
        adminId,
        '2026-12-18T02:30:00Z',
        '2026-12-18T03:00:00Z',
      );
      await seedSlot(prisma, resource.id, adminId, '2026-12-17T00:30:00Z', '2026-12-17T01:00:00Z');
      const sameDayLate = await seedSlot(
        prisma,
        resource.id,
        adminId,
        '2026-12-17T10:00:00Z',
        '2026-12-17T11:00:00Z',
      );

      const result = await availability.listByDay({
        date: '2026-12-17',
        now: new Date('2026-12-16T00:00:00Z'),
        availability: 'free',
      });

      expect(result.map((r) => r.slot.id.toString())).toEqual([sameDayLate.id, inside.id]);
    });

    it('availability "all" devolve também os ocupantes, com available false, sem expor reserva', async () => {
      const resource = await seedResource(prisma);
      const free = await seedSlot(
        prisma,
        resource.id,
        adminId,
        '2030-01-15T13:00:00Z',
        '2030-01-15T14:00:00Z',
      );
      const occupied = await seedSlot(
        prisma,
        resource.id,
        adminId,
        '2030-01-15T15:00:00Z',
        '2030-01-15T16:00:00Z',
      );
      const started = await seedSlot(
        prisma,
        resource.id,
        adminId,
        '2029-12-31T10:00:00Z',
        '2030-01-15T10:00:00Z',
      );
      await seedReservation(prisma, occupied.id, adminId, { status: 'CONFIRMED' });
      await seedReservation(prisma, free.id, adminId, { status: 'PENDING' });

      const result = await availability.listByDay({ date: day, now, availability: 'all' });

      expect(result.map((r) => [r.slot.id.toString(), r.available])).toEqual([
        [free.id, true],
        [occupied.id, false],
      ]);
      expect(result.map((r) => r.slot.id.toString())).not.toContain(started.id);
      expect(Object.keys(result[0]!).sort()).toEqual(['available', 'resource', 'slot']);
    });

    it('findById devolve slot, recurso e available; removido e malformado dão null', async () => {
      const resource = await seedResource(prisma);
      const free = await seedSlot(
        prisma,
        resource.id,
        adminId,
        '2030-01-15T13:00:00Z',
        '2030-01-15T14:00:00Z',
      );
      const occupied = await seedSlot(
        prisma,
        resource.id,
        adminId,
        '2030-01-15T15:00:00Z',
        '2030-01-15T16:00:00Z',
      );
      const started = await seedSlot(
        prisma,
        resource.id,
        adminId,
        '2029-12-31T10:00:00Z',
        '2030-01-15T10:00:00Z',
      );
      const removed = await seedSlot(
        prisma,
        resource.id,
        adminId,
        '2030-01-15T17:00:00Z',
        '2030-01-15T18:00:00Z',
        new Date(),
      );
      await seedReservation(prisma, occupied.id, adminId, { status: 'COMPLETED' });

      const found = await availability.findById(free.id, now);
      expect(found?.resource.id.toString()).toBe(resource.id);
      expect(found?.available).toBe(true);
      expect((await availability.findById(occupied.id, now))?.available).toBe(false);
      expect((await availability.findById(started.id, now))?.available).toBe(false);
      expect(await availability.findById(removed.id, now)).toBeNull();
      expect(await availability.findById('nao-e-uuid', now)).toBeNull();
      expect(await availability.findById('0b7e5c34-6f3c-4a43-9f75-2f1d5b7b7c11', now)).toBeNull();
    });

    it('ordena por início e depois pelo nome do recurso, com acentos em pt-BR', async () => {
      const aurora = await seedResource(prisma, { slug: 'aurora', name: 'Aurora' });
      const agora = await seedResource(prisma, { slug: 'agora', name: 'Ágora' });
      const zenite = await seedResource(prisma, { slug: 'zenite', name: 'Zênite' });
      const early = await seedResource(prisma, { slug: 'early', name: 'Zulu' });
      await seedSlot(prisma, zenite.id, adminId, '2030-01-15T14:00:00Z', '2030-01-15T15:00:00Z');
      await seedSlot(prisma, aurora.id, adminId, '2030-01-15T14:00:00Z', '2030-01-15T15:00:00Z');
      await seedSlot(prisma, agora.id, adminId, '2030-01-15T14:00:00Z', '2030-01-15T15:00:00Z');
      await seedSlot(prisma, early.id, adminId, '2030-01-15T13:00:00Z', '2030-01-15T14:00:00Z');

      const result = await availability.listByDay({ date: day, now, availability: 'free' });

      expect(result.map((r) => r.resource.name)).toEqual(['Zulu', 'Ágora', 'Aurora', 'Zênite']);
    });
  });

  describe('PrismaSlotBoardReader', () => {
    it('SlotBoardReader agrega PENDING com pendingCount', async () => {
      const resource = await seedResource(prisma, { name: 'Sala Aurora' });
      const pendingSlot = await seedSlot(
        prisma,
        resource.id,
        adminId,
        '2030-01-15T14:00:00Z',
        '2030-01-15T15:00:00Z',
      );
      const bookedSlot = await seedSlot(
        prisma,
        resource.id,
        adminId,
        '2030-01-15T15:00:00Z',
        '2030-01-15T16:00:00Z',
      );
      const freeSlot = await seedSlot(
        prisma,
        resource.id,
        adminId,
        '2030-01-15T16:00:00Z',
        '2030-01-15T17:00:00Z',
      );
      await seedReservation(prisma, pendingSlot.id, adminId, { status: 'PENDING' });
      await seedReservation(prisma, pendingSlot.id, adminId, { status: 'PENDING' });
      await seedReservation(prisma, pendingSlot.id, adminId, { status: 'CANCELLED' });
      const occupant = await seedReservation(prisma, bookedSlot.id, adminId, {
        status: 'CONFIRMED',
      });
      await seedReservation(prisma, bookedSlot.id, adminId, { status: 'PENDING' });
      const cancelledSlot = await seedSlot(
        prisma,
        resource.id,
        adminId,
        '2030-01-15T18:00:00Z',
        '2030-01-15T19:00:00Z',
      );
      const latestCancelled = await seedReservation(prisma, cancelledSlot.id, adminId, {
        status: 'CANCELLED',
        cancelledAt: new Date('2030-01-14T20:00:00Z'),
      });
      await seedReservation(prisma, cancelledSlot.id, adminId, {
        status: 'CANCELLED',
        cancelledAt: new Date('2030-01-14T10:00:00Z'),
      });

      const rows = await board.board('2030-01-15');

      expect(rows).toHaveLength(1);
      const resolved = rows[0]!.slots.map((s) => ({
        id: s.slot.id.toString(),
        ...resolveSlotBoardStatus(s.reservations),
      }));
      expect(resolved).toEqual([
        { id: pendingSlot.id, status: 'PENDING', pendingCount: 2, reservationId: null },
        { id: bookedSlot.id, status: 'CONFIRMED', pendingCount: 1, reservationId: occupant.id },
        { id: freeSlot.id, status: 'FREE', pendingCount: 0, reservationId: null },
        {
          id: cancelledSlot.id,
          status: 'CANCELLED',
          pendingCount: 0,
          reservationId: latestCancelled.id,
        },
      ]);
    });

    it('traz o nome do criador do slot e cai em "Usuário removido" quando ele não existe mais', async () => {
      const resource = await seedResource(prisma, { name: 'Sala Aurora' });
      const author = await seedUser(prisma, { name: 'Paulo Reis' });
      await seedSlot(
        prisma,
        resource.id,
        author.id,
        '2030-01-15T14:00:00Z',
        '2030-01-15T15:00:00Z',
      );
      const removed = await seedUser(prisma, { name: 'Ex-criador' });
      await seedSlot(
        prisma,
        resource.id,
        removed.id,
        '2030-01-15T15:00:00Z',
        '2030-01-15T16:00:00Z',
      );
      // Slot.createdById não tem FK: apagar o usuário (sem outras dependências) deixa o slot órfão.
      await prisma.user.delete({ where: { id: removed.id } });

      const rows = await board.board('2030-01-15');

      expect(rows[0]!.slots.map((s) => s.createdByName)).toEqual([
        'Paulo Reis',
        'Usuário removido',
      ]);
    });

    it('devolve o formato cru, sem slots removidos nem de outro dia, e inclui recursos sem slots', async () => {
      const withSlots = await seedResource(prisma, { slug: 'b', name: 'Beta', type: 'GATE' });
      await seedResource(prisma, { slug: 'a', name: 'Alfa', type: 'GATE' });
      await seedSlot(prisma, withSlots.id, adminId, '2030-01-15T14:00:00Z', '2030-01-15T15:00:00Z');
      await seedSlot(
        prisma,
        withSlots.id,
        adminId,
        '2030-01-15T15:00:00Z',
        '2030-01-15T16:00:00Z',
        new Date(),
      );
      await seedSlot(prisma, withSlots.id, adminId, '2030-01-16T14:00:00Z', '2030-01-16T15:00:00Z');

      const rows = await board.board('2030-01-15');

      expect(rows.map((r) => r.resource.name)).toEqual(['Alfa', 'Beta']);
      expect(rows[0]!.slots).toEqual([]);
      expect(rows[1]!.slots).toHaveLength(1);
      expect(Object.keys(rows[1]!.slots[0]!).sort()).toEqual([
        'createdByName',
        'reservations',
        'slot',
      ]);
      expect(rows[1]!.slots[0]!.createdByName).toBe('Admin Apex');
    });

    it('ordena recursos por tipo e nome (pt-BR) e slots por início', async () => {
      await seedResource(prisma, { slug: 'v2', name: 'Aurora', type: 'VIP_LOUNGE' });
      await seedResource(prisma, { slug: 'v1', name: 'Ágora', type: 'VIP_LOUNGE' });
      const gate = await seedResource(prisma, { slug: 'g', name: 'Portão', type: 'GATE' });
      const late = await seedSlot(
        prisma,
        gate.id,
        adminId,
        '2030-01-15T18:00:00Z',
        '2030-01-15T19:00:00Z',
      );
      const early = await seedSlot(
        prisma,
        gate.id,
        adminId,
        '2030-01-15T12:00:00Z',
        '2030-01-15T13:00:00Z',
      );

      const rows = await board.board('2030-01-15');

      expect(rows.map((r) => r.resource.name)).toEqual(['Portão', 'Ágora', 'Aurora']);
      expect(rows[0]!.slots.map((s) => s.slot.id.toString())).toEqual([early.id, late.id]);
    });
  });

  describe('PrismaReservationsRepository', () => {
    async function slotFixture() {
      const resource = await seedResource(prisma, { capacity: 10 });
      const slot = await seedSlot(
        prisma,
        resource.id,
        adminId,
        '2030-01-15T10:00:00Z',
        '2030-01-15T11:00:00Z',
      );
      return { resource, slot };
    }

    function newReservation(slotId: string, code = 'APX-K7QM') {
      return makeReservation(
        { slotId, code: makeCode(code), createdBy: adminId, partySize: makePartySize(4) },
        new UniqueEntityId(),
      );
    }

    it('mapper faz ida e volta de Reservation sem perder campos', async () => {
      const { slot } = await slotFixture();
      const [confirmer, checker, completer, canceller] = await Promise.all(
        ['c1', 'c2', 'c3', 'c4'].map((n) => seedUser(prisma, { name: n })),
      );
      const original = makeReservation(
        {
          slotId: slot.id,
          code: makeCode('APX-Z9Y8'),
          passenger: makePassenger({ aircraftRegistration: 'PR-XYZ' }),
          partySize: makePartySize(7),
          status: 'CANCELLED',
          notes: 'Chegada pelo hangar sul',
          createdBy: adminId,
          confirmedBy: confirmer!.id,
          checkedInBy: checker!.id,
          completedBy: completer!.id,
          cancelledBy: canceller!.id,
          cancellationReason: 'Passageiro desistiu',
          cancellationCause: 'USER',
          createdAt: new Date('2026-12-17T12:00:00.123Z'),
          updatedAt: new Date('2026-12-17T13:00:00.456Z'),
          confirmedAt: new Date('2026-12-17T12:10:00.000Z'),
          checkedInAt: new Date('2026-12-17T12:20:00.000Z'),
          completedAt: new Date('2026-12-17T12:30:00.000Z'),
          cancelledAt: new Date('2026-12-17T12:40:00.789Z'),
        },
        new UniqueEntityId(),
      );

      const saved = await prisma.reservation.create({
        data: PrismaReservationMapper.toPrisma(original),
      });
      const restored = PrismaReservationMapper.toDomain(saved);

      expect(restored.id.toString()).toBe(original.id.toString());
      expect(restored.code.value).toBe('APX-Z9Y8');
      expect(restored.slotId).toBe(slot.id);
      expect(restored.status).toBe('CANCELLED');
      expect(restored.partySize?.value).toBe(7);
      expect(restored.notes).toBe('Chegada pelo hangar sul');
      expect(restored.passenger.fullName).toBe('Maria Souza');
      expect(restored.passenger.document.value).toBe('52998224725');
      expect(restored.passenger.document.kind).toBe('CPF');
      expect(restored.passenger.email.value).toBe('maria@example.com');
      expect(restored.passenger.aircraftRegistration).toBe('PR-XYZ');
      expect(restored.createdBy).toBe(adminId);
      expect(restored.confirmedBy).toBe(confirmer!.id);
      expect(restored.checkedInBy).toBe(checker!.id);
      expect(restored.completedBy).toBe(completer!.id);
      expect(restored.cancelledBy).toBe(canceller!.id);
      expect(restored.cancellationReason).toBe('Passageiro desistiu');
      expect(restored.createdAt).toEqual(original.createdAt);
      expect(restored.updatedAt).toEqual(original.updatedAt);
      expect(restored.confirmedAt).toEqual(original.confirmedAt);
      expect(restored.checkedInAt).toEqual(original.checkedInAt);
      expect(restored.completedAt).toEqual(original.completedAt);
      expect(restored.cancelledAt).toEqual(original.cancelledAt);
      expect(restored.domainEvents).toEqual([]);
    });

    it('create + findById preservam campos nulos e despacham pre-commit', async () => {
      const { slot } = await slotFixture();
      const calls = spyEvents(domainEvents, ['reservation.created']);
      const { Reservation } =
        await import('@/modules/reservations/domain/reservation/enterprise/entities/reservation');
      const created = Reservation.create(
        {
          code: makeCode('APX-AAAB'),
          slotId: slot.id,
          passenger: makePassenger({ aircraftRegistration: null }),
          partySize: null,
          notes: null,
          createdBy: adminId,
        },
        new Date('2026-12-17T12:00:00Z'),
      );

      await reservations.create(created);

      const found = await reservations.findById(created.id.toString());
      expect(found?.status).toBe('PENDING');
      expect(found?.partySize).toBeNull();
      expect(found?.notes).toBeNull();
      expect(found?.passenger.aircraftRegistration).toBeNull();
      expect(found?.confirmedAt).toBeNull();
      expect(calls).toEqual([{ name: 'reservation.created', phase: 'pre' }]);
      expect(await reservations.findById(new UniqueEntityId().toString())).toBeNull();
    });

    it('save atualiza a reserva existente e despacha pre-commit dos eventos de status', async () => {
      const { slot } = await slotFixture();
      const reservation = newReservation(slot.id);
      await reservations.create(reservation);
      const calls = spyEvents(domainEvents, ['reservation.confirmed']);
      const loaded = (await reservations.findById(reservation.id.toString()))!;

      const result = loaded.confirm(
        { userId: adminId, role: 'ADMIN' },
        new Date('2030-01-01T00:00:00Z'),
        new Date('2030-01-15T10:00:00Z'),
      );
      expect(result.isRight()).toBe(true);
      await reservations.save(loaded);

      const after = await reservations.findById(reservation.id.toString());
      expect(after?.status).toBe('CONFIRMED');
      expect(after?.confirmedBy).toBe(adminId);
      expect(after?.confirmedAt?.toISOString()).toBe('2030-01-01T00:00:00.000Z');
      expect(calls).toEqual([{ name: 'reservation.confirmed', phase: 'pre' }]);
    });

    it('PrismaReservationsRepository.save lança SlotAlreadyBookedError na segunda confirmação do mesmo slot', async () => {
      const { slot } = await slotFixture();
      await seedReservation(prisma, slot.id, adminId, { status: 'CONFIRMED' });
      const second = await seedReservation(prisma, slot.id, adminId, { status: 'PENDING' });
      const loaded = (await reservations.findById(second.id))!;
      loaded.confirm(
        { userId: adminId, role: 'ADMIN' },
        new Date('2030-01-01T00:00:00Z'),
        new Date('2030-01-15T10:00:00Z'),
      );

      await expect(reservations.save(loaded)).rejects.toBeInstanceOf(SlotAlreadyBookedError);
      expect(
        (await prisma.reservation.findUniqueOrThrow({ where: { id: second.id } })).status,
      ).toBe('PENDING');
    });

    it('não despacha pre-commit quando a escrita lança (SlotAlreadyBooked)', async () => {
      const { slot } = await slotFixture();
      await seedReservation(prisma, slot.id, adminId, { status: 'CONFIRMED' });
      const second = await seedReservation(prisma, slot.id, adminId, { status: 'PENDING' });
      const calls = spyEvents(domainEvents, ['reservation.confirmed']);
      const loaded = (await reservations.findById(second.id))!;
      loaded.confirm(
        { userId: adminId, role: 'ADMIN' },
        new Date('2030-01-01T00:00:00Z'),
        new Date('2030-01-15T10:00:00Z'),
      );

      await expect(reservations.save(loaded)).rejects.toBeInstanceOf(SlotAlreadyBookedError);

      expect(calls).toEqual([]);
    });

    it('save só escreve colunas do ciclo de vida (não reescreve código, slot, criador nem passageiro)', async () => {
      const { slot } = await slotFixture();
      const row = await seedReservation(prisma, slot.id, adminId, { status: 'PENDING' });
      const loaded = (await reservations.findById(row.id))!;
      // Outra transação muda o passageiro depois da leitura; o save do ciclo de vida não pode desfazer.
      await prisma.reservation.update({
        where: { id: row.id },
        data: { passengerName: 'Nome Novo' },
      });
      loaded.confirm(
        { userId: adminId, role: 'ADMIN' },
        new Date('2030-01-01T00:00:00Z'),
        new Date('2030-01-15T10:00:00Z'),
      );

      await reservations.save(loaded);

      const after = await prisma.reservation.findUniqueOrThrow({ where: { id: row.id } });
      expect(after.status).toBe('CONFIRMED');
      expect(after.passengerName).toBe('Nome Novo');
    });

    it('P2002 em outra unique (código) NÃO vira SlotAlreadyBookedError', async () => {
      const { slot } = await slotFixture();
      const otherResource = await seedResource(prisma);
      const otherSlot = await seedSlot(
        prisma,
        otherResource.id,
        adminId,
        '2030-01-15T10:00:00Z',
        '2030-01-15T11:00:00Z',
      );
      await reservations.create(newReservation(slot.id, 'APX-DUPL'));

      const error = await reservations
        .create(newReservation(otherSlot.id, 'APX-DUPL'))
        .catch((e: unknown) => e);

      expect(error).not.toBeInstanceOf(SlotAlreadyBookedError);
      expect(error).toMatchObject({ code: 'P2002' });
    });

    it('create também traduz o índice da R1 em SlotAlreadyBookedError', async () => {
      const { slot } = await slotFixture();
      await seedReservation(prisma, slot.id, adminId, { status: 'CONFIRMED' });
      const direct = makeReservation({
        slotId: slot.id,
        code: makeCode('APX-CCCC'),
        status: 'CONFIRMED',
        createdBy: adminId,
      });

      await expect(reservations.create(direct)).rejects.toBeInstanceOf(SlotAlreadyBookedError);
    });

    it('hasOccupying, findPendingBySlot e existsByCode', async () => {
      const { slot } = await slotFixture();
      const pending = await seedReservation(prisma, slot.id, adminId, {
        status: 'PENDING',
        code: 'APX-PEND',
      });
      const occupant = await seedReservation(prisma, slot.id, adminId, {
        status: 'CHECKED_IN',
        code: 'APX-OCCU',
      });

      expect(await reservations.hasOccupying(slot.id)).toBe(true);
      expect(await reservations.hasOccupying(slot.id, occupant.id)).toBe(false);
      expect(await reservations.hasOccupying(slot.id, pending.id)).toBe(true);
      expect((await reservations.findPendingBySlot(slot.id)).map((r) => r.id.toString())).toEqual([
        pending.id,
      ]);
      expect(await reservations.existsByCode('APX-PEND')).toBe(true);
      expect(await reservations.existsByCode('APX-NOPE')).toBe(false);
    });
  });

  describe('PrismaReservationDetailsReader', () => {
    it('ReservationDetailsReader filtra date em America/Sao_Paulo', async () => {
      const resource = await seedResource(prisma);
      const inside = await seedSlot(
        prisma,
        resource.id,
        adminId,
        '2026-12-18T02:30:00Z',
        '2026-12-18T03:00:00Z',
      );
      const outside = await seedSlot(
        prisma,
        resource.id,
        adminId,
        '2026-12-17T00:30:00Z',
        '2026-12-17T01:00:00Z',
      );
      const rIn = await seedReservation(prisma, inside.id, adminId);
      await seedReservation(prisma, outside.id, adminId);

      const { items, total } = await details.list({ date: '2026-12-17', page: 1, pageSize: 20 });

      expect(items.map((d) => d.reservation.id.toString())).toEqual([rIn.id]);
      expect(total).toBe(1);
    });

    it('ReservationDetailsReader pagina e retorna total', async () => {
      const resource = await seedResource(prisma);
      const ids: string[] = [];
      for (let i = 0; i < 5; i += 1) {
        const slot = await seedSlot(
          prisma,
          resource.id,
          adminId,
          `2030-01-15T${10 + i}:00:00Z`,
          `2030-01-15T${10 + i}:30:00Z`,
        );
        ids.push((await seedReservation(prisma, slot.id, adminId)).id);
      }

      const p1 = await details.list({ page: 1, pageSize: 2 });
      const p3 = await details.list({ page: 3, pageSize: 2 });

      expect(p1.total).toBe(5);
      expect(p1.items.map((d) => d.reservation.id.toString())).toEqual(ids.slice(0, 2));
      expect(p3.items.map((d) => d.reservation.id.toString())).toEqual(ids.slice(4));
    });

    it('página além da última devolve itens vazios e total correto', async () => {
      const resource = await seedResource(prisma);
      const slot = await seedSlot(
        prisma,
        resource.id,
        adminId,
        '2030-01-15T10:00:00Z',
        '2030-01-15T11:00:00Z',
      );
      await seedReservation(prisma, slot.id, adminId);

      expect(await details.list({ page: 99, pageSize: 20 })).toEqual({ items: [], total: 1 });
    });

    it('filtra por status e slotId; ordena por início do slot e depois createdAt', async () => {
      const resource = await seedResource(prisma);
      const early = await seedSlot(
        prisma,
        resource.id,
        adminId,
        '2030-01-15T10:00:00Z',
        '2030-01-15T11:00:00Z',
      );
      const late = await seedSlot(
        prisma,
        resource.id,
        adminId,
        '2030-01-15T12:00:00Z',
        '2030-01-15T13:00:00Z',
      );
      const l1 = await seedReservation(prisma, late.id, adminId, {
        createdAt: new Date('2030-01-01T00:00:00Z'),
      });
      const e2 = await seedReservation(prisma, early.id, adminId, {
        createdAt: new Date('2030-01-02T00:00:00Z'),
      });
      const e1 = await seedReservation(prisma, early.id, adminId, {
        createdAt: new Date('2030-01-01T00:00:00Z'),
        status: 'CANCELLED',
      });

      const all = await details.list({ page: 1, pageSize: 20 });
      expect(all.items.map((d) => d.reservation.id.toString())).toEqual([e1.id, e2.id, l1.id]);
      const cancelled = await details.list({ status: 'CANCELLED', page: 1, pageSize: 20 });
      expect(cancelled.items.map((d) => d.reservation.id.toString())).toEqual([e1.id]);
      const bySlot = await details.list({ slotId: late.id, page: 1, pageSize: 20 });
      expect(bySlot.total).toBe(1);
    });

    it('findById junta slot, recurso e nome de quem criou; ausente é null', async () => {
      const creator = await seedUser(prisma, { name: 'Ana Agente', role: 'AGENT' });
      const resource = await seedResource(prisma, { name: 'Sala Aurora' });
      const slot = await seedSlot(
        prisma,
        resource.id,
        adminId,
        '2030-01-15T10:00:00Z',
        '2030-01-15T11:00:00Z',
      );
      const row = await seedReservation(prisma, slot.id, creator.id);

      const found = await details.findById(row.id);

      expect(found?.createdBy).toEqual({ id: creator.id, name: 'Ana Agente' });
      expect(found?.resource.name).toBe('Sala Aurora');
      expect(found?.slot.id.toString()).toBe(slot.id);
      expect(found?.reservation.code.value).toBe(row.code);
      expect(await details.findById(new UniqueEntityId().toString())).toBeNull();
    });
  });

  describe('PrismaReservationHistoryRepository', () => {
    it('append e listByReservation em ordem cronológica, com nome do ator (null para SYSTEM)', async () => {
      const resource = await seedResource(prisma);
      const slot = await seedSlot(
        prisma,
        resource.id,
        adminId,
        '2030-01-15T10:00:00Z',
        '2030-01-15T11:00:00Z',
      );
      const row = await seedReservation(prisma, slot.id, adminId);
      const other = await seedReservation(prisma, slot.id, adminId);
      const base = { reservationId: row.id, actorKind: 'USER' as const };
      await history.append({
        ...base,
        fromStatus: 'PENDING',
        toStatus: 'CANCELLED',
        actorId: null,
        actorKind: 'SYSTEM',
        reason: 'Conflito',
        occurredAt: new Date('2030-01-01T00:02:00Z'),
      });
      await history.append({
        ...base,
        fromStatus: null,
        toStatus: 'PENDING',
        actorId: adminId,
        reason: null,
        occurredAt: new Date('2030-01-01T00:00:00Z'),
      });
      await history.append({
        ...base,
        reservationId: other.id,
        fromStatus: null,
        toStatus: 'PENDING',
        actorId: adminId,
        reason: null,
        occurredAt: new Date('2030-01-01T00:01:00Z'),
      });

      const list = await history.listByReservation(row.id);

      expect(list.map((e) => e.toStatus)).toEqual(['PENDING', 'CANCELLED']);
      expect(list[0]).toMatchObject({
        fromStatus: null,
        actor: { id: adminId, name: 'Admin Apex' },
        actorKind: 'USER',
        reason: null,
      });
      expect(list[1]).toMatchObject({ actor: null, actorKind: 'SYSTEM', reason: 'Conflito' });
      expect(list[0]!.occurredAt).toEqual(new Date('2030-01-01T00:00:00Z'));
      expect(typeof list[0]!.id).toBe('string');
    });

    it('desempata entradas com o mesmo occurredAt de forma estável (por id)', async () => {
      const resource = await seedResource(prisma);
      const slot = await seedSlot(
        prisma,
        resource.id,
        adminId,
        '2030-01-15T10:00:00Z',
        '2030-01-15T11:00:00Z',
      );
      const row = await seedReservation(prisma, slot.id, adminId);
      const at = new Date('2030-01-01T00:00:00Z');
      for (const to of ['PENDING', 'CONFIRMED', 'CHECKED_IN'] as const) {
        await history.append({
          reservationId: row.id,
          fromStatus: null,
          toStatus: to,
          actorId: adminId,
          actorKind: 'USER',
          reason: null,
          occurredAt: at,
        });
      }

      const first = (await history.listByReservation(row.id)).map((e) => e.id);
      const second = (await history.listByReservation(row.id)).map((e) => e.id);

      expect(first).toEqual(second);
      expect(first).toEqual([...first].sort());
    });
  });

  it('nextCode gera códigos distintos no formato do domínio', () => {
    const a = nextCode();
    expect(a).toMatch(/^APX-[A-HJ-NP-Z2-9]{4}$/);
    expect(nextCode()).not.toBe(a);
  });

  // Mantém o tm usado nos testes de concorrência importável sem lint de variável não usada.
  it('PrismaTransactionManager está disponível no app', () => {
    expect(app.get(PrismaTransactionManager)).toBeDefined();
  });
});
