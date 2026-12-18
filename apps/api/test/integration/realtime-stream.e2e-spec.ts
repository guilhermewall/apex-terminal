import { get, type IncomingMessage } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { INestApplication } from '@nestjs/common';
import type { RealtimeEvent } from '@apex/contracts';
import { realtimeEventSchema } from '@apex/contracts';
import type { User } from '@prisma/client';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { BackgroundJobs } from '@/core/events/background-jobs';
import { WebCacheRevalidator } from '@/core/events/web-cache-revalidator';
import { PrismaService } from '@/infra/database/prisma.service';
import { FakeWebCacheRevalidator } from '@test/fakes/fake-web-cache-revalidator';
import { accessTokenFor } from './helpers/access-token';
import { createTestApp } from './helpers/create-test-app';
import { resetDatabase } from './helpers/reset-database';
import { seedReservation, seedResource, seedSlot, seedUser } from './helpers/seed';

const ORIGIN = process.env.CORS_ORIGIN as string;
/** Dia bem no futuro: slots e reservas nunca "já começaram". */
const FAR_DAY = '2030-06-15';
const at = (hourUtc: number) => `${FAR_DAY}T${String(hourUtc).padStart(2, '0')}:00:00.000Z`;

/** Os eventos `data:` recebidos até agora, já parseados (sem o `retry:` e os `: ping`). */
function dataEvents(received: string): RealtimeEvent[] {
  return received
    .split('\n\n')
    .filter((frame) => frame.startsWith('data: '))
    .map((frame) => JSON.parse(frame.slice('data: '.length)) as RealtimeEvent);
}

interface Stream {
  res: IncomingMessage;
  /** Resolve com o texto recebido assim que ele contém `text` (falha em 5 s). */
  waitFor(text: string): Promise<string>;
  /** Corpo inteiro, para respostas que terminam (os erros). */
  body(): Promise<string>;
  close(): void;
}

let app: INestApplication;
let prisma: PrismaService;
let baseUrl: string;
const open: Stream[] = [];

/** `http.get` real contra o servidor ouvindo numa porta: o supertest espera o fim da resposta. */
function openStream(
  path: string,
  headers: Record<string, string> = {},
  base = baseUrl,
): Promise<Stream> {
  return new Promise((resolve, reject) => {
    const req = get(`${base}${path}`, { headers }, (res) => {
      res.setEncoding('utf8');
      let received = '';
      const waiters: { text: string; done: (body: string) => void }[] = [];
      res.on('data', (chunk: string) => {
        received += chunk;
        for (const w of [...waiters]) {
          if (received.includes(w.text)) {
            waiters.splice(waiters.indexOf(w), 1);
            w.done(received);
          }
        }
      });
      const ended = new Promise<string>((done) => res.on('end', () => done(received)));
      const stream: Stream = {
        res,
        waitFor: (text) =>
          received.includes(text)
            ? Promise.resolve(received)
            : new Promise((done, fail) => {
                const timer = setTimeout(
                  () => fail(new Error(`não chegou "${text}"; recebido: ${received}`)),
                  5_000,
                );
                waiters.push({
                  text,
                  done: (body) => {
                    clearTimeout(timer);
                    done(body);
                  },
                });
              }),
        body: () => ended,
        close: () => req.destroy(),
      };
      open.push(stream);
      resolve(stream);
    });
    req.on('error', (error) => {
      // `close()` destrói a requisição de propósito.
      if ((error as NodeJS.ErrnoException).code !== 'ECONNRESET') reject(error);
    });
  });
}

/** Ticket emitido pela rota real; sem `user`, cria um VIEWER. Falha se a emissão não for 201. */
async function newTicket(user?: User, target: INestApplication = app): Promise<string> {
  const owner = user ?? (await seedUser(prisma, { role: 'VIEWER' }));
  const token = await accessTokenFor(target, owner);
  const res = await request(target.getHttpServer())
    .post('/events/ticket')
    .set('Authorization', `Bearer ${token}`);
  expect(res.status).toBe(201);
  return res.body.ticket as string;
}

beforeAll(async () => {
  app = await createTestApp();
  prisma = app.get(PrismaService);
  await app.listen(0);
  const { port } = app.getHttpServer().address() as AddressInfo;
  baseUrl = `http://127.0.0.1:${port}`;
});
afterAll(async () => {
  await app.close();
});
beforeEach(async () => {
  await resetDatabase(prisma);
});
afterEach(async () => {
  for (const stream of open.splice(0)) stream.close();
  await app.get(BackgroundJobs).drain();
});

describe('GET /events/stream', () => {
  it('sem ticket é 401 JSON no formato padrão', async () => {
    const stream = await openStream('/events/stream');

    expect(stream.res.statusCode).toBe(401);
    expect(stream.res.headers['content-type']).toMatch(/application\/json/);
    expect(JSON.parse(await stream.body())).toMatchObject({
      statusCode: 401,
      code: 'UNAUTHENTICATED',
    });
  });

  it('ticket inventado é 401', async () => {
    const stream = await openStream('/events/stream?ticket=inventado');

    expect(stream.res.statusCode).toBe(401);
    expect(JSON.parse(await stream.body())).toMatchObject({ code: 'UNAUTHENTICATED' });
  });

  it('ticket válido abre 200 text/event-stream com `retry: 3000`; reusar o ticket é 401', async () => {
    const ticket = await newTicket();

    const stream = await openStream(`/events/stream?ticket=${ticket}`);

    expect(stream.res.statusCode).toBe(200);
    expect(stream.res.headers['content-type']).toMatch(/^text\/event-stream/);
    expect(stream.res.headers['cache-control']).toBe('no-cache, no-transform');
    expect(stream.res.headers['x-accel-buffering']).toBe('no');
    expect(await stream.waitFor('retry: 3000\n\n')).toBe('retry: 3000\n\n');

    const reused = await openStream(`/events/stream?ticket=${ticket}`);
    expect(reused.res.statusCode).toBe(401);
    expect(JSON.parse(await reused.body())).toMatchObject({ code: 'UNAUTHENTICATED' });
  });

  it('o 6º stream do mesmo usuário é 429 TOO_MANY_STREAMS no formato padrão', async () => {
    const user = await seedUser(prisma, { role: 'AGENT' });
    const ticket = () => newTicket(user);
    for (let i = 0; i < 5; i++) {
      const stream = await openStream(`/events/stream?ticket=${await ticket()}`);
      await stream.waitFor('retry:');
    }

    const sixth = await openStream(`/events/stream?ticket=${await ticket()}`);

    expect(sixth.res.statusCode).toBe(429);
    expect(JSON.parse(await sixth.body())).toEqual({
      statusCode: 429,
      code: 'TOO_MANY_STREAMS',
      message: 'Muitas abas abertas com atualização ao vivo. Feche alguma e tente de novo.',
    });
  });

  it('o CORS global responde ao stream com access-control-allow-origin', async () => {
    const ticket = await newTicket();

    const stream = await openStream(`/events/stream?ticket=${ticket}`, { Origin: ORIGIN });

    expect(stream.res.statusCode).toBe(200);
    expect(stream.res.headers['access-control-allow-origin']).toBe(ORIGIN);
  });

  it('app.close() encerra os streams abertos em vez de esperar por eles', async () => {
    const other = await createTestApp();
    let closed = false;
    try {
      await other.listen(0);
      const { port } = other.getHttpServer().address() as AddressInfo;
      const ticket = await newTicket(undefined, other);
      const stream = await openStream(
        `/events/stream?ticket=${ticket}`,
        {},
        `http://127.0.0.1:${port}`,
      );
      await stream.waitFor('retry:');

      await other.close();
      closed = true;

      expect(await stream.body()).toBe('retry: 3000\n\n');
    } finally {
      if (!closed) await other.close();
    }
  });
});

describe('eventos de domínio no stream', () => {
  it('com o stream aberto, criar um slot como ADMIN faz chegar `data:` com slot.created', async () => {
    const admin = await seedUser(prisma, { role: 'ADMIN' });
    const resource = await seedResource(prisma);
    const stream = await openStream(`/events/stream?ticket=${await newTicket()}`);
    await stream.waitFor('retry:');

    const res = await request(app.getHttpServer())
      .post('/slots')
      .set('Authorization', `Bearer ${await accessTokenFor(app, admin)}`)
      .send({ resourceId: resource.id, startsAt: at(13), endsAt: at(14) });
    expect(res.status).toBe(201);

    const [event] = dataEvents(await stream.waitFor('data: '));
    expect(event).toEqual({
      type: 'slot.created',
      slotId: res.body.id,
      reservationId: null,
      occurredAt: expect.any(String),
    });
    // Só as quatro chaves do contrato, nada de recurso, autor ou passageiro.
    expect(Object.keys(event!).sort()).toEqual(['occurredAt', 'reservationId', 'slotId', 'type']);
    expect(realtimeEventSchema.safeParse(event).success).toBe(true);
  });

  it('remover um slot faz chegar slot.removed', async () => {
    const admin = await seedUser(prisma, { role: 'ADMIN' });
    const resource = await seedResource(prisma);
    const slot = await seedSlot(prisma, resource.id, admin.id, at(13), at(14));
    const stream = await openStream(`/events/stream?ticket=${await newTicket()}`);
    await stream.waitFor('retry:');

    const res = await request(app.getHttpServer())
      .delete(`/slots/${slot.id}`)
      .set('Authorization', `Bearer ${await accessTokenFor(app, admin)}`);
    expect(res.status).toBeLessThan(300);

    expect(dataEvents(await stream.waitFor('data: '))).toEqual([
      {
        type: 'slot.removed',
        slotId: slot.id,
        reservationId: null,
        occurredAt: expect.any(String),
      },
    ]);
  });

  it('confirmar uma reserva com 3 pedidos em conflito faz chegar um evento por reserva tocada', async () => {
    const admin = await seedUser(prisma, { role: 'ADMIN' });
    const agent = await seedUser(prisma, { role: 'AGENT' });
    // Hangar: capacidade única, então confirmar um pedido cancela os outros (R12).
    const resource = await seedResource(prisma, {
      type: 'HANGAR',
      capacity: null,
      capacityLabel: '1 aeronave',
    });
    const slot = await seedSlot(prisma, resource.id, admin.id, at(13), at(14));
    const [winner, ...losers] = await Promise.all(
      [0, 1, 2, 3].map(() => seedReservation(prisma, slot.id, agent.id, { partySize: 1 })),
    );
    const stream = await openStream(`/events/stream?ticket=${await newTicket()}`);
    await stream.waitFor('retry:');

    const res = await request(app.getHttpServer())
      .patch(`/reservations/${winner!.id}/confirm`)
      .set('Authorization', `Bearer ${await accessTokenFor(app, agent)}`);
    expect(res.status).toBe(200);

    let events: RealtimeEvent[] = [];
    await vi.waitFor(async () => {
      events = dataEvents(await stream.waitFor('data: '));
      expect(events).toHaveLength(4);
    });
    expect(events.map((e) => [e.type, e.reservationId]).sort()).toEqual(
      [
        ['reservation.confirmed', winner!.id],
        ...losers.map((l) => ['reservation.cancelled', l.id]),
      ].sort(),
    );
    expect(events.every((e) => e.slotId === slot.id)).toBe(true);
  });

  it('o webhook de revalidação é o fake no e2e (nenhum HTTP para o WEB_URL) e recebe `slots`', async () => {
    const revalidator = app.get(WebCacheRevalidator);
    expect(revalidator).toBeInstanceOf(FakeWebCacheRevalidator);
    const fake = revalidator as FakeWebCacheRevalidator;
    fake.calls.length = 0;
    const admin = await seedUser(prisma, { role: 'ADMIN' });
    const resource = await seedResource(prisma);

    const res = await request(app.getHttpServer())
      .post('/slots')
      .set('Authorization', `Bearer ${await accessTokenFor(app, admin)}`)
      .send({ resourceId: resource.id, startsAt: at(13), endsAt: at(14) });
    expect(res.status).toBe(201);
    await app.get(BackgroundJobs).drain();

    expect(fake.calls).toEqual([['slots']]);
  });
});
