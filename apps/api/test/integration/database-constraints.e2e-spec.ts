import { randomUUID } from 'node:crypto';
import { OCCUPYING_STATUSES } from '@apex/contracts';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PrismaService } from '@/infra/database/prisma.service';
import { PrismaTransactionManager } from '@/infra/database/prisma-transaction-manager';
import { createTestApp } from './helpers/create-test-app';
import { resetDatabase } from './helpers/reset-database';

const at = (hhmm: string, day = '2030-01-15') => new Date(`${day}T${hhmm}:00.000Z`);

describe('constraints do banco e unidade de trabalho', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tm: PrismaTransactionManager;
  let userId: string;
  let resourceId: string;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    tm = app.get(PrismaTransactionManager);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
    userId = (
      await prisma.user.create({
        data: { name: 'Admin', email: 'admin@apex.dev', passwordHash: 'x', role: 'ADMIN' },
      })
    ).id;
    resourceId = await makeResource('aurora');
  });

  async function makeResource(slug: string): Promise<string> {
    return (
      await prisma.resource.create({
        data: {
          slug,
          name: slug,
          type: 'VIP_LOUNGE',
          capacity: null,
          location: 'Terminal',
          description: 'x',
          amenities: [],
          coverImage: '/x.jpg',
          gallery: [],
        },
      })
    ).id;
  }

  const makeSlot = (
    startsAt: Date,
    endsAt: Date,
    rid = resourceId,
    deletedAt: Date | null = null,
  ) =>
    prisma.slot.create({
      data: { resourceId: rid, startsAt, endsAt, createdById: userId, deletedAt },
    });

  const makeReservation = (
    slotId: string,
    status: 'PENDING' | 'CONFIRMED' | 'CHECKED_IN' | 'COMPLETED' | 'CANCELLED',
  ) =>
    prisma.reservation.create({
      data: {
        code: `APX-${randomUUID().slice(0, 8).toUpperCase()}`,
        slotId,
        status,
        passengerName: 'Fulano',
        passengerDocument: '12345678909',
        passengerEmail: 'f@x.dev',
        createdById: userId,
      },
    });

  describe('slot_no_overlap e slot_window_valid', () => {
    it('banco recusa dois slots sobrepostos do mesmo recurso', async () => {
      await makeSlot(at('09:00'), at('11:00'));
      await expect(makeSlot(at('10:00'), at('12:00'))).rejects.toThrow(/slot_no_overlap/);
    });

    it('banco aceita slot sobreposto se o anterior foi removido logicamente', async () => {
      await makeSlot(at('09:00'), at('11:00'), resourceId, new Date());
      await expect(makeSlot(at('10:00'), at('12:00'))).resolves.toBeDefined();
    });

    it('banco aceita slots que apenas se tocam (intervalo [) )', async () => {
      await makeSlot(at('09:00'), at('10:00'));
      await expect(makeSlot(at('10:00'), at('11:00'))).resolves.toBeDefined();
    });

    it('banco aceita a mesma janela em recursos diferentes', async () => {
      await makeSlot(at('09:00'), at('10:00'));
      const other = await makeResource('boreal');
      await expect(makeSlot(at('09:00'), at('10:00'), other)).resolves.toBeDefined();
    });

    it('banco recusa slot com endsAt <= startsAt', async () => {
      await expect(makeSlot(at('10:00'), at('10:00'))).rejects.toThrow(/slot_window_valid/);
      await expect(makeSlot(at('11:00'), at('10:00'))).rejects.toThrow(/slot_window_valid/);
    });
  });

  describe('reservation_one_occupant_per_slot', () => {
    it('o predicado do índice lista exatamente OCCUPYING_STATUSES (R1 de packages/contracts)', async () => {
      const rows = await prisma.$queryRaw<{ indexdef: string }[]>`
        SELECT indexdef FROM pg_indexes WHERE indexname = 'reservation_one_occupant_per_slot'`;
      expect(rows).toHaveLength(1);
      const predicate = rows[0]!.indexdef.split(' WHERE ')[1] ?? '';
      const statuses = [...predicate.matchAll(/'([A-Z_]+)'/g)].map((m) => m[1]);
      expect(statuses.sort()).toEqual([...OCCUPYING_STATUSES].sort());
    });

    it('banco recusa segunda reserva CONFIRMED no mesmo slot', async () => {
      const slot = await makeSlot(at('09:00'), at('10:00'));
      await makeReservation(slot.id, 'CONFIRMED');
      await expect(makeReservation(slot.id, 'CONFIRMED')).rejects.toMatchObject({ code: 'P2002' });
    });

    it('banco recusa CONFIRMED quando já há CHECKED_IN (e COMPLETED) no slot', async () => {
      const slot = await makeSlot(at('09:00'), at('10:00'));
      await makeReservation(slot.id, 'CHECKED_IN');
      await expect(makeReservation(slot.id, 'CONFIRMED')).rejects.toMatchObject({ code: 'P2002' });
      const slot2 = await makeSlot(at('10:00'), at('11:00'));
      await makeReservation(slot2.id, 'COMPLETED');
      await expect(makeReservation(slot2.id, 'CHECKED_IN')).rejects.toMatchObject({
        code: 'P2002',
      });
    });

    it('banco aceita CONFIRMED depois que o ocupante anterior foi CANCELLED', async () => {
      const slot = await makeSlot(at('09:00'), at('10:00'));
      const first = await makeReservation(slot.id, 'CONFIRMED');
      await prisma.reservation.update({
        where: { id: first.id },
        data: { status: 'CANCELLED', cancellationCause: 'USER' },
      });
      await expect(makeReservation(slot.id, 'CONFIRMED')).resolves.toBeDefined();
    });

    it('banco aceita várias PENDING no mesmo slot', async () => {
      const slot = await makeSlot(at('09:00'), at('10:00'));
      await makeReservation(slot.id, 'PENDING');
      await makeReservation(slot.id, 'PENDING');
      await makeReservation(slot.id, 'PENDING');
      expect(await prisma.reservation.count({ where: { slotId: slot.id } })).toBe(3);
    });
  });

  describe('PrismaTransactionManager (R10: resolver confirma, lançar desfaz)', () => {
    it('confirma quando o trabalho resolve, mesmo devolvendo um Either left', async () => {
      const left = await tm.run(async () => {
        await prisma.client.resource.update({ where: { id: resourceId }, data: { name: 'Novo' } });
        return { isLeft: () => true };
      });
      expect(left.isLeft()).toBe(true);
      expect((await prisma.resource.findUniqueOrThrow({ where: { id: resourceId } })).name).toBe(
        'Novo',
      );
    });

    it('desfaz tudo quando o trabalho lança', async () => {
      await expect(
        tm.run(async () => {
          await prisma.client.resource.update({ where: { id: resourceId }, data: { name: 'Nao' } });
          throw new Error('boom');
        }),
      ).rejects.toThrow('boom');
      expect((await prisma.resource.findUniqueOrThrow({ where: { id: resourceId } })).name).toBe(
        'aurora',
      );
    });

    it('run aninhado reutiliza a transação externa (um throw interno desfaz o conjunto)', async () => {
      await expect(
        tm.run(async () => {
          await prisma.client.resource.update({ where: { id: resourceId }, data: { name: 'A' } });
          await tm.run(async () => {
            await prisma.client.resource.update({
              where: { id: resourceId },
              data: { location: 'B' },
            });
          });
          throw new Error('boom');
        }),
      ).rejects.toThrow('boom');
      const r = await prisma.resource.findUniqueOrThrow({ where: { id: resourceId } });
      expect(r.name).toBe('aurora');
      expect(r.location).toBe('Terminal');
    });

    it('violação de constraint dentro do run propaga como throw e desfaz a escrita anterior', async () => {
      await makeSlot(at('09:00'), at('11:00'));
      await expect(
        tm.run(async () => {
          await prisma.client.resource.update({ where: { id: resourceId }, data: { name: 'A' } });
          await prisma.client.slot.create({
            data: {
              resourceId,
              startsAt: at('10:00'),
              endsAt: at('12:00'),
              createdById: userId,
            },
          });
        }),
      ).rejects.toThrow(/slot_no_overlap/);
      const r = await prisma.resource.findUniqueOrThrow({ where: { id: resourceId } });
      expect(r.name).toBe('aurora');
      expect(await prisma.slot.count()).toBe(1);
    });

    it('continuação agendada dentro do run, executada após o commit, usa o cliente raiz', async () => {
      let late!: Promise<boolean>;
      await tm.run(async () => {
        late = new Promise<boolean>((resolve) =>
          setTimeout(() => resolve(prisma.client === prisma), 50),
        );
      });
      expect(await late).toBe(true);
    });

    it('run após o commit, a partir de contexto herdado, abre uma transação nova e grava', async () => {
      let late!: Promise<void>;
      await tm.run(async () => {
        late = new Promise<void>((resolve, reject) => {
          setTimeout(() => {
            tm.run(() =>
              prisma.client.resource.update({ where: { id: resourceId }, data: { name: 'Tarde' } }),
            ).then(() => resolve(), reject);
          }, 50);
        });
      });
      await late;
      expect((await prisma.resource.findUniqueOrThrow({ where: { id: resourceId } })).name).toBe(
        'Tarde',
      );
    });

    it('o cliente dentro do run é o tx; fora dele é o cliente base', async () => {
      expect(prisma.client === prisma).toBe(true);
      await tm.run(async () => {
        expect(prisma.client === prisma).toBe(false);
        await tm.run(async () => {
          expect(prisma.client === prisma).toBe(false);
        });
      });
      expect(prisma.client === prisma).toBe(true);
    });

    it('leitura de outra conexão não vê escrita não confirmada', async () => {
      await tm.run(async () => {
        await prisma.client.resource.update({ where: { id: resourceId }, data: { name: 'Tx' } });
        const outside = await prisma.$queryRaw<
          { name: string }[]
        >`SELECT name FROM "Resource" WHERE id = ${resourceId}::uuid`;
        expect(outside[0]?.name).toBe('aurora');
      });
    });
  });

  describe('IdempotencyKey', () => {
    it('só in_progress pode ficar sem resposta: completed sem status ou corpo é recusada', async () => {
      const base = { userId, requestHash: 'h', expiresAt: at('09:00') };

      await expect(
        prisma.idempotencyKey.create({ data: { ...base, key: 'k-ok', state: 'in_progress' } }),
      ).resolves.toBeDefined();
      await expect(
        prisma.idempotencyKey.create({ data: { ...base, key: 'k-bad', state: 'completed' } }),
      ).rejects.toThrow(/idempotency_state_valid/);
      await expect(
        prisma.idempotencyKey.create({ data: { ...base, key: 'k-bad2', state: 'estranho' } }),
      ).rejects.toThrow(/idempotency_state_valid/);
    });
  });

  describe('resetDatabase', () => {
    it('deixa todas as tabelas de domínio vazias', async () => {
      const slot = await makeSlot(at('09:00'), at('10:00'));
      const reservation = await makeReservation(slot.id, 'PENDING');
      await prisma.reservationStatusChange.create({
        data: { reservationId: reservation.id, toStatus: 'PENDING', actorKind: 'SYSTEM' },
      });
      await prisma.refreshToken.create({
        data: { userId, tokenHash: 'h', familyId: randomUUID(), expiresAt: at('09:00') },
      });
      await prisma.idempotencyKey.create({
        data: {
          userId,
          key: 'k',
          requestHash: 'h',
          state: 'completed',
          responseStatus: 201,
          responseBody: {},
          expiresAt: at('09:00'),
        },
      });

      await resetDatabase(prisma);

      const counts = await Promise.all([
        prisma.user.count(),
        prisma.refreshToken.count(),
        prisma.resource.count(),
        prisma.slot.count(),
        prisma.reservation.count(),
        prisma.reservationStatusChange.count(),
        prisma.idempotencyKey.count(),
      ]);
      expect(counts).toEqual([0, 0, 0, 0, 0, 0, 0]);
    });
  });

  describe('reservation_cancellation_cause_consistent', () => {
    const base = (slotId: string, over: Record<string, unknown>) =>
      prisma.reservation.create({
        data: {
          code: `APX-${randomUUID().slice(0, 8).toUpperCase()}`,
          slotId,
          passengerName: 'Fulano',
          passengerDocument: '12345678909',
          passengerEmail: 'f@x.dev',
          createdById: userId,
          ...over,
        },
      });

    it('banco recusa CANCELLED sem causa e causa em reserva que não está cancelada', async () => {
      const slot = await makeSlot(at('09:00'), at('10:00'));

      await expect(base(slot.id, { status: 'CANCELLED' })).rejects.toThrow(
        /reservation_cancellation_cause_consistent/,
      );
      await expect(base(slot.id, { status: 'PENDING', cancellationCause: 'USER' })).rejects.toThrow(
        /reservation_cancellation_cause_consistent/,
      );
    });

    it('banco aceita CANCELLED com causa e as demais sem causa', async () => {
      const slot = await makeSlot(at('09:00'), at('10:00'));

      await expect(
        base(slot.id, { status: 'CANCELLED', cancellationCause: 'SLOT_CONFLICT' }),
      ).resolves.toBeDefined();
      await expect(base(slot.id, { status: 'PENDING' })).resolves.toBeDefined();
    });
  });

  describe('GET /health', () => {
    it('responde 200 { status: "ok", db: "ok" }', async () => {
      const res = await request(app.getHttpServer()).get('/health').expect(200);
      expect(res.body).toEqual({ status: 'ok', db: 'ok' });
    });
  });
});
