import { get, type IncomingMessage } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PrismaService } from '@/infra/database/prisma.service';
import { accessTokenFor } from './helpers/access-token';
import { createTestApp } from './helpers/create-test-app';
import { resetDatabase } from './helpers/reset-database';
import { seedUser } from './helpers/seed';

const ORIGIN = process.env.CORS_ORIGIN as string;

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

async function newTicket(): Promise<string> {
  const user = await seedUser(prisma, { role: 'VIEWER' });
  const token = await accessTokenFor(app, user);
  const res = await request(app.getHttpServer())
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
afterEach(() => {
  for (const stream of open.splice(0)) stream.close();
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
    const token = await accessTokenFor(app, user);
    const ticket = async () =>
      (
        await request(app.getHttpServer())
          .post('/events/ticket')
          .set('Authorization', `Bearer ${token}`)
      ).body.ticket as string;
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
    await other.listen(0);
    const { port } = other.getHttpServer().address() as AddressInfo;
    const user = await seedUser(prisma, { role: 'VIEWER' });
    const token = await accessTokenFor(other, user);
    const { body } = await request(other.getHttpServer())
      .post('/events/ticket')
      .set('Authorization', `Bearer ${token}`);
    const stream = await openStream(
      `/events/stream?ticket=${body.ticket}`,
      {},
      `http://127.0.0.1:${port}`,
    );
    await stream.waitFor('retry:');

    await other.close();

    expect(await stream.body()).toBe('retry: 3000\n\n');
  });

  it.todo('com o stream aberto, criar um slot como ADMIN faz chegar `data:` com slot.created');
});
