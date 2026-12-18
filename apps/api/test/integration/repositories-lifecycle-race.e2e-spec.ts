import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DomainEvents } from '@/core/events/domain-events';
import { PrismaService } from '@/infra/database/prisma.service';
import { PrismaTransactionManager } from '@/infra/database/prisma-transaction-manager';
import { CancelReservationUseCase } from '@/modules/reservations/domain/reservation/application/use-cases/cancel-reservation.use-case';
import { CheckInReservationUseCase } from '@/modules/reservations/domain/reservation/application/use-cases/check-in-reservation.use-case';
import { ConfirmReservationUseCase } from '@/modules/reservations/domain/reservation/application/use-cases/confirm-reservation.use-case';
import { PrismaReservationsRepository } from '@/modules/reservations/infra/database/repositories/prisma-reservations';
import { FakeDateProvider } from '@test/fakes/fake-date-provider';
import { createTestApp } from './helpers/create-test-app';
import { LatchedSlotsRepository, LockLatch, runWhileHoldingLock } from './helpers/lock-latch';
import { resetDatabase } from './helpers/reset-database';
import { seedReservation, seedResource, seedSlot, seedUser } from './helpers/seed';

describe('transições de ciclo de vida concorrentes (sem lost update)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let adminId: string;
  let slotId: string;
  let reservationId: string;
  const actor = () => ({ userId: adminId, role: 'ADMIN' as const });

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await app.close();
  });

  async function seed(status: 'PENDING' | 'CONFIRMED') {
    await resetDatabase(prisma);
    adminId = (await seedUser(prisma)).id;
    const resource = await seedResource(prisma, { capacity: null });
    slotId = (
      await seedSlot(prisma, resource.id, adminId, '2030-01-15T10:00:00Z', '2030-01-15T11:00:00Z')
    ).id;
    reservationId = (
      await seedReservation(prisma, slotId, adminId, {
        status,
        ...(status === 'CONFIRMED'
          ? { confirmedById: adminId, confirmedAt: new Date('2030-01-01T00:00:00Z') }
          : {}),
      })
    ).id;
  }

  /** Um conjunto de casos de uso por "requisição", cada um com o seu relógio. */
  function build(now: string) {
    const events = new DomainEvents();
    const slots = new LatchedSlotsRepository(prisma, events);
    const reservations = new PrismaReservationsRepository(prisma, events);
    const tm = app.get(PrismaTransactionManager);
    const dates = new FakeDateProvider(new Date(now));
    return {
      slots,
      confirm: new ConfirmReservationUseCase(reservations, slots, tm, events, dates),
      cancel: new CancelReservationUseCase(reservations, slots, tm, events, dates),
      checkIn: new CheckInReservationUseCase(reservations, slots, tm, events, dates),
    };
  }

  const stored = () => prisma.reservation.findUniqueOrThrow({ where: { id: reservationId } });

  it('cancelar chega primeiro, confirmar (com leitura velha) espera e é recusado: CANCELLED não ressuscita', async () => {
    await seed('PENDING');
    const holder = build('2030-01-01T00:00:00Z');
    const waiter = build('2030-01-01T00:00:00Z');
    const latch = (holder.slots.latch = new LockLatch());

    const [cancelled, confirmed] = await runWhileHoldingLock(
      prisma,
      latch,
      () => holder.cancel.execute({ actor: actor(), reservationId, reason: null }),
      () => waiter.confirm.execute({ actor: actor(), reservationId }),
    );

    expect(cancelled.isRight()).toBe(true);
    expect(confirmed.isLeft()).toBe(true);
    const row = await stored();
    expect(row.status).toBe('CANCELLED');
    expect(row.cancelledAt).not.toBeNull();
    expect(row.cancelledById).toBe(adminId);
    expect(row.confirmedAt).toBeNull();
  });

  it('confirmar chega primeiro, cancelar espera, relê CONFIRMED e cancela preservando a confirmação', async () => {
    await seed('PENDING');
    const holder = build('2030-01-01T00:00:00Z');
    const waiter = build('2030-01-01T00:00:00Z');
    const latch = (holder.slots.latch = new LockLatch());

    const [confirmed, cancelled] = await runWhileHoldingLock(
      prisma,
      latch,
      () => holder.confirm.execute({ actor: actor(), reservationId }),
      () => waiter.cancel.execute({ actor: actor(), reservationId, reason: null }),
    );

    expect(confirmed.isRight()).toBe(true);
    expect(cancelled.isRight()).toBe(true);
    const row = await stored();
    expect(row.status).toBe('CANCELLED');
    expect(row.confirmedAt).not.toBeNull();
    expect(row.confirmedById).toBe(adminId);
    expect(row.cancelledAt).not.toBeNull();
  });

  it('check-in chega primeiro, cancelar espera e é recusado: o check-in não é sobrescrito', async () => {
    await seed('CONFIRMED');
    const holder = build('2030-01-15T09:00:00Z');
    const waiter = build('2030-01-15T05:00:00Z');
    const latch = (holder.slots.latch = new LockLatch());

    const [checkedIn, cancelled] = await runWhileHoldingLock(
      prisma,
      latch,
      () => holder.checkIn.execute({ actor: actor(), reservationId }),
      () => waiter.cancel.execute({ actor: actor(), reservationId, reason: null }),
    );

    expect(checkedIn.isRight()).toBe(true);
    expect(cancelled.isLeft()).toBe(true);
    const row = await stored();
    expect(row.status).toBe('CHECKED_IN');
    expect(row.checkedInAt).not.toBeNull();
    expect(row.cancelledAt).toBeNull();
  });

  it('cancelar chega primeiro, check-in espera e é recusado: CANCELLED não vira CHECKED_IN', async () => {
    await seed('CONFIRMED');
    const holder = build('2030-01-15T05:00:00Z');
    const waiter = build('2030-01-15T09:00:00Z');
    const latch = (holder.slots.latch = new LockLatch());

    const [cancelled, checkedIn] = await runWhileHoldingLock(
      prisma,
      latch,
      () => holder.cancel.execute({ actor: actor(), reservationId, reason: null }),
      () => waiter.checkIn.execute({ actor: actor(), reservationId }),
    );

    expect(cancelled.isRight()).toBe(true);
    expect(checkedIn.isLeft()).toBe(true);
    const row = await stored();
    expect(row.status).toBe('CANCELLED');
    expect(row.checkedInAt).toBeNull();
    expect(row.cancelledAt).not.toBeNull();
  });
});
