import {
  confirmReservationResponse,
  errorResponseSchema,
  paginated,
  reservationHistoryResponse,
  reservationResponse,
} from '@apex/contracts';
import type { INestApplication } from '@nestjs/common';
import type { Resource, User } from '@prisma/client';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { PinoLogger } from 'nestjs-pino';
import { BackgroundJobs } from '@/core/events/background-jobs';
import { PrismaService } from '@/infra/database/prisma.service';
import { Mailer } from '@/modules/notifications/domain/mailer';
import { ReservationHistoryRepository } from '@/modules/reservations/domain/reservation/application/repositories/reservation-history.repository';
import { IdempotencyStore } from '@/modules/reservations/interfaces/http/idempotency/idempotency.store';
import { CreateReservationUseCase } from '@/modules/reservations/domain/reservation/application/use-cases/create-reservation.use-case';
import { accessTokenFor } from './helpers/access-token';
import { createTestApp } from './helpers/create-test-app';
import { resetDatabase } from './helpers/reset-database';
import { seedReservation, seedResource, seedSlot, seedUser } from './helpers/seed';

const HOUR = 3_600_000;
/** Dia de teste bem no futuro: "ainda não começou" e "fora da janela de 4h" valem sempre. */
const FAR_DAY = '2030-06-15';
const keys = (value: object) => Object.keys(value).sort();
const iso = (ms: number) => new Date(ms).toISOString();

let app: INestApplication;
let prisma: PrismaService;
const http = () => request(app.getHttpServer());

let admin: User;
let agent: User;
let agent2: User;
let viewer: User;

beforeAll(async () => {
  app = await createTestApp();
  prisma = app.get(PrismaService);
});
afterAll(async () => {
  await app.close();
});
beforeEach(async () => {
  await resetDatabase(prisma);
  admin = await seedUser(prisma, { role: 'ADMIN', name: 'Ada Admin' });
  agent = await seedUser(prisma, { role: 'AGENT', name: 'Marina Alves' });
  agent2 = await seedUser(prisma, { role: 'AGENT', name: 'Bruno Costa' });
  viewer = await seedUser(prisma, { role: 'VIEWER', name: 'Vera Viewer' });
});
afterEach(async () => {
  // Nenhum e-mail em segundo plano atravessa para o próximo teste (e o reset do banco).
  await app.get(BackgroundJobs).drain();
  vi.restoreAllMocks();
});

/** Espera o I/O pós-commit em segundo plano (e-mail) terminar. */
const drain = () => app.get(BackgroundJobs).drain();

async function bearer(user: Pick<User, 'id' | 'role' | 'name'>): Promise<string> {
  return `Bearer ${await accessTokenFor(app, user)}`;
}

/** Recurso com capacidade (sala) ou sem (hangar), com um slot de 1h em `startsAtMs`. */
async function makeSlot(opts: { startsAtMs?: number; capacity?: number | null } = {}) {
  const startsAtMs = opts.startsAtMs ?? Date.parse(`${FAR_DAY}T15:00:00Z`);
  const capacity = opts.capacity === undefined ? 6 : opts.capacity;
  const resource: Resource = await seedResource(prisma, {
    type: capacity === null ? 'HANGAR' : 'VIP_LOUNGE',
    capacity,
    capacityLabel: capacity === null ? '1 aeronave' : null,
  });
  const slot = await seedSlot(
    prisma,
    resource.id,
    admin.id,
    iso(startsAtMs),
    iso(startsAtMs + HOUR),
  );
  return { resource, slot };
}

const passenger = (over: Record<string, unknown> = {}) => ({
  fullName: 'Maria Souza',
  document: '529.982.247-25',
  email: 'maria@example.com',
  aircraftRegistration: 'PR-ABC',
  ...over,
});

async function postReservation(
  user: User,
  body: Record<string, unknown>,
  headers: Record<string, string> = {},
) {
  return http()
    .post('/reservations')
    .set('Authorization', await bearer(user))
    .set(headers)
    .send(body);
}

async function patch(user: User, id: string, action: string) {
  return http()
    .patch(`/reservations/${id}/${action}`)
    .set('Authorization', await bearer(user));
}

async function pendingOn(slotId: string, over: Record<string, unknown> = {}) {
  return seedReservation(prisma, slotId, agent.id, { partySize: 2, ...over });
}

describe('POST /reservations e GET /reservations/:id (controller → use case → repositório → banco)', () => {
  it('cria reserva passando por controller, use case e repositório e persiste PENDING', async () => {
    const { slot } = await makeSlot();

    const created = await postReservation(agent, {
      slotId: slot.id,
      partySize: 4,
      passenger: passenger(),
      notes: 'Chegada pelo hangar norte',
    });

    expect(created.status).toBe(201);
    expect(reservationResponse.safeParse(created.body).success).toBe(true);
    expect(keys(created.body)).toEqual(keys(reservationResponse.shape));
    expect(created.body).toMatchObject({
      status: 'PENDING',
      partySize: 4,
      isExpired: false,
      createdBy: { id: agent.id, name: 'Marina Alves' },
      slot: { id: slot.id },
    });

    const fetched = await http()
      .get(`/reservations/${created.body.id}`)
      .set('Authorization', await bearer(agent));
    expect(fetched.status).toBe(200);
    expect(fetched.body.status).toBe('PENDING');
    expect(fetched.body.id).toBe(created.body.id);

    const rows = await prisma.reservation.findMany();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      id: created.body.id,
      status: 'PENDING',
      slotId: slot.id,
      createdById: agent.id,
      passengerDocument: '52998224725',
    });
  });

  it('VIEWER não cria reserva (403 FORBIDDEN_ACTION) e nada é gravado', async () => {
    const { slot } = await makeSlot();

    const res = await postReservation(viewer, {
      slotId: slot.id,
      partySize: 2,
      passenger: passenger(),
    });

    expect(res.status).toBe(403);
    expect(res.body).toMatchObject({ statusCode: 403, code: 'FORBIDDEN_ACTION' });
    expect(await prisma.reservation.count()).toBe(0);
  });

  it('CPF inválido retorna 422 com field passenger.document e a mensagem exata', async () => {
    const { slot } = await makeSlot();

    const res = await postReservation(agent, {
      slotId: slot.id,
      partySize: 2,
      passenger: passenger({ document: '111.111.111-11' }),
    });

    expect(res.status).toBe(422);
    expect(res.body).toMatchObject({ statusCode: 422, code: 'VALIDATION_ERROR' });
    expect(res.body.fields).toContainEqual({
      field: 'passenger.document',
      message: 'Informe o CPF completo (11 dígitos) ou o número do passaporte.',
    });
    expect(await prisma.reservation.count()).toBe(0);
  });

  it('partySize acima da capacidade retorna 422 PARTY_SIZE_EXCEEDS_CAPACITY', async () => {
    const { slot } = await makeSlot({ capacity: 6 });

    const res = await postReservation(agent, {
      slotId: slot.id,
      partySize: 7,
      passenger: passenger(),
    });

    expect(res.status).toBe(422);
    expect(res.body).toMatchObject({ code: 'PARTY_SIZE_EXCEEDS_CAPACITY' });
    expect(errorResponseSchema.safeParse(res.body).success).toBe(true);
  });

  it('recurso sem capacidade aceita reserva sem partySize', async () => {
    const { slot } = await makeSlot({ capacity: null });

    const res = await postReservation(agent, { slotId: slot.id, passenger: passenger() });

    expect(res.status).toBe(201);
    expect(res.body.partySize).toBeNull();
  });

  it('slot inexistente: 404 SLOT_NOT_FOUND; id malformado: 422 VALIDATION_ERROR', async () => {
    const missing = await postReservation(agent, {
      slotId: '7b0d3f6e-1c7a-4e0e-9a3b-1f2d3c4b5a69',
      partySize: 2,
      passenger: passenger(),
    });
    const malformed = await postReservation(agent, {
      slotId: 'nao-e-uuid',
      partySize: 2,
      passenger: passenger(),
    });

    expect(missing.status).toBe(404);
    expect(missing.body).toMatchObject({ code: 'SLOT_NOT_FOUND' });
    expect(malformed.status).toBe(422);
    expect(malformed.body.fields[0]).toMatchObject({ field: 'slotId' });
  });

  it('sem token: 401 UNAUTHENTICATED em todas as rotas', async () => {
    const id = '7b0d3f6e-1c7a-4e0e-9a3b-1f2d3c4b5a69';
    const calls = [
      http().get('/reservations'),
      http().get(`/reservations/${id}`),
      http().get(`/reservations/${id}/history`),
      http().post('/reservations').send({}),
      http().patch(`/reservations/${id}/confirm`),
      http().patch(`/reservations/${id}/checkin`),
      http().patch(`/reservations/${id}/complete`),
      http().delete(`/reservations/${id}`),
    ];

    const results = await Promise.all(calls);

    for (const res of results) {
      expect(res.status).toBe(401);
      expect(res.body).toMatchObject({ code: 'UNAUTHENTICATED' });
    }
  });
});

describe('ciclo de vida', () => {
  it('confirmar devolve confirmReservationResponse e recusa os demais pendentes (rejectedCount) como CANCELLED por conflito', async () => {
    const { slot } = await makeSlot();
    const winner = await pendingOn(slot.id);
    const loserA = await pendingOn(slot.id);
    const loserB = await pendingOn(slot.id);

    const res = await patch(agent, winner.id, 'confirm');

    expect(res.status).toBe(200);
    expect(confirmReservationResponse.safeParse(res.body).success).toBe(true);
    expect(keys(res.body)).toEqual(keys(confirmReservationResponse.shape));
    expect(res.body).toMatchObject({ status: 'CONFIRMED', rejectedCount: 2 });
    expect(res.body.confirmedAt).not.toBeNull();

    for (const loser of [loserA, loserB]) {
      const row = await prisma.reservation.findUniqueOrThrow({ where: { id: loser.id } });
      expect(row).toMatchObject({ status: 'CANCELLED', cancelledById: null });
      expect(row.cancellationReason).toBe(`Conflito: slot confirmado para ${winner.code}`);
      const seen = await http()
        .get(`/reservations/${loser.id}`)
        .set('Authorization', await bearer(agent));
      expect(seen.body).toMatchObject({ status: 'CANCELLED' });
    }
  });

  it('check-in antes da janela de 2h: 422 CHECK_IN_WINDOW; fora do ciclo: 422 INVALID_STATUS_TRANSITION', async () => {
    const { slot } = await makeSlot();
    const r = await pendingOn(slot.id);
    await patch(agent, r.id, 'confirm');

    const early = await patch(agent, r.id, 'checkin');
    const pendingCheckin = await patch(
      agent,
      (
        await pendingOn(
          (await makeSlot({ startsAtMs: Date.parse('2030-06-16T15:00:00Z') })).slot.id,
        )
      ).id,
      'checkin',
    );

    expect(early.status).toBe(422);
    expect(early.body).toMatchObject({ code: 'CHECK_IN_WINDOW' });
    expect(pendingCheckin.status).toBe(422);
    expect(pendingCheckin.body).toMatchObject({ code: 'INVALID_STATUS_TRANSITION' });
  });

  it('check-in e conclusão dentro da janela: CONFIRMED → CHECKED_IN → COMPLETED', async () => {
    const { slot } = await makeSlot({ startsAtMs: Date.now() - 10 * 60_000 });
    const r = await pendingOn(slot.id, { status: 'CONFIRMED', confirmedById: agent.id });

    const checkedIn = await patch(agent, r.id, 'checkin');
    const completed = await patch(agent, r.id, 'complete');

    expect(checkedIn.status).toBe(200);
    expect(checkedIn.body).toMatchObject({ status: 'CHECKED_IN' });
    expect(checkedIn.body.checkedInAt).not.toBeNull();
    expect(completed.status).toBe(200);
    expect(completed.body).toMatchObject({ status: 'COMPLETED' });
    expect(completed.body.completedAt).not.toBeNull();
  });

  it('concluir antes de o slot começar: 422 RESERVATION_NOT_STARTED', async () => {
    const { slot } = await makeSlot({ startsAtMs: Date.now() + HOUR });
    const r = await pendingOn(slot.id, { status: 'CHECKED_IN', checkedInById: agent.id });

    const res = await patch(agent, r.id, 'complete');

    expect(res.status).toBe(422);
    expect(res.body).toMatchObject({ code: 'RESERVATION_NOT_STARTED' });
  });

  it('confirmar id inexistente: 404 RESERVATION_NOT_FOUND; uuid malformado: 422', async () => {
    const missing = await patch(agent, '7b0d3f6e-1c7a-4e0e-9a3b-1f2d3c4b5a69', 'confirm');
    const malformed = await patch(agent, 'nao-e-uuid', 'confirm');

    expect(missing.status).toBe(404);
    expect(missing.body).toMatchObject({ code: 'RESERVATION_NOT_FOUND' });
    expect(malformed.status).toBe(422);
    expect(malformed.body).toMatchObject({ code: 'VALIDATION_ERROR' });
    expect(malformed.body.fields[0]).toMatchObject({ field: 'id' });
  });

  it('VIEWER não executa mutações (403)', async () => {
    const { slot } = await makeSlot();
    const r = await pendingOn(slot.id);

    for (const action of ['confirm', 'checkin', 'complete']) {
      const res = await patch(viewer, r.id, action);
      expect(res.status).toBe(403);
    }
    const del = await http()
      .delete(`/reservations/${r.id}`)
      .set('Authorization', await bearer(viewer));
    expect(del.status).toBe(403);
    expect((await prisma.reservation.findUniqueOrThrow({ where: { id: r.id } })).status).toBe(
      'PENDING',
    );
  });

  it('cancelar com antecedência: 200 com a reserva e o motivo; corpo é opcional', async () => {
    const { slot } = await makeSlot();
    const a = await pendingOn(slot.id);
    const b = await pendingOn(slot.id);

    const withReason = await http()
      .delete(`/reservations/${a.id}`)
      .set('Authorization', await bearer(agent))
      .send({ reason: 'Passageiro desistiu' });
    const withoutBody = await http()
      .delete(`/reservations/${b.id}`)
      .set('Authorization', await bearer(agent));

    expect(withReason.status).toBe(200);
    expect(
      (await prisma.reservation.findUniqueOrThrow({ where: { id: a.id } })).cancellationCause,
    ).toBe('USER');
    expect(reservationResponse.safeParse(withReason.body).success).toBe(true);
    expect(withReason.body).toMatchObject({
      status: 'CANCELLED',
      cancellationReason: 'Passageiro desistiu',
    });
    expect(withoutBody.status).toBe(200);
    expect(withoutBody.body).toMatchObject({ status: 'CANCELLED', cancellationReason: null });
  });

  it('cancelar a menos de 4h retorna 422 CANCELLATION_WINDOW_CLOSED', async () => {
    const { slot } = await makeSlot({ startsAtMs: Date.now() + 2 * HOUR });
    const r = await pendingOn(slot.id);

    const res = await http()
      .delete(`/reservations/${r.id}`)
      .set('Authorization', await bearer(agent))
      .send({ reason: 'Tarde demais' });

    expect(res.status).toBe(422);
    expect(res.body).toMatchObject({ statusCode: 422, code: 'CANCELLATION_WINDOW_CLOSED' });
    expect((await prisma.reservation.findUniqueOrThrow({ where: { id: r.id } })).status).toBe(
      'PENDING',
    );
  });

  it('motivo de cancelamento acima de 300 caracteres: 422 VALIDATION_ERROR', async () => {
    const { slot } = await makeSlot();
    const r = await pendingOn(slot.id);

    const res = await http()
      .delete(`/reservations/${r.id}`)
      .set('Authorization', await bearer(agent))
      .send({ reason: 'x'.repeat(301) });

    expect(res.status).toBe(422);
    expect(res.body.fields[0]).toMatchObject({ field: 'reason' });
  });
});

describe('corrida: duas confirmações concorrentes no mesmo slot', () => {
  const ITERATIONS = 10;

  it(`exatamente uma 200 e outra 409 SLOT_ALREADY_BOOKED, em ${ITERATIONS} rodadas independentes`, async () => {
    for (let round = 0; round < ITERATIONS; round += 1) {
      const { slot } = await makeSlot();
      const first = await pendingOn(slot.id);
      const second = await pendingOn(slot.id);
      const [tokenA, tokenB] = [await bearer(agent), await bearer(agent2)];

      const [resA, resB] = await Promise.all([
        http().patch(`/reservations/${first.id}/confirm`).set('Authorization', tokenA),
        http().patch(`/reservations/${second.id}/confirm`).set('Authorization', tokenB),
      ]);

      const statuses = [resA.status, resB.status].sort();
      expect(statuses, `rodada ${round}`).toEqual([200, 409]);
      const loserRes = resA.status === 409 ? resA : resB;
      const winnerRes = resA.status === 200 ? resA : resB;
      expect(loserRes.body).toMatchObject({ statusCode: 409, code: 'SLOT_ALREADY_BOOKED' });
      expect(winnerRes.body).toMatchObject({ status: 'CONFIRMED', rejectedCount: 1 });

      const rows = await prisma.reservation.findMany({ where: { slotId: slot.id } });
      const occupying = rows.filter((r) =>
        ['CONFIRMED', 'CHECKED_IN', 'COMPLETED'].includes(r.status),
      );
      expect(occupying, `rodada ${round}`).toHaveLength(1);
      expect(occupying[0]!.id).toBe(winnerRes.body.id);
      const cancelled = rows.filter((r) => r.status === 'CANCELLED');
      expect(cancelled).toHaveLength(1);
      expect(cancelled[0]).toMatchObject({
        cancelledById: null,
        cancellationCause: 'SLOT_CONFLICT',
      });
      expect(cancelled[0]!.cancellationReason).toMatch(/^Conflito: slot confirmado para APX-/);
    }
  });

  it('confirmar a mesma reserva duas vezes em paralelo: uma 200 e a outra 422 (já confirmada), sem duplicar ocupante', async () => {
    const { slot } = await makeSlot();
    const r = await pendingOn(slot.id);
    const token = await bearer(agent);

    const results = await Promise.all([
      http().patch(`/reservations/${r.id}/confirm`).set('Authorization', token),
      http().patch(`/reservations/${r.id}/confirm`).set('Authorization', token),
    ]);

    expect(results.map((x) => x.status).sort()).toEqual([200, 422]);
    expect(results.find((x) => x.status === 422)!.body).toMatchObject({
      code: 'INVALID_STATUS_TRANSITION',
    });
    expect(await prisma.reservation.count({ where: { status: 'CONFIRMED' } })).toBe(1);
  });
});

describe('GET /reservations (lista, filtros, paginação)', () => {
  async function seedMany(count: number) {
    const resource = await seedResource(prisma, { type: 'HANGAR', capacity: null });
    for (let i = 0; i < count; i += 1) {
      const start = Date.parse(`${FAR_DAY}T10:00:00Z`) + i * 2 * HOUR;
      const slot = await seedSlot(prisma, resource.id, admin.id, iso(start), iso(start + HOUR));
      await seedReservation(prisma, slot.id, agent.id, { partySize: null });
    }
    return resource;
  }

  it('devolve paginated(reservationResponse) ordenado e com meta correta', async () => {
    await seedMany(5);

    const res = await http()
      .get('/reservations?page=2&pageSize=2')
      .set('Authorization', await bearer(agent));

    expect(res.status).toBe(200);
    expect(paginated(reservationResponse).safeParse(res.body).success).toBe(true);
    expect(res.body.meta).toEqual({ page: 2, pageSize: 2, total: 5, totalPages: 3 });
    expect(res.body.data).toHaveLength(2);
    expect(keys(res.body)).toEqual(['data', 'meta']);
  });

  it('page=99 devolve data [] com meta.total correto; pageSize=51 devolve 422', async () => {
    await seedMany(3);
    const token = await bearer(agent);

    const beyond = await http().get('/reservations?page=99').set('Authorization', token);
    const tooBig = await http().get('/reservations?pageSize=51').set('Authorization', token);

    expect(beyond.status).toBe(200);
    expect(beyond.body.data).toEqual([]);
    expect(beyond.body.meta).toEqual({ page: 99, pageSize: 10, total: 3, totalPages: 1 });
    expect(tooBig.status).toBe(422);
    expect(tooBig.body).toMatchObject({ code: 'VALIDATION_ERROR' });
    expect(tooBig.body.fields[0]).toMatchObject({ field: 'pageSize' });
  });

  it('filtra por status, slotId e por date (dia de São Paulo do slot)', async () => {
    const resource = await seedResource(prisma, { type: 'HANGAR', capacity: null });
    // 23:30 em Brasília do dia 15 = 02:30Z do dia 16; 21:30 em Brasília do dia 14 = 00:30Z do dia 15.
    const late = await seedSlot(
      prisma,
      resource.id,
      admin.id,
      '2030-06-16T02:30:00Z',
      '2030-06-16T03:30:00Z',
    );
    const early = await seedSlot(
      prisma,
      resource.id,
      admin.id,
      '2030-06-15T00:30:00Z',
      '2030-06-15T01:30:00Z',
    );
    const inLate = await seedReservation(prisma, late.id, agent.id, { partySize: null });
    const inEarly = await seedReservation(prisma, early.id, agent.id, {
      partySize: null,
      status: 'CONFIRMED',
    });
    const token = await bearer(agent);
    const ids = (body: { data: { id: string }[] }) => body.data.map((x) => x.id);

    const byDate = await http().get('/reservations?date=2030-06-15').set('Authorization', token);
    const byStatus = await http().get('/reservations?status=CONFIRMED').set('Authorization', token);
    const bySlot = await http().get(`/reservations?slotId=${late.id}`).set('Authorization', token);
    const badDate = await http().get('/reservations?date=2030-02-30').set('Authorization', token);
    const farDate = await http().get('/reservations?date=9999-12-31').set('Authorization', token);

    expect(ids(byDate.body)).toEqual([inLate.id]);
    expect(ids(byStatus.body)).toEqual([inEarly.id]);
    expect(ids(bySlot.body)).toEqual([inLate.id]);
    expect(badDate.status).toBe(422);
    expect(farDate.status).toBe(422);
    expect(farDate.body.code).toBe('VALIDATION_ERROR');
  });

  it('isExpired é calculado com o relógio do servidor: PENDING com slot já iniciado', async () => {
    const { slot } = await makeSlot({ startsAtMs: Date.now() - HOUR / 2 });
    const expired = await pendingOn(slot.id);

    const res = await http()
      .get(`/reservations/${expired.id}`)
      .set('Authorization', await bearer(agent));

    expect(res.body).toMatchObject({ status: 'PENDING', isExpired: true });
  });
});

describe('máscara do documento', () => {
  it('vem mascarado para AGENT e VIEWER e completo para ADMIN (detalhe e lista)', async () => {
    const { slot } = await makeSlot();
    const r = await pendingOn(slot.id);

    const asAgent = await http()
      .get(`/reservations/${r.id}`)
      .set('Authorization', await bearer(agent));
    const asViewer = await http()
      .get(`/reservations/${r.id}`)
      .set('Authorization', await bearer(viewer));
    const asAdmin = await http()
      .get(`/reservations/${r.id}`)
      .set('Authorization', await bearer(admin));
    const listAsAgent = await http()
      .get('/reservations')
      .set('Authorization', await bearer(agent));
    const listAsAdmin = await http()
      .get('/reservations')
      .set('Authorization', await bearer(admin));

    expect(asAgent.body.passenger.document).toBe('***.982.247-**');
    expect(asViewer.status).toBe(200);
    expect(asViewer.body.passenger.document).toBe('***.982.247-**');
    expect(asAdmin.body.passenger.document).toBe('529.982.247-25');
    expect(listAsAgent.body.data[0].passenger.document).toBe('***.982.247-**');
    expect(listAsAdmin.body.data[0].passenger.document).toBe('529.982.247-25');
    expect(JSON.stringify(asAgent.body)).not.toContain('52998224725');
  });

  it('passaporte mantém só os 3 últimos caracteres para quem não é ADMIN', async () => {
    const { slot } = await makeSlot();
    const r = await pendingOn(slot.id, { passengerDocument: 'AB1234567' });

    const asAgent = await http()
      .get(`/reservations/${r.id}`)
      .set('Authorization', await bearer(agent));
    const asAdmin = await http()
      .get(`/reservations/${r.id}`)
      .set('Authorization', await bearer(admin));

    expect(asAgent.body.passenger.document).toBe('******567');
    expect(asAdmin.body.passenger.document).toBe('AB1234567');
  });

  it('a resposta de criação também mascara o documento para AGENT', async () => {
    const { slot } = await makeSlot();

    const res = await postReservation(agent, {
      slotId: slot.id,
      partySize: 2,
      passenger: passenger(),
    });

    expect(res.body.passenger.document).toBe('***.982.247-**');
  });
});

describe('GET /reservations/:id/history', () => {
  it('devolve a linha do tempo em ordem cronológica, sem dados do passageiro e com ator nulo para SYSTEM', async () => {
    const { slot } = await makeSlot();
    const r = await pendingOn(slot.id);
    const t = Date.parse('2030-06-01T10:00:00Z');
    await prisma.reservationStatusChange.createMany({
      data: [
        {
          reservationId: r.id,
          fromStatus: 'PENDING',
          toStatus: 'CANCELLED',
          actorId: null,
          actorKind: 'SYSTEM',
          reason: 'Conflito: slot confirmado para APX-ZZZZ',
          occurredAt: new Date(t + 1000),
        },
        {
          reservationId: r.id,
          fromStatus: null,
          toStatus: 'PENDING',
          actorId: agent.id,
          actorKind: 'USER',
          reason: null,
          occurredAt: new Date(t),
        },
      ],
    });

    const res = await http()
      .get(`/reservations/${r.id}/history`)
      .set('Authorization', await bearer(viewer));

    expect(res.status).toBe(200);
    expect(reservationHistoryResponse.safeParse(res.body).success).toBe(true);
    expect(res.body.items.map((i: { toStatus: string }) => i.toStatus)).toEqual([
      'PENDING',
      'CANCELLED',
    ]);
    expect(res.body.items[0]).toMatchObject({
      fromStatus: null,
      actor: { id: agent.id, name: 'Marina Alves' },
      actorKind: 'USER',
    });
    expect(res.body.items[1]).toMatchObject({ actor: null, actorKind: 'SYSTEM' });
    expect(JSON.stringify(res.body)).not.toMatch(/passenger|52998224725|maria@/i);
  });

  it('reserva inexistente: 404; sem histórico ainda: items []', async () => {
    const { slot } = await makeSlot();
    const r = await pendingOn(slot.id);
    const token = await bearer(agent);

    const missing = await http()
      .get('/reservations/7b0d3f6e-1c7a-4e0e-9a3b-1f2d3c4b5a69/history')
      .set('Authorization', token);
    const empty = await http().get(`/reservations/${r.id}/history`).set('Authorization', token);

    expect(missing.status).toBe(404);
    expect(missing.body).toMatchObject({ code: 'RESERVATION_NOT_FOUND' });
    expect(empty.body).toEqual({ items: expect.any(Array) });
  });
});

describe('Idempotency-Key em POST /reservations', () => {
  const KEY = 'chave-de-teste-0001';
  const body = (slotId: string, over: Record<string, unknown> = {}) => ({
    slotId,
    partySize: 2,
    passenger: passenger(),
    ...over,
  });

  it('mesmo Idempotency-Key em paralelo cria uma única reserva e todas as respostas têm o mesmo id', async () => {
    const { slot } = await makeSlot();

    const results = await Promise.all(
      [0, 1, 2].map(() => postReservation(agent, body(slot.id), { 'Idempotency-Key': KEY })),
    );

    expect(results.map((r) => r.status)).toEqual([201, 201, 201]);
    expect(new Set(results.map((r) => r.body.id)).size).toBe(1);
    expect(await prisma.reservation.count()).toBe(1);
    // Exatamente uma execução real; as demais são replays.
    expect(results.filter((r) => r.headers['idempotent-replayed'] === 'true')).toHaveLength(2);
  });

  it('repetição sequencial devolve a mesma resposta, com o header Idempotent-Replayed', async () => {
    const { slot } = await makeSlot();

    const first = await postReservation(agent, body(slot.id), { 'Idempotency-Key': KEY });
    const second = await postReservation(agent, body(slot.id), { 'Idempotency-Key': KEY });

    expect(first.status).toBe(201);
    expect(first.headers['idempotent-replayed']).toBeUndefined();
    expect(second.status).toBe(201);
    expect(second.headers['idempotent-replayed']).toBe('true');
    expect(second.body).toEqual(first.body);
    expect(await prisma.reservation.count()).toBe(1);
  });

  it('corpo equivalente com outra ordem de chaves também é replay (hash canônico)', async () => {
    const { slot } = await makeSlot();
    const first = await postReservation(agent, body(slot.id), { 'Idempotency-Key': KEY });

    const reordered = await http()
      .post('/reservations')
      .set('Authorization', await bearer(agent))
      .set('Idempotency-Key', KEY)
      .set('Content-Type', 'application/json')
      .send(
        `{"passenger":{"email":"maria@example.com","document":"529.982.247-25","fullName":"Maria Souza","aircraftRegistration":"PR-ABC"},"partySize":2,"slotId":"${slot.id}"}`,
      );

    expect(reordered.status).toBe(201);
    expect(reordered.body.id).toBe(first.body.id);
    expect(reordered.headers['idempotent-replayed']).toBe('true');
  });

  it('mesmo Idempotency-Key com body diferente retorna 422 IDEMPOTENCY_KEY_REUSED', async () => {
    const { slot } = await makeSlot();
    await postReservation(agent, body(slot.id), { 'Idempotency-Key': KEY });

    const res = await postReservation(agent, body(slot.id, { partySize: 3 }), {
      'Idempotency-Key': KEY,
    });

    expect(res.status).toBe(422);
    expect(res.body).toMatchObject({ statusCode: 422, code: 'IDEMPOTENCY_KEY_REUSED' });
    expect(await prisma.reservation.count()).toBe(1);
  });

  it('a chave é por usuário: outro usuário com a mesma chave cria a própria reserva', async () => {
    const a = await makeSlot();
    const b = await makeSlot({ startsAtMs: Date.parse('2030-06-16T15:00:00Z') });

    const first = await postReservation(agent, body(a.slot.id), { 'Idempotency-Key': KEY });
    const second = await postReservation(agent2, body(b.slot.id), { 'Idempotency-Key': KEY });

    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    expect(second.body.id).not.toBe(first.body.id);
    expect(second.headers['idempotent-replayed']).toBeUndefined();
    expect(await prisma.reservation.count()).toBe(2);
    expect(await prisma.idempotencyKey.count()).toBe(2);
  });

  it('erro determinístico (4xx) também é guardado: o replay devolve o mesmo erro sem chamar o use case', async () => {
    const { slot } = await makeSlot({ capacity: 6 });
    const useCase = app.get(CreateReservationUseCase);
    const spy = vi.spyOn(useCase, 'execute');
    const tooBig = body(slot.id, { partySize: 9 });

    const first = await postReservation(agent, tooBig, { 'Idempotency-Key': KEY });
    const second = await postReservation(agent, tooBig, { 'Idempotency-Key': KEY });

    expect(first.status).toBe(422);
    expect(first.body).toMatchObject({ code: 'PARTY_SIZE_EXCEEDS_CAPACITY' });
    expect(second.status).toBe(422);
    expect(second.body).toEqual(first.body);
    expect(second.headers['idempotent-replayed']).toBe('true');
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('falha 5xx não fica guardada: a chave é liberada e o cliente pode tentar de novo', async () => {
    const { slot } = await makeSlot();
    const useCase = app.get(CreateReservationUseCase);
    vi.spyOn(useCase, 'execute').mockRejectedValueOnce(new Error('falha inesperada'));

    const failed = await postReservation(agent, body(slot.id), { 'Idempotency-Key': KEY });
    expect(failed.status).toBe(500);
    expect(await prisma.idempotencyKey.count()).toBe(0);

    const retried = await postReservation(agent, body(slot.id), { 'Idempotency-Key': KEY });

    expect(retried.status).toBe(201);
    expect(retried.headers['idempotent-replayed']).toBeUndefined();
    expect(await prisma.reservation.count()).toBe(1);
  });

  it('Idempotency-Key malformada: 422 VALIDATION_ERROR e nada é guardado', async () => {
    const { slot } = await makeSlot();

    for (const bad of ['curta', 'x'.repeat(129), 'tem espaço no meio', 'acentuação-inválida']) {
      const res = await postReservation(agent, body(slot.id), { 'Idempotency-Key': bad });
      expect(res.status, bad).toBe(422);
      expect(res.body).toMatchObject({ code: 'VALIDATION_ERROR' });
      expect(res.body.fields[0]).toMatchObject({ field: 'Idempotency-Key' });
    }
    expect(await prisma.idempotencyKey.count()).toBe(0);
    expect(await prisma.reservation.count()).toBe(0);
  });

  it('sem o header o comportamento é o normal: nada é guardado e cada POST cria uma reserva', async () => {
    const a = await makeSlot();
    const b = await makeSlot({ startsAtMs: Date.parse('2030-06-16T15:00:00Z') });

    const first = await postReservation(agent, body(a.slot.id));
    const second = await postReservation(agent, body(b.slot.id));

    expect([first.status, second.status]).toEqual([201, 201]);
    expect(await prisma.idempotencyKey.count()).toBe(0);
  });

  it('roda depois dos guards: VIEWER com chave recebe 403 e nada é guardado', async () => {
    const { slot } = await makeSlot();

    const res = await postReservation(viewer, body(slot.id), { 'Idempotency-Key': KEY });

    expect(res.status).toBe(403);
    expect(await prisma.idempotencyKey.count()).toBe(0);
  });

  it('body inválido com chave: 422 de validação e nada é guardado (a chave continua livre)', async () => {
    const { slot } = await makeSlot();

    const bad = await postReservation(agent, body(slot.id, { partySize: 0 }), {
      'Idempotency-Key': KEY,
    });
    const good = await postReservation(agent, body(slot.id), { 'Idempotency-Key': KEY });

    expect(bad.status).toBe(422);
    expect(await prisma.idempotencyKey.count()).toBe(1);
    expect(good.status).toBe(201);
    expect(good.headers['idempotent-replayed']).toBeUndefined();
  });

  it('chave concluída há mais de 24h é tratada como nova', async () => {
    const { slot } = await makeSlot();
    const first = await postReservation(agent, body(slot.id), { 'Idempotency-Key': KEY });
    // A reserva vira CANCELLED para o slot voltar a aceitar um pedido novo.
    await prisma.reservation.update({
      where: { id: first.body.id },
      data: { status: 'CANCELLED', cancellationCause: 'USER' },
    });
    await prisma.idempotencyKey.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });

    const again = await postReservation(agent, body(slot.id), { 'Idempotency-Key': KEY });

    expect(again.status).toBe(201);
    expect(again.headers['idempotent-replayed']).toBeUndefined();
    expect(again.body.id).not.toBe(first.body.id);
  });

  it('in_progress abandonada há mais de 60s (processo caiu) é reaproveitável', async () => {
    const { slot } = await makeSlot();
    await prisma.idempotencyKey.create({
      data: {
        userId: agent.id,
        key: KEY,
        requestHash: 'qualquer',
        state: 'in_progress',
        responseStatus: null,
        responseBody: undefined,
        createdAt: new Date(Date.now() - 61_000),
        expiresAt: new Date(Date.now() + 24 * HOUR),
      },
    });

    const res = await postReservation(agent, body(slot.id), { 'Idempotency-Key': KEY });

    expect(res.status).toBe(201);
    expect(res.headers['idempotent-replayed']).toBeUndefined();
  });

  it('in_progress recente que não termina em 3s: 409 CONCURRENT_OPERATION', async () => {
    const { slot } = await makeSlot();
    const payload = body(slot.id);
    // Hash igual ao que o interceptor calcularia: força o ramo "em andamento", não "chave reutilizada".
    const first = await postReservation(agent, payload, { 'Idempotency-Key': 'hash-probe-key-1' });
    const stored = await prisma.idempotencyKey.findFirstOrThrow({
      where: { key: 'hash-probe-key-1' },
    });
    await prisma.idempotencyKey.create({
      data: {
        userId: agent.id,
        key: KEY,
        requestHash: stored.requestHash,
        state: 'in_progress',
        responseStatus: null,
        responseBody: undefined,
        createdAt: new Date(),
        expiresAt: new Date(Date.now() + 24 * HOUR),
      },
    });
    expect(first.status).toBe(201);

    const started = Date.now();
    const res = await postReservation(agent, payload, { 'Idempotency-Key': KEY });

    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({ code: 'CONCURRENT_OPERATION' });
    expect(Date.now() - started).toBeGreaterThanOrEqual(2_900);
  }, 10_000);
});

describe('IdempotencyStore: dono da chave', () => {
  it('o dono antigo não sobrescreve nem libera uma chave que outro já reaproveitou', async () => {
    const store = app.get(IdempotencyStore);
    const first = await store.begin(agent.id, 'chave-do-dono-1', 'hash-a');
    if (first.state !== 'new') throw new Error('esperava new');
    // A chave "envelhece" e outra requisição a reaproveita (mesmo hash, outro createdAt).
    await prisma.idempotencyKey.updateMany({
      data: { createdAt: new Date(first.claimedAt.getTime() + 5_000) },
    });

    await store.complete(
      agent.id,
      'chave-do-dono-1',
      { requestHash: 'hash-a', claimedAt: first.claimedAt },
      201,
      { id: 'velho' },
    );
    await store.release(agent.id, 'chave-do-dono-1', {
      requestHash: 'hash-a',
      claimedAt: first.claimedAt,
    });

    const row = await prisma.idempotencyKey.findFirstOrThrow({ where: { key: 'chave-do-dono-1' } });
    expect(row).toMatchObject({ state: 'in_progress', responseStatus: null });
  });

  it('o dono atual conclui normalmente', async () => {
    const store = app.get(IdempotencyStore);
    const claim = await store.begin(agent.id, 'chave-do-dono-2', 'hash-a');
    if (claim.state !== 'new') throw new Error('esperava new');

    await store.complete(
      agent.id,
      'chave-do-dono-2',
      { requestHash: 'hash-a', claimedAt: claim.claimedAt },
      201,
      { id: 'novo' },
    );

    const row = await prisma.idempotencyKey.findFirstOrThrow({ where: { key: 'chave-do-dono-2' } });
    expect(row).toMatchObject({ state: 'completed', responseStatus: 201 });
  });
});

describe('Swagger', () => {
  it('lista as 8 rotas de reservas com schemas', async () => {
    const res = await http().get('/docs-json');

    expect(res.status).toBe(200);
    const paths = res.body.paths as Record<string, Record<string, { responses?: object }>>;
    const expected: [string, string][] = [
      ['/reservations', 'post'],
      ['/reservations', 'get'],
      ['/reservations/{id}', 'get'],
      ['/reservations/{id}', 'delete'],
      ['/reservations/{id}/history', 'get'],
      ['/reservations/{id}/confirm', 'patch'],
      ['/reservations/{id}/checkin', 'patch'],
      ['/reservations/{id}/complete', 'patch'],
    ];
    for (const [path, method] of expected) {
      expect(paths[path]?.[method], `${method.toUpperCase()} ${path}`).toBeDefined();
    }
    const post = paths['/reservations']!.post as unknown as {
      requestBody: { content: { 'application/json': { schema: { properties: object } } } };
      parameters: { name: string }[];
    };
    expect(Object.keys(post.requestBody.content['application/json'].schema.properties)).toContain(
      'passenger',
    );
    expect(post.parameters.map((p) => p.name)).toContain('Idempotency-Key');
    const ok = paths['/reservations/{id}/confirm']!.patch as unknown as {
      responses: Record<string, { content?: unknown }>;
    };
    expect(ok.responses['200']?.content).toBeDefined();
  });
});

describe('Domain event handlers (histórico, log e e-mail)', () => {
  const sendMock = () => vi.spyOn(app.get(Mailer), 'send').mockResolvedValue(undefined);

  it('GET /history lista criação, confirmação e cancelamento em ordem, com o nome do ator', async () => {
    const { slot } = await makeSlot();
    const created = await postReservation(agent, {
      slotId: slot.id,
      partySize: 2,
      passenger: passenger(),
    });
    const id = created.body.id as string;
    sendMock();

    expect((await patch(agent2, id, 'confirm')).status).toBe(200);
    expect(
      (
        await http()
          .delete(`/reservations/${id}`)
          .set('Authorization', await bearer(admin))
      ).status,
    ).toBe(200);

    const res = await http()
      .get(`/reservations/${id}/history`)
      .set('Authorization', await bearer(viewer));
    expect(res.status).toBe(200);
    expect(reservationHistoryResponse.safeParse(res.body).success).toBe(true);
    expect(
      res.body.items.map((i: { fromStatus: string | null; toStatus: string }) => [
        i.fromStatus,
        i.toStatus,
      ]),
    ).toEqual([
      [null, 'PENDING'],
      ['PENDING', 'CONFIRMED'],
      ['CONFIRMED', 'CANCELLED'],
    ]);
    expect(res.body.items.map((i: { actor: { name: string } }) => i.actor.name)).toEqual([
      'Marina Alves',
      'Bruno Costa',
      'Ada Admin',
    ]);
    expect(res.body.items.every((i: { actorKind: string }) => i.actorKind === 'USER')).toBe(true);
  });

  it('R12: o perdedor ganha uma linha SYSTEM (ator nulo) na mesma transação e recebe o e-mail de cancelamento', async () => {
    const { slot } = await makeSlot();
    const winner = await pendingOn(slot.id, { code: 'APX-WINR' });
    const loser = await pendingOn(slot.id, {
      code: 'APX-LOSR',
      passengerEmail: 'perdedor@example.com',
    });
    const send = sendMock();

    expect((await patch(agent, winner.id, 'confirm')).status).toBe(200);
    await drain();

    const res = await http()
      .get(`/reservations/${loser.id}/history`)
      .set('Authorization', await bearer(viewer));
    expect(res.body.items).toHaveLength(1);
    expect(res.body.items[0]).toMatchObject({
      fromStatus: 'PENDING',
      toStatus: 'CANCELLED',
      actor: null,
      actorKind: 'SYSTEM',
    });
    const subjects = send.mock.calls.map(([m]) => [m.to, m.subject]);
    expect(subjects).toContainEqual(['perdedor@example.com', 'Reserva APX-LOSR cancelada']);
    expect(subjects).toContainEqual([
      'maria@example.com',
      expect.stringMatching(/^Reserva APX-WINR confirmada: /),
    ]);
  });

  it('e-mail de confirmação sai pelo Mailer com o assunto no fuso de São Paulo', async () => {
    const { slot, resource } = await makeSlot({ startsAtMs: Date.parse('2030-06-15T02:30:00Z') });
    const r = await pendingOn(slot.id, { code: 'APX-K7QM' });
    const send = sendMock();

    await patch(agent, r.id, 'confirm');
    await drain();

    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0]![0]).toMatchObject({
      to: 'maria@example.com',
      subject: `Reserva APX-K7QM confirmada: ${resource.name}, 14/06 23:30`,
    });
  });

  it('falha do Mailer não desfaz a confirmação: 200, CONFIRMED e erro logado', async () => {
    const { slot } = await makeSlot();
    const r = await pendingOn(slot.id);
    vi.spyOn(app.get(Mailer), 'send').mockRejectedValue(new Error('smtp caiu'));
    const logged = vi.spyOn(PinoLogger.prototype, 'error');

    const res = await patch(agent, r.id, 'confirm');
    await drain();

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('CONFIRMED');
    expect((await prisma.reservation.findUniqueOrThrow({ where: { id: r.id } })).status).toBe(
      'CONFIRMED',
    );
    const [fields] = logged.mock.calls.find(
      ([, message]) => message === 'Falha em trabalho em segundo plano',
    )!;
    expect(fields).toMatchObject({ job: 'send-reservation-email', errName: 'Error' });
    // A mensagem do erro (pode ter e-mail do passageiro) nunca vai para o log.
    expect(JSON.stringify(fields)).not.toContain('smtp caiu');
  });

  it('a resposta do confirm não espera um Mailer lento (5 s); o drain() depois confirma o envio', async () => {
    const { slot } = await makeSlot();
    const r = await pendingOn(slot.id);
    const sent: string[] = [];
    vi.spyOn(app.get(Mailer), 'send').mockImplementation(
      (message) =>
        new Promise<void>((resolve) =>
          setTimeout(() => {
            sent.push(message.subject);
            resolve();
          }, 5_000),
        ),
    );

    const startedAt = Date.now();
    const res = await patch(agent, r.id, 'confirm');
    const elapsed = Date.now() - startedAt;

    expect(res.status).toBe(200);
    expect(elapsed).toBeLessThan(1_000);
    expect(sent).toEqual([]);
    await drain();
    expect(sent).toEqual([expect.stringMatching(/ confirmada: /)]);
  });

  it('app.close() espera o e-mail em curso antes de desconectar o banco', async () => {
    const other = await createTestApp();
    let closed = false;
    try {
      const { slot } = await makeSlot();
      const r = await pendingOn(slot.id);
      const order: string[] = [];
      vi.spyOn(other.get(Mailer), 'send').mockImplementation(
        () =>
          new Promise<void>((resolve) =>
            setTimeout(() => {
              order.push('e-mail enviado');
              resolve();
            }, 300),
          ),
      );
      const otherPrisma = other.get(PrismaService);
      const disconnect = otherPrisma.$disconnect.bind(otherPrisma);
      vi.spyOn(otherPrisma, '$disconnect').mockImplementation(async () => {
        order.push('banco desconectado');
        await disconnect();
      });

      const res = await request(other.getHttpServer())
        .patch(`/reservations/${r.id}/confirm`)
        .set('Authorization', `Bearer ${await accessTokenFor(other, agent)}`);
      expect(res.status).toBe(200);
      await other.close();
      closed = true;

      expect(order).toEqual(['e-mail enviado', 'banco desconectado']);
    } finally {
      if (!closed) await other.close();
    }
  });

  it('falha ao gravar o histórico (pré-commit) desfaz a transição: 500 e a reserva segue PENDING', async () => {
    const { slot } = await makeSlot();
    const r = await pendingOn(slot.id);
    const send = sendMock();
    vi.spyOn(app.get(ReservationHistoryRepository), 'append').mockRejectedValue(
      new Error('disco cheio'),
    );

    const res = await patch(agent, r.id, 'confirm');

    expect(res.status).toBe(500);
    expect(res.body).toMatchObject({ code: 'INTERNAL_ERROR' });
    expect((await prisma.reservation.findUniqueOrThrow({ where: { id: r.id } })).status).toBe(
      'PENDING',
    );
    expect(send).not.toHaveBeenCalled();
  });

  it('handlers não se acumulam entre apps de teste: uma linha de histórico por transição', async () => {
    const extra = await createTestApp();
    const other = await createTestApp();
    try {
      const { slot } = await makeSlot();
      const r = await pendingOn(slot.id);
      sendMock();

      await patch(agent, r.id, 'confirm');

      expect(await prisma.reservationStatusChange.count({ where: { reservationId: r.id } })).toBe(
        1,
      );
    } finally {
      await extra.close();
      await other.close();
    }
  });
});
