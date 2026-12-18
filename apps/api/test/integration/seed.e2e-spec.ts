import type { INestApplication } from '@nestjs/common';
import { PrismaClient, type ReservationStatus } from '@prisma/client';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { addDays, saoPauloDateOf, saoPauloInstant } from '@/core/time/sao-paulo-day';
import { CANCELLATION_DEADLINE_MS } from '@apex/contracts';
import { PrismaReservationMapper } from '@/modules/reservations/infra/database/mappers/prisma-reservation.mapper';
import { BcryptHasher } from '@/infra/http/cryptography/bcrypt-hasher';
import { seed } from '../../prisma/seed';
import { SEED_USERS } from '../../prisma/seed-data/users';
import { createTestApp } from './helpers/create-test-app';
import { resetDatabase } from './helpers/reset-database';
import { SEED_PASSWORD } from './helpers/seed';

/** Quinta-feira, 12:00 em Brasília. */
const NOW = new Date('2026-12-17T15:00:00.000Z');
const D = saoPauloDateOf(NOW);
const MIN = 60_000;
const HOUR = 60 * MIN;

const prisma = new PrismaClient();

const counts = async () => ({
  users: await prisma.user.count(),
  resources: await prisma.resource.count(),
  slots: await prisma.slot.count(),
  reservations: await prisma.reservation.count(),
  history: await prisma.reservationStatusChange.count(),
});

beforeAll(async () => {
  await prisma.$connect();
});
afterAll(async () => {
  await prisma.$disconnect();
});
beforeEach(async () => {
  await resetDatabase(prisma);
});

describe('seed de reset', () => {
  it('cria 4 usuários, 13 recursos, reservas em todos os status e é reexecutável', async () => {
    await seed(prisma, NOW);
    const first = await counts();
    await seed(prisma, NOW);
    const second = await counts();

    expect(second).toEqual(first);
    expect(first.users).toBe(4);
    expect(first.resources).toBe(13);
    expect(first.slots).toBeGreaterThan(13 * 10 * 5);
    expect(first.history).toBeGreaterThan(first.reservations);

    const byStatus = await prisma.reservation.groupBy({ by: ['status'], _count: true });
    expect(byStatus.map((g) => g.status).sort()).toEqual([
      'CANCELLED',
      'CHECKED_IN',
      'COMPLETED',
      'CONFIRMED',
      'PENDING',
    ]);
  });

  it('é reexecutável também com outro "agora" (reseta e recria relativo à nova data)', async () => {
    await seed(prisma, NOW);
    await seed(prisma, new Date('2026-12-20T15:00:00.000Z'));

    const slots = await prisma.slot.findMany({ orderBy: { startsAt: 'asc' } });
    expect(slots[0]?.startsAt.getTime()).toBeGreaterThanOrEqual(
      saoPauloInstant(addDays('2026-12-20', -2), 0).getTime(),
    );
    expect(await prisma.user.count()).toBe(4);
  });

  it('cria os 4 usuários do brief, e-mails em minúsculas, senha comum que autentica', async () => {
    await seed(prisma, NOW);
    const users = await prisma.user.findMany({ orderBy: { email: 'asc' } });

    expect(users.map((u) => [u.email, u.role, u.name])).toEqual([
      ['admin@apex.dev', 'ADMIN', 'Helena Duarte'],
      ['agent2@apex.dev', 'AGENT', 'Rafael Costa'],
      ['agent@apex.dev', 'AGENT', 'Marina Alves'],
      ['viewer@apex.dev', 'VIEWER', 'Lucas Prado'],
    ]);
    const hasher = new BcryptHasher();
    for (const user of users) {
      expect(user.email).toBe(user.email.toLowerCase());
      expect(await hasher.compare(SEED_PASSWORD, user.passwordHash ?? '')).toBe(true);
    }
    expect(SEED_USERS).toHaveLength(4);
  });

  it('cria os 13 recursos da spec com capa e galeria em /resources/<slug>/', async () => {
    await seed(prisma, NOW);
    const resources = await prisma.resource.findMany();

    const byType = (type: string) => resources.filter((r) => r.type === type).length;
    expect(byType('VIP_LOUNGE')).toBe(3);
    expect(byType('GATE')).toBe(3);
    expect(byType('HANGAR')).toBe(3);
    expect(byType('FUEL') + byType('CATERING') + byType('HANDLING')).toBe(4);
    const capacities = Object.fromEntries(resources.map((r) => [r.slug, r.capacity]));
    expect(capacities['sala-vip-aurora']).toBe(12);
    expect(capacities['sala-vip-boreal']).toBe(6);
    expect(capacities['sala-vip-austral']).toBe(20);
    for (const r of resources) {
      expect(r.coverImage).toBe(`/resources/${r.slug}/cover.webp`);
      const isSpace = ['VIP_LOUNGE', 'GATE', 'HANGAR'].includes(r.type);
      expect(r.gallery).toEqual(
        isSpace ? [`/resources/${r.slug}/1.webp`, `/resources/${r.slug}/2.webp`] : [],
      );
      if (r.type === 'HANGAR') expect(r.capacityLabel).toBe('1 aeronave');
    }
  });

  it('cria slots de D-2 a D+7 entre 06:00 e 23:00 de Brasília, sem sobreposição, em todos os recursos', async () => {
    await seed(prisma, NOW);
    const resources = await prisma.resource.findMany({ include: { slots: true } });
    const lower = saoPauloInstant(addDays(D, -2), 0).getTime();
    const upper = saoPauloInstant(addDays(D, 8), 0).getTime();

    for (const resource of resources) {
      const days = new Set(resource.slots.map((s) => saoPauloDateOf(s.startsAt)));
      expect(days.size).toBeGreaterThanOrEqual(10);
      expect(resource.slots.length).toBeGreaterThanOrEqual(10 * 6);
      for (const slot of resource.slots) {
        expect(slot.startsAt.getTime()).toBeGreaterThanOrEqual(lower);
        expect(slot.endsAt.getTime()).toBeLessThanOrEqual(upper);
      }
    }
    // Os slots "de grade" respeitam 06:00–23:00; os de cenário (relativos ao agora) ficam de fora.
    const aurora = resources.find((r) => r.slug === 'sala-vip-aurora');
    const gridSlot = aurora?.slots.find((s) => saoPauloDateOf(s.startsAt) === addDays(D, 3));
    expect(gridSlot).toBeDefined();
    const startHour =
      (gridSlot!.startsAt.getTime() - saoPauloInstant(addDays(D, 3), 0).getTime()) / HOUR;
    expect(startHour).toBeGreaterThanOrEqual(6);
    expect(startHour).toBeLessThan(23);
  });

  it('contém 3 PENDING disputando o mesmo slot da Sala VIP Aurora em D+1 às 15:00', async () => {
    await seed(prisma, NOW);
    const startsAt = saoPauloInstant(addDays(D, 1), 15);

    const slot = await prisma.slot.findFirstOrThrow({
      where: { startsAt, resource: { slug: 'sala-vip-aurora' } },
      include: { reservations: true },
    });

    expect(slot.endsAt.getTime() - startsAt.getTime()).toBe(HOUR);
    expect(slot.reservations).toHaveLength(3);
    expect(slot.reservations.every((r) => r.status === 'PENDING')).toBe(true);
    expect(new Set(slot.reservations.map((r) => r.createdById)).size).toBeGreaterThanOrEqual(2);
    for (const r of slot.reservations) expect(r.partySize).toBeLessThanOrEqual(12);
  });

  it('tem uma CONFIRMED começando em now+2h40 (cancelamento bloqueado pela regra das 4h)', async () => {
    await seed(prisma, NOW);
    const reservation = await prisma.reservation.findFirstOrThrow({
      where: {
        status: 'CONFIRMED',
        slot: { startsAt: new Date(NOW.getTime() + 2 * HOUR + 40 * MIN) },
      },
      include: { slot: true },
    });

    const msUntilStart = reservation.slot.startsAt.getTime() - NOW.getTime();
    expect(msUntilStart).toBe(2 * HOUR + 40 * MIN);
    expect(msUntilStart).toBeLessThan(CANCELLATION_DEADLINE_MS);
    expect(reservation.confirmedAt?.getTime()).toBeLessThan(NOW.getTime());
  });

  it('tem uma CHECKED_IN em andamento (slot começou e ainda não terminou)', async () => {
    await seed(prisma, NOW);
    const inProgress = await prisma.reservation.findMany({
      where: { status: 'CHECKED_IN' },
      include: { slot: true },
    });

    expect(inProgress).toHaveLength(1);
    const { slot, checkedInAt } = inProgress[0]!;
    expect(slot.startsAt.getTime()).toBeLessThanOrEqual(NOW.getTime());
    expect(slot.endsAt.getTime()).toBeGreaterThan(NOW.getTime());
    expect(checkedInAt!.getTime()).toBeLessThanOrEqual(NOW.getTime());
  });

  it('tem COMPLETED e CANCELLED no passado (por usuário e por conflito) e uma PENDING expirada', async () => {
    await seed(prisma, NOW);
    const all = await prisma.reservation.findMany({ include: { slot: true } });
    const past = (r: (typeof all)[number]) => r.slot.endsAt.getTime() <= NOW.getTime();

    expect(all.filter((r) => r.status === 'COMPLETED' && past(r)).length).toBeGreaterThanOrEqual(2);
    const cancelled = all.filter((r) => r.status === 'CANCELLED' && past(r));
    expect(cancelled.some((r) => r.cancellationCause === 'USER')).toBe(true);
    expect(cancelled.some((r) => r.cancellationCause === 'SLOT_CONFLICT')).toBe(true);
    expect(
      all.filter((r) => r.status === 'PENDING' && r.slot.startsAt.getTime() <= NOW.getTime()),
    ).toHaveLength(1);
  });

  it('histórico coerente: cadeia from→to, termina no status atual, atores reais e SYSTEM só no conflito', async () => {
    await seed(prisma, NOW);
    const userIds = new Set((await prisma.user.findMany()).map((u) => u.id));
    const reservations = await prisma.reservation.findMany({
      include: { statusChanges: { orderBy: [{ occurredAt: 'asc' }, { id: 'asc' }] } },
    });

    for (const r of reservations) {
      const chain = r.statusChanges;
      expect(chain.length, r.code).toBeGreaterThanOrEqual(1);
      expect(chain[0]?.fromStatus, r.code).toBeNull();
      expect(chain[0]?.toStatus, r.code).toBe('PENDING');
      chain.forEach((entry, i) => {
        if (i > 0) expect(entry.fromStatus, r.code).toBe(chain[i - 1]?.toStatus);
        if (entry.actorKind === 'USER') expect(userIds.has(entry.actorId ?? ''), r.code).toBe(true);
        else expect(entry.actorId, r.code).toBeNull();
      });
      expect(chain.at(-1)?.toStatus, r.code).toBe(r.status);

      const system = chain.filter((e) => e.actorKind === 'SYSTEM');
      if (r.cancellationCause === 'SLOT_CONFLICT') {
        expect(
          system.map((e) => e.toStatus),
          r.code,
        ).toEqual(['CANCELLED']);
      } else {
        expect(system, r.code).toHaveLength(0);
      }
      // Cada carimbo da reserva bate com a data da entrada de histórico correspondente.
      const stamp: Record<string, Date | null> = {
        CONFIRMED: r.confirmedAt,
        CHECKED_IN: r.checkedInAt,
        COMPLETED: r.completedAt,
        CANCELLED: r.cancelledAt,
      };
      for (const entry of chain.slice(1)) {
        expect(entry.occurredAt.getTime(), `${r.code} ${entry.toStatus}`).toBe(
          stamp[entry.toStatus]?.getTime(),
        );
      }
    }
  });

  it('toda reserva reidrata pelo mapper e respeita as regras de ocupação (1 ocupante por slot)', async () => {
    await seed(prisma, NOW);
    const rows = await prisma.reservation.findMany();

    for (const row of rows) {
      expect(() => PrismaReservationMapper.toDomain(row)).not.toThrow();
      expect(row.code).toMatch(/^APX-[A-HJ-NP-Z2-9]{4}$/);
    }
    const occupied = rows.filter((r) =>
      (['CONFIRMED', 'CHECKED_IN', 'COMPLETED'] as ReservationStatus[]).includes(r.status),
    );
    expect(new Set(occupied.map((r) => r.slotId)).size).toBe(occupied.length);
  });

  it('usa ids em formato UUID v4 e estáveis entre execuções com o mesmo "agora"', async () => {
    await seed(prisma, NOW);
    const ids = async () => ({
      users: (await prisma.user.findMany({ orderBy: { id: 'asc' } })).map((u) => u.id),
      slots: (await prisma.slot.findMany({ orderBy: { id: 'asc' } })).map((s) => s.id),
      reservations: (await prisma.reservation.findMany({ orderBy: { id: 'asc' } })).map(
        (r) => r.id,
      ),
    });
    const first = await ids();
    await seed(prisma, NOW);

    expect(await ids()).toEqual(first);
    const uuidV4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
    for (const id of [...first.users, ...first.slots, ...first.reservations])
      expect(id).toMatch(uuidV4);
  });

  it('recusa rodar em produção sem SEED_CONFIRM e não apaga nada', async () => {
    await seed(prisma, NOW);
    const before = await counts();

    await expect(seed(prisma, NOW, { NODE_ENV: 'production' })).rejects.toThrowError(
      /SEED_CONFIRM/,
    );

    expect(await counts()).toEqual(before);
    await expect(
      seed(prisma, NOW, { NODE_ENV: 'production', SEED_CONFIRM: 'apex-reset' }),
    ).resolves.toBeDefined();
  });

  describe('pela API real', () => {
    let app: INestApplication;
    beforeAll(async () => {
      app = await createTestApp();
    });
    afterAll(async () => {
      await app.close();
    });

    it('os usuários do seed fazem login e enxergam os 13 recursos e as 3 reservas disputadas', async () => {
      await seed(prisma, new Date());
      const login = await request(app.getHttpServer())
        .post('/auth/login')
        .send({ email: 'agent@apex.dev', password: SEED_PASSWORD })
        .expect(200);
      const token = (login.body as { accessToken: string }).accessToken;

      const resources = await request(app.getHttpServer()).get('/resources').expect(200);
      expect((resources.body as unknown[]).length).toBe(13);

      const pending = await request(app.getHttpServer())
        .get('/reservations?status=PENDING&pageSize=50')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
      expect((pending.body as { meta: { total: number } }).meta.total).toBeGreaterThanOrEqual(3);
    });
  });
});
