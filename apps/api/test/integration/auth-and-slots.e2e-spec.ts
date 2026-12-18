import {
  authTokensResponse,
  meResponse,
  resourceResponse,
  slotBoardResponse,
  publicSlotResponse,
  slotResponse,
  slotSummary,
} from '@apex/contracts';
import type { INestApplication } from '@nestjs/common';
import type { Resource, User } from '@prisma/client';
import { Injectable, Module } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AppModule } from '@/app.module';
import { UsersRepository } from '@/modules/identity/domain/user/application/repositories/users.repository';
import { IdentityModule } from '@/modules/identity/interfaces/http/identity.module';
import { ResourcesRepository } from '@/modules/slots/domain/slot/application/repositories/resources.repository';
import { SlotsRepository } from '@/modules/slots/domain/slot/application/repositories/slots.repository';
import { SlotsModule } from '@/modules/slots/interfaces/http/slots.module';
import { PrismaService } from '@/infra/database/prisma.service';
import { accessTokenFor } from './helpers/access-token';
import { createTestApp } from './helpers/create-test-app';
import { resetDatabase } from './helpers/reset-database';
import {
  SEED_PASSWORD,
  seedLoginUser,
  seedReservation,
  seedResource,
  seedSlot,
  seedUser,
} from './helpers/seed';

/** Dia de teste bem no futuro: "ainda não começou" vale sempre, sem depender do relógio. */
const DAY = '2030-06-15';
const keys = (value: object) => Object.keys(value).sort();

let app: INestApplication;
let prisma: PrismaService;
const http = () => request(app.getHttpServer());

beforeAll(async () => {
  app = await createTestApp();
  prisma = app.get(PrismaService);
});
afterAll(async () => {
  await app.close();
});
beforeEach(async () => {
  await resetDatabase(prisma);
});

async function bearer(user: Pick<User, 'id' | 'role' | 'name'>): Promise<string> {
  return `Bearer ${await accessTokenFor(app, user)}`;
}

describe('auth', () => {
  async function login(email: string, password = SEED_PASSWORD) {
    return http().post('/auth/login').send({ email, password });
  }

  it('login devolve tokens e user (sem cookie, sem hash) com status 200', async () => {
    const user = await seedLoginUser(prisma, { role: 'AGENT', name: 'Ana Agente' });

    const res = await login(user.email);

    expect(res.status).toBe(200);
    expect(authTokensResponse.safeParse(res.body).success).toBe(true);
    expect(keys(res.body)).toEqual(['accessToken', 'refreshToken', 'user']);
    expect(res.body.user).toEqual({
      id: user.id,
      name: 'Ana Agente',
      email: user.email,
      role: 'AGENT',
    });
    expect(res.headers['set-cookie']).toBeUndefined();
    expect(JSON.stringify(res.body)).not.toContain('passwordHash');
    // O access token emitido abre uma rota protegida.
    const me = await http().get('/auth/me').set('Authorization', `Bearer ${res.body.accessToken}`);
    expect(me.status).toBe(200);
  });

  it('login aceita e-mail com caixa diferente da cadastrada', async () => {
    const user = await seedLoginUser(prisma);
    const res = await login(user.email.toUpperCase());
    expect(res.status).toBe(200);
  });

  it('senha errada e e-mail inexistente dão a mesma 401 INVALID_CREDENTIALS', async () => {
    const user = await seedLoginUser(prisma);

    const wrongPassword = await login(user.email, 'Senha@Errada1');
    const unknown = await login('ninguem@apex.dev');

    expect(wrongPassword.status).toBe(401);
    expect(wrongPassword.body).toMatchObject({ statusCode: 401, code: 'INVALID_CREDENTIALS' });
    expect(unknown.status).toBe(401);
    expect(unknown.body).toEqual(wrongPassword.body);
  });

  it('login com corpo inválido dá 422 VALIDATION_ERROR com fields', async () => {
    const res = await http().post('/auth/login').send({ email: 'nao-e-email', password: '123' });
    expect(res.status).toBe(422);
    expect(res.body.code).toBe('VALIDATION_ERROR');
    expect(res.body.fields.map((f: { field: string }) => f.field).sort()).toEqual([
      'email',
      'password',
    ]);
  });

  it('refresh rotaciona; reapresentar o antigo em <10s dá 401 REFRESH_TOKEN_ROTATED', async () => {
    const user = await seedLoginUser(prisma);
    const first = (await login(user.email)).body;

    const rotated = await http().post('/auth/refresh').send({ refreshToken: first.refreshToken });

    expect(rotated.status).toBe(200);
    expect(authTokensResponse.safeParse(rotated.body).success).toBe(true);
    expect(rotated.body.refreshToken).not.toBe(first.refreshToken);
    expect(rotated.body.user.id).toBe(user.id);

    const replay = await http().post('/auth/refresh').send({ refreshToken: first.refreshToken });
    expect(replay.status).toBe(401);
    expect(replay.body).toMatchObject({ statusCode: 401, code: 'REFRESH_TOKEN_ROTATED' });

    // Dentro da janela de tolerância a família continua viva: o token novo ainda funciona.
    const next = await http()
      .post('/auth/refresh')
      .send({ refreshToken: rotated.body.refreshToken });
    expect(next.status).toBe(200);
  });

  it('reuso do token antigo depois da janela revoga a família inteira', async () => {
    const user = await seedLoginUser(prisma);
    const first = (await login(user.email)).body;
    const rotated = (await http().post('/auth/refresh').send({ refreshToken: first.refreshToken }))
      .body;

    // Simula "passaram-se mais de 10s" sem dormir no teste: recua o instante da rotação.
    await prisma.refreshToken.updateMany({
      where: { rotatedAt: { not: null } },
      data: { rotatedAt: new Date(Date.now() - 60_000) },
    });

    const reuse = await http().post('/auth/refresh').send({ refreshToken: first.refreshToken });
    expect(reuse.status).toBe(401);
    expect(reuse.body.code).toBe('INVALID_REFRESH_TOKEN');

    const sibling = await http().post('/auth/refresh').send({ refreshToken: rotated.refreshToken });
    expect(sibling.status).toBe(401);
    expect(sibling.body.code).toBe('INVALID_REFRESH_TOKEN');
  });

  it('refreshToken de 257 caracteres dá 422 em /auth/refresh e /auth/logout', async () => {
    const tooLong = 'a'.repeat(257);
    for (const path of ['/auth/refresh', '/auth/logout']) {
      const res = await http().post(path).send({ refreshToken: tooLong });
      expect(res.status, path).toBe(422);
      expect(res.body.code, path).toBe('VALIDATION_ERROR');
    }
  });

  it('refresh com token desconhecido ou corpo vazio: 401 e 422', async () => {
    const unknown = await http().post('/auth/refresh').send({ refreshToken: 'nao-existe' });
    expect(unknown.status).toBe(401);
    expect(unknown.body.code).toBe('INVALID_REFRESH_TOKEN');

    const empty = await http().post('/auth/refresh').send({});
    expect(empty.status).toBe(422);
    expect(empty.body.code).toBe('VALIDATION_ERROR');
  });

  it('GET /auth/me devolve o usuário atual; sem token dá 401 UNAUTHENTICATED', async () => {
    const user = await seedUser(prisma, { role: 'VIEWER', name: 'Vera Viewer' });

    const res = await http()
      .get('/auth/me')
      .set('Authorization', await bearer(user));
    expect(res.status).toBe(200);
    expect(meResponse.safeParse(res.body).success).toBe(true);
    expect(res.body).toEqual({
      id: user.id,
      name: 'Vera Viewer',
      email: user.email,
      role: 'VIEWER',
    });

    const anonymous = await http().get('/auth/me');
    expect(anonymous.status).toBe(401);
    expect(anonymous.body).toMatchObject({ statusCode: 401, code: 'UNAUTHENTICATED' });
  });

  it('GET /auth/me de usuário que não existe mais dá 401 UNAUTHENTICATED (não 404)', async () => {
    const ghost = { id: '0b7e5c34-6f3c-4a43-9f75-2f1d5b7b7c11', role: 'AGENT', name: 'Fantasma' };
    const res = await http()
      .get('/auth/me')
      .set('Authorization', await bearer(ghost as User));
    expect(res.status).toBe(401);
    expect(res.body.code).toBe('UNAUTHENTICATED');
  });
});

describe('logout (público, credencial é o refresh token)', () => {
  // App própria: o limite por IP de /auth/refresh e /auth/logout é por instância.
  let own: INestApplication;
  const api = () => request(own.getHttpServer());
  const signIn = (email: string) =>
    api().post('/auth/login').send({ email, password: SEED_PASSWORD });
  beforeAll(async () => {
    own = await createTestApp();
  });
  afterAll(async () => {
    await own.close();
  });

  it('logout sem access token (só o refresh no corpo) dá 200 e revoga a família inteira', async () => {
    const user = await seedLoginUser(prisma);
    const first = (await signIn(user.email)).body;
    const child = (await api().post('/auth/refresh').send({ refreshToken: first.refreshToken }))
      .body;

    const out = await api().post('/auth/logout').send({ refreshToken: child.refreshToken });
    expect(out.status).toBe(200);

    for (const refreshToken of [child.refreshToken, first.refreshToken]) {
      const after = await api().post('/auth/refresh').send({ refreshToken });
      expect(after.status).toBe(401);
      expect(after.body.code).toBe('INVALID_REFRESH_TOKEN');
    }
  });

  it('logout com access token expirado ou lixo no Authorization também funciona', async () => {
    const user = await seedLoginUser(prisma);
    const session = (await signIn(user.email)).body;
    const out = await api()
      .post('/auth/logout')
      .set('Authorization', 'Bearer lixo.total.aqui')
      .send({ refreshToken: session.refreshToken });
    expect(out.status).toBe(200);
    const after = await api().post('/auth/refresh').send({ refreshToken: session.refreshToken });
    expect(after.status).toBe(401);
  });

  it('logout é idempotente: token inexistente ou lixo dá 200; corpo vazio dá 422', async () => {
    for (const refreshToken of ['nunca-emitido', 'x'.repeat(256)]) {
      const res = await api().post('/auth/logout').send({ refreshToken });
      expect(res.status).toBe(200);
    }
    const empty = await api().post('/auth/logout').send({});
    expect(empty.status).toBe(422);
  });
});

describe('rate limit do login', () => {
  async function freshApp() {
    const instance = await createTestApp();
    await resetDatabase(instance.get(PrismaService));
    return instance;
  }

  it('login acima de 10/min por IP dá 429 RATE_LIMITED', async () => {
    const limited = await freshApp();
    try {
      const attempt = (n: number) =>
        request(limited.getHttpServer())
          .post('/auth/login')
          .send({ email: `tentativa-${n}@apex.dev`, password: 'Senha@Errada1' });

      // E-mails distintos: só o balde por IP conta aqui.
      for (let n = 1; n <= 10; n += 1) {
        expect((await attempt(n)).status, `tentativa ${n}`).toBe(401);
      }
      const blocked = await attempt(11);
      expect(blocked.status).toBe(429);
      expect(blocked.body).toMatchObject({ statusCode: 429, code: 'RATE_LIMITED' });
    } finally {
      await limited.close();
    }
  });

  it('6 logins bem-sucedidos seguidos no mesmo e-mail passam (só falhas contam no balde por e-mail)', async () => {
    const limited = await freshApp();
    try {
      const user = await seedLoginUser(limited.get(PrismaService), { email: 'demo@apex.dev' });
      for (let n = 1; n <= 6; n += 1) {
        const res = await request(limited.getHttpServer())
          .post('/auth/login')
          .send({ email: user.email, password: SEED_PASSWORD });
        expect(res.status, `login ${n}`).toBe(200);
      }
    } finally {
      await limited.close();
    }
  });

  it('5 falhas bloqueiam o e-mail: a 6ª tentativa dá 429 mesmo com a senha certa', async () => {
    const limited = await freshApp();
    try {
      await seedLoginUser(limited.get(PrismaService), { email: 'alvo@apex.dev' });
      const attempt = (password: string) =>
        request(limited.getHttpServer())
          .post('/auth/login')
          .send({ email: 'Alvo@Apex.dev', password });
      for (let n = 1; n <= 5; n += 1) {
        expect((await attempt('Senha@Errada1')).status, `falha ${n}`).toBe(401);
      }
      const blocked = await attempt(SEED_PASSWORD);
      expect(blocked.status).toBe(429);
      expect(blocked.body).toMatchObject({ statusCode: 429, code: 'RATE_LIMITED' });
      expect(blocked.headers['retry-after']).toBeDefined();
    } finally {
      await limited.close();
    }
  });

  it('10 falhas simultâneas no mesmo e-mail (IPs distintos): no máximo 5 chegam a 401, o resto é 429', async () => {
    const limited = await freshApp();
    try {
      await seedLoginUser(limited.get(PrismaService), { email: 'paralelo@apex.dev' });
      const secret = process.env.BFF_SHARED_SECRET as string;
      const responses = await Promise.all(
        Array.from({ length: 10 }, (_, i) =>
          request(limited.getHttpServer())
            .post('/auth/login')
            .set('x-apex-bff-secret', secret)
            .set('x-apex-client-ip', `203.0.113.${i + 1}`)
            .send({ email: 'paralelo@apex.dev', password: 'Senha@Errada1' }),
        ),
      );
      const codes = responses.map((r) => r.body.code);
      expect(codes.filter((c) => c === 'INVALID_CREDENTIALS').length).toBeLessThanOrEqual(5);
      expect(
        codes.filter((c) => c !== 'INVALID_CREDENTIALS').every((c) => c === 'RATE_LIMITED'),
      ).toBe(true);
    } finally {
      await limited.close();
    }
  });

  it('falhas no e-mail A não afetam o e-mail B', async () => {
    const limited = await freshApp();
    try {
      const prisma = limited.get(PrismaService);
      await seedLoginUser(prisma, { email: 'a@apex.dev' });
      const b = await seedLoginUser(prisma, { email: 'b@apex.dev' });
      const login = (email: string, password: string) =>
        request(limited.getHttpServer()).post('/auth/login').send({ email, password });
      for (let n = 1; n <= 5; n += 1) {
        expect((await login('a@apex.dev', 'Senha@Errada1')).status).toBe(401);
      }
      expect((await login(b.email, SEED_PASSWORD)).status).toBe(200);
      expect((await login('a@apex.dev', SEED_PASSWORD)).status).toBe(429);
    } finally {
      await limited.close();
    }
  });

  it('tentativas repetidas para o mesmo e-mail (6ª em 1 min) dão 429 antes do limite por IP', async () => {
    const limited = await freshApp();
    try {
      const attempt = () =>
        request(limited.getHttpServer())
          .post('/auth/login')
          .send({ email: 'Alvo@Apex.dev', password: 'Senha@Errada1' });
      for (let n = 1; n <= 5; n += 1) expect((await attempt()).status).toBe(401);
      expect((await attempt()).status).toBe(429);
    } finally {
      await limited.close();
    }
  });
});

describe('rate limit do refresh', () => {
  it('refresh acima de 10/min por IP dá 429 RATE_LIMITED', async () => {
    const limited = await createTestApp();
    try {
      const attempt = () =>
        request(limited.getHttpServer()).post('/auth/refresh').send({ refreshToken: 'nao-existe' });
      for (let n = 1; n <= 10; n += 1) expect((await attempt()).status, `tentativa ${n}`).toBe(401);
      const blocked = await attempt();
      expect(blocked.status).toBe(429);
      expect(blocked.body).toMatchObject({ statusCode: 429, code: 'RATE_LIMITED' });
    } finally {
      await limited.close();
    }
  });

  it('logout compartilha o limite por IP: acima de 10/min dá 429', async () => {
    const limited = await createTestApp();
    try {
      const attempt = () =>
        request(limited.getHttpServer()).post('/auth/logout').send({ refreshToken: 'x' });
      for (let n = 1; n <= 10; n += 1) expect((await attempt()).status, `tentativa ${n}`).toBe(200);
      expect((await attempt()).status).toBe(429);
    } finally {
      await limited.close();
    }
  });
});

describe('recursos (públicos)', () => {
  let lounge: Resource;
  beforeEach(async () => {
    lounge = await seedResource(prisma, {
      slug: 'sala-vip-1',
      name: 'Sala VIP 1',
      type: 'VIP_LOUNGE',
      capacity: 12,
      capacityLabel: '12 pessoas',
    });
    await seedResource(prisma, { slug: 'hangar-a', name: 'Hangar A', type: 'HANGAR' });
  });

  it('GET /resources é público e não contém dados de reserva: chaves exatas do schema', async () => {
    const admin = await seedUser(prisma);
    const slot = await seedSlot(
      prisma,
      lounge.id,
      admin.id,
      `${DAY}T13:00:00.000Z`,
      `${DAY}T14:00:00.000Z`,
    );
    await seedReservation(prisma, slot.id, admin.id, { status: 'CONFIRMED' });

    const res = await http().get('/resources');

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(2);
    for (const item of res.body) {
      expect(keys(item)).toEqual(keys(resourceResponse.shape));
      expect(resourceResponse.safeParse(item).success).toBe(true);
    }
    // Ordenado por tipo e nome: HANGAR antes de VIP_LOUNGE.
    expect(res.body.map((r: { slug: string }) => r.slug)).toEqual(['hangar-a', 'sala-vip-1']);
    expect(JSON.stringify(res.body)).not.toMatch(/passenger|reserva|reservation|createdBy/i);
  });

  it('rota pública ignora um Authorization inválido (não vira 401)', async () => {
    const res = await http().get('/resources').set('Authorization', 'Bearer lixo.total.aqui');
    expect(res.status).toBe(200);
  });

  it('GET /resources/:id aceita id e slug', async () => {
    const byId = await http().get(`/resources/${lounge.id}`);
    const bySlug = await http().get('/resources/sala-vip-1');

    expect(byId.status).toBe(200);
    expect(keys(byId.body)).toEqual(keys(resourceResponse.shape));
    expect(byId.body.id).toBe(lounge.id);
    expect(bySlug.status).toBe(200);
    expect(bySlug.body).toEqual(byId.body);
  });

  it('GET /resources/:id com mais de 100 caracteres dá 422 antes de consultar o banco', async () => {
    const res = await http().get(`/resources/${'a'.repeat(101)}`);
    expect(res.status).toBe(422);
    expect(res.body.code).toBe('VALIDATION_ERROR');
  });

  it('GET /resources/:id desconhecido dá 404 RESOURCE_NOT_FOUND', async () => {
    const byId = await http().get('/resources/0b7e5c34-6f3c-4a43-9f75-2f1d5b7b7c11');
    expect(byId.status).toBe(404);
    expect(byId.body).toMatchObject({ statusCode: 404, code: 'RESOURCE_NOT_FOUND' });

    const bySlug = await http().get('/resources/nao-existe');
    expect(bySlug.status).toBe(404);
    expect(bySlug.body.code).toBe('RESOURCE_NOT_FOUND');
  });
});

describe('slots', () => {
  let admin: User;
  let agent: User;
  let viewer: User;
  let resource: Resource;

  beforeEach(async () => {
    admin = await seedUser(prisma, { role: 'ADMIN', name: 'Admin' });
    agent = await seedUser(prisma, { role: 'AGENT', name: 'Agente' });
    viewer = await seedUser(prisma, { role: 'VIEWER', name: 'Viewer' });
    resource = await seedResource(prisma, { slug: 'sala-vip-1', name: 'Sala VIP 1' });
  });

  const at = (hourUtc: number) => `${DAY}T${String(hourUtc).padStart(2, '0')}:00:00.000Z`;

  describe('GET /slots', () => {
    it('lista só livres do dia, sem nenhum dado de reserva', async () => {
      const free = await seedSlot(prisma, resource.id, admin.id, at(13), at(14));
      const pendingOnly = await seedSlot(prisma, resource.id, admin.id, at(15), at(16));
      const taken = await seedSlot(prisma, resource.id, admin.id, at(17), at(18));
      await seedSlot(prisma, resource.id, admin.id, at(19), at(20), new Date());
      await seedSlot(
        prisma,
        resource.id,
        admin.id,
        '2030-06-16T13:00:00.000Z',
        '2030-06-16T14:00:00.000Z',
      );
      await seedReservation(prisma, pendingOnly.id, agent.id, { status: 'PENDING' });
      await seedReservation(prisma, taken.id, agent.id, { status: 'CONFIRMED' });

      const res = await http().get(`/slots?date=${DAY}`);

      expect(res.status).toBe(200);
      expect(res.body.map((s: { id: string }) => s.id)).toEqual([free.id, pendingOnly.id]);
      for (const item of res.body) {
        expect(keys(item)).toEqual(keys(slotResponse.shape));
        expect(slotResponse.safeParse(item).success).toBe(true);
      }
      expect(res.body[0]).toEqual({
        id: free.id,
        resourceId: resource.id,
        startsAt: at(13),
        endsAt: at(14),
        available: true,
      });
      expect(res.body.every((s: { available: boolean }) => s.available)).toBe(true);
      expect(JSON.stringify(res.body)).not.toMatch(/passenger|reservation|status/i);
    });

    it('availability=all inclui os já ocupados com available false, só com as chaves do slot', async () => {
      const free = await seedSlot(prisma, resource.id, admin.id, at(13), at(14));
      const taken = await seedSlot(prisma, resource.id, admin.id, at(15), at(16));
      const pendingOnly = await seedSlot(prisma, resource.id, admin.id, at(17), at(18));
      await seedSlot(prisma, resource.id, admin.id, at(19), at(20), new Date());
      await seedReservation(prisma, taken.id, agent.id, { status: 'CONFIRMED' });
      await seedReservation(prisma, pendingOnly.id, agent.id, { status: 'PENDING' });

      const res = await http().get(`/slots?date=${DAY}&availability=all`);

      expect(res.status).toBe(200);
      expect(res.body.map((s: { id: string; available: boolean }) => [s.id, s.available])).toEqual([
        [free.id, true],
        [taken.id, false],
        [pendingOnly.id, true],
      ]);
      for (const item of res.body) {
        expect(keys(item)).toEqual(['available', 'endsAt', 'id', 'resourceId', 'startsAt']);
        expect(slotResponse.safeParse(item).success).toBe(true);
      }
      expect(JSON.stringify(res.body)).not.toMatch(/passenger|reservation|status/i);
    });

    it('availability inválido dá 422 VALIDATION_ERROR', async () => {
      const res = await http().get(`/slots?date=${DAY}&availability=busy`);
      expect(res.status).toBe(422);
      expect(res.body.code).toBe('VALIDATION_ERROR');
    });

    it('é público, também com Authorization inválido', async () => {
      expect((await http().get(`/slots?date=${DAY}`)).status).toBe(200);
      const invalid = await http()
        .get(`/slots?date=${DAY}`)
        .set('Authorization', 'Bearer lixo.total.aqui');
      expect(invalid.status).toBe(200);
    });

    it('filtra por resourceId, resourceType e partySize', async () => {
      const small = await seedResource(prisma, {
        slug: 'gate-1',
        name: 'Gate 1',
        type: 'GATE',
        capacity: 2,
      });
      const slotLounge = await seedSlot(prisma, resource.id, admin.id, at(13), at(14));
      const slotGate = await seedSlot(prisma, small.id, admin.id, at(13), at(14));

      const byId = await http().get(`/slots?date=${DAY}&resourceId=${small.id}`);
      expect(byId.body.map((s: { id: string }) => s.id)).toEqual([slotGate.id]);

      const byType = await http().get(`/slots?date=${DAY}&resourceType=VIP_LOUNGE`);
      expect(byType.body.map((s: { id: string }) => s.id)).toEqual([slotLounge.id]);

      const bySize = await http().get(`/slots?date=${DAY}&partySize=5`);
      expect(bySize.status).toBe(200);
      expect(bySize.body.map((s: { id: string }) => s.id)).toEqual([slotLounge.id]);
    });

    it('date inexistente (2026-02-30), formato errado ou ausente dá 422 VALIDATION_ERROR', async () => {
      // 9999-12-31: o fim da janela do dia (dia seguinte) estourava o timestamp do Postgres (500).
      for (const query of [
        'date=2026-02-30',
        'date=15/06/2030',
        'date=9999-12-31',
        'date=1999-12-31',
        '',
        `date=${DAY}&partySize=0`,
      ]) {
        const res = await http().get(`/slots?${query}`);
        expect(res.status, query).toBe(422);
        expect(res.body.code, query).toBe('VALIDATION_ERROR');
      }
    });
  });

  describe('GET /slots/:id', () => {
    it('é público: 200 com o slot, o recurso e available, sem dado de reserva', async () => {
      const slot = await seedSlot(prisma, resource.id, admin.id, at(13), at(14));

      const res = await http().get(`/slots/${slot.id}`);

      expect(res.status).toBe(200);
      expect(publicSlotResponse.safeParse(res.body).success).toBe(true);
      expect(keys(res.body)).toEqual(keys(publicSlotResponse.shape));
      expect(res.body).toMatchObject({
        id: slot.id,
        resourceId: resource.id,
        startsAt: at(13),
        endsAt: at(14),
        available: true,
        resource: { id: resource.id, slug: 'sala-vip-1', name: 'Sala VIP 1' },
      });
      expect(JSON.stringify(res.body)).not.toMatch(/passenger|reservation|status/i);
    });

    it('com ocupante: available false; com Authorization inválido continua público', async () => {
      const taken = await seedSlot(prisma, resource.id, admin.id, at(13), at(14));
      await seedReservation(prisma, taken.id, agent.id, { status: 'CONFIRMED' });

      const res = await http()
        .get(`/slots/${taken.id}`)
        .set('Authorization', 'Bearer lixo.total.aqui');

      expect(res.status).toBe(200);
      expect(res.body.available).toBe(false);
      expect(keys(res.body)).toEqual(keys(publicSlotResponse.shape));
    });

    it('slot que já começou é devolvido com available false', async () => {
      const started = await seedSlot(
        prisma,
        resource.id,
        admin.id,
        '2020-01-01T10:00:00.000Z',
        '2020-01-01T11:00:00.000Z',
      );

      const res = await http().get(`/slots/${started.id}`);

      expect(res.status).toBe(200);
      expect(res.body.available).toBe(false);
    });

    it('removido ou inexistente: 404 SLOT_NOT_FOUND', async () => {
      const removed = await seedSlot(prisma, resource.id, admin.id, at(13), at(14), new Date());
      for (const id of [removed.id, '0b7e5c34-6f3c-4a43-9f75-2f1d5b7b7c11']) {
        const res = await http().get(`/slots/${id}`);
        expect(res.status, id).toBe(404);
        expect(res.body.code, id).toBe('SLOT_NOT_FOUND');
      }
    });

    it('id que não é UUID dá 404 SLOT_NOT_FOUND, nunca 500', async () => {
      for (const id of ['nao-e-uuid', '123', 'x'.repeat(100)]) {
        const res = await http().get(`/slots/${id}`);
        expect(res.status, id).toBe(404);
        expect(res.body.code, id).toBe('SLOT_NOT_FOUND');
      }
    });

    it('GET /slots/board continua roteando para o painel (não vira :id)', async () => {
      expect((await http().get(`/slots/board?date=${DAY}`)).status).toBe(401);
    });
  });

  describe('GET /slots/board', () => {
    it('ADMIN recebe o mapa do dia com status agregado e pendingCount', async () => {
      const pendingSlot = await seedSlot(prisma, resource.id, admin.id, at(13), at(14));
      const confirmedSlot = await seedSlot(prisma, resource.id, admin.id, at(15), at(16));
      const freeSlot = await seedSlot(prisma, resource.id, admin.id, at(17), at(18));
      await seedReservation(prisma, pendingSlot.id, agent.id, { status: 'PENDING' });
      await seedReservation(prisma, pendingSlot.id, agent.id, { status: 'PENDING' });
      const occupant = await seedReservation(prisma, confirmedSlot.id, agent.id, {
        status: 'CONFIRMED',
      });
      await seedReservation(prisma, confirmedSlot.id, agent.id, { status: 'PENDING' });

      const res = await http()
        .get(`/slots/board?date=${DAY}`)
        .set('Authorization', await bearer(admin));

      expect(res.status).toBe(200);
      expect(slotBoardResponse.safeParse(res.body).success).toBe(true);
      for (const entry of res.body.resources) {
        expect(keys(entry)).toEqual(['resource', 'slots']);
        expect(keys(entry.resource)).toEqual(keys(resourceResponse.shape));
      }
      expect(res.body.date).toBe(DAY);
      const row = res.body.resources.find(
        (r: { resource: { id: string } }) => r.resource.id === resource.id,
      );
      expect(row.slots).toEqual([
        {
          id: pendingSlot.id,
          startsAt: at(13),
          endsAt: at(14),
          status: 'PENDING',
          pendingCount: 2,
          reservationId: null,
          createdAt: pendingSlot.createdAt.toISOString(),
          createdBy: { id: admin.id, name: admin.name },
        },
        {
          id: confirmedSlot.id,
          startsAt: at(15),
          endsAt: at(16),
          status: 'CONFIRMED',
          pendingCount: 1,
          reservationId: occupant.id,
          createdAt: confirmedSlot.createdAt.toISOString(),
          createdBy: { id: admin.id, name: admin.name },
        },
        {
          id: freeSlot.id,
          startsAt: at(17),
          endsAt: at(18),
          status: 'FREE',
          pendingCount: 0,
          reservationId: null,
          createdAt: freeSlot.createdAt.toISOString(),
          createdBy: { id: admin.id, name: admin.name },
        },
      ]);
    });

    it('AGENT e VIEWER recebem 403 FORBIDDEN_ACTION; sem token 401; data impossível 422', async () => {
      for (const user of [agent, viewer]) {
        const res = await http()
          .get(`/slots/board?date=${DAY}`)
          .set('Authorization', await bearer(user));
        expect(res.status).toBe(403);
        expect(res.body.code).toBe('FORBIDDEN_ACTION');
      }
      expect((await http().get(`/slots/board?date=${DAY}`)).status).toBe(401);

      for (const date of ['2026-02-30', '9999-12-31']) {
        const rejected = await http()
          .get(`/slots/board?date=${date}`)
          .set('Authorization', await bearer(admin));
        expect(rejected.status, date).toBe(422);
        expect(rejected.body.code, date).toBe('VALIDATION_ERROR');
      }
    });
  });

  describe('POST /slots', () => {
    const body = (startsAt: string, endsAt: string) => ({
      resourceId: undefined as string | undefined,
      startsAt,
      endsAt,
    });

    it('ADMIN cria (201) e o slot aparece em GET /slots', async () => {
      const res = await http()
        .post('/slots')
        .set('Authorization', await bearer(admin))
        .send({ resourceId: resource.id, startsAt: at(13), endsAt: at(14) });

      expect(res.status).toBe(201);
      expect(slotSummary.safeParse(res.body).success).toBe(true);
      expect(keys(res.body)).toEqual(keys(slotSummary.shape));
      expect(res.body).toMatchObject({ resourceId: resource.id, startsAt: at(13), endsAt: at(14) });

      const listed = await http().get(`/slots?date=${DAY}`);
      expect(listed.body.map((s: { id: string }) => s.id)).toEqual([res.body.id]);
    });

    it('AGENT dá 403; VIEWER 403; sem token 401', async () => {
      const payload = { resourceId: resource.id, startsAt: at(13), endsAt: at(14) };
      for (const user of [agent, viewer]) {
        const res = await http()
          .post('/slots')
          .set('Authorization', await bearer(user))
          .send(payload);
        expect(res.status).toBe(403);
        expect(res.body.code).toBe('FORBIDDEN_ACTION');
      }
      expect((await http().post('/slots').send(payload)).status).toBe(401);
      expect(await prisma.slot.count()).toBe(0);
    });

    it('ADMIN com sobreposição dá 409 SLOT_OVERLAP com a mensagem amigável em pt-BR', async () => {
      await seedSlot(prisma, resource.id, admin.id, at(13), at(15));

      const res = await http()
        .post('/slots')
        .set('Authorization', await bearer(admin))
        .send({ resourceId: resource.id, startsAt: at(14), endsAt: at(16) });

      expect(res.status).toBe(409);
      expect(res.body).toEqual({
        statusCode: 409,
        code: 'SLOT_OVERLAP',
        message: 'O Sala VIP 1 já tem um slot das 10:00 às 12:00 que sobrepõe este horário.',
      });
      expect(await prisma.slot.count()).toBe(1);
    });

    it('ADMIN não cria slot no passado nem que já começou: 422 SLOT_IN_PAST, nada gravado', async () => {
      const now = Date.now();
      const iso = (offsetMs: number) => new Date(now + offsetMs).toISOString();
      const hour = 3_600_000;
      for (const [startsAt, endsAt] of [
        [iso(-3 * hour), iso(-hour)],
        [iso(-hour), iso(hour)],
      ] as const) {
        const res = await http()
          .post('/slots')
          .set('Authorization', await bearer(admin))
          .send({ resourceId: resource.id, startsAt, endsAt });

        expect(res.status).toBe(422);
        expect(res.body).toEqual({
          statusCode: 422,
          code: 'SLOT_IN_PAST',
          message: 'Não é possível criar um slot no passado.',
        });
      }
      expect(await prisma.slot.count()).toBe(0);
    });

    it('slots que apenas se tocam na borda não se sobrepõem', async () => {
      await seedSlot(prisma, resource.id, admin.id, at(13), at(14));
      const res = await http()
        .post('/slots')
        .set('Authorization', await bearer(admin))
        .send({ resourceId: resource.id, startsAt: at(14), endsAt: at(15) });
      expect(res.status).toBe(201);
    });

    it('recurso inexistente dá 404 RESOURCE_NOT_FOUND', async () => {
      const res = await http()
        .post('/slots')
        .set('Authorization', await bearer(admin))
        .send({
          resourceId: '0b7e5c34-6f3c-4a43-9f75-2f1d5b7b7c11',
          startsAt: at(13),
          endsAt: at(14),
        });
      expect(res.status).toBe(404);
      expect(res.body.code).toBe('RESOURCE_NOT_FOUND');
    });

    it('corpo inválido dá 422 com fields (fim antes do início, id mal formado, data sem fuso)', async () => {
      const auth = await bearer(admin);

      const reversed = await http()
        .post('/slots')
        .set('Authorization', auth)
        .send({ resourceId: resource.id, startsAt: at(14), endsAt: at(13) });
      expect(reversed.status).toBe(422);
      expect(reversed.body.fields).toEqual([
        { field: 'endsAt', message: 'O fim precisa ser depois do início.' },
      ]);

      const malformed = await http()
        .post('/slots')
        .set('Authorization', auth)
        .send({ ...body('2030-06-15T10:00:00', at(14)), resourceId: 'x' });
      expect(malformed.status).toBe(422);
      expect(malformed.body.code).toBe('VALIDATION_ERROR');
      expect(malformed.body.fields.map((f: { field: string }) => f.field).sort()).toEqual([
        'resourceId',
        'startsAt',
      ]);
    });
  });

  describe('DELETE /slots/:id', () => {
    it('slot sem reservas: 204 sem corpo, some da lista (remoção lógica)', async () => {
      const slot = await seedSlot(prisma, resource.id, admin.id, at(13), at(14));

      const res = await http()
        .delete(`/slots/${slot.id}`)
        .set('Authorization', await bearer(admin));

      expect(res.status).toBe(204);
      expect(res.text).toBe('');
      expect((await http().get(`/slots?date=${DAY}`)).body).toEqual([]);
      expect((await prisma.slot.findUnique({ where: { id: slot.id } }))?.deletedAt).not.toBeNull();
    });

    it('com reserva ativa dá 409 SLOT_HAS_RESERVATIONS e o slot permanece', async () => {
      const slot = await seedSlot(prisma, resource.id, admin.id, at(13), at(14));
      await seedReservation(prisma, slot.id, agent.id, { status: 'PENDING' });

      const res = await http()
        .delete(`/slots/${slot.id}`)
        .set('Authorization', await bearer(admin));

      expect(res.status).toBe(409);
      expect(res.body).toMatchObject({ statusCode: 409, code: 'SLOT_HAS_RESERVATIONS' });
      expect((await prisma.slot.findUnique({ where: { id: slot.id } }))?.deletedAt).toBeNull();
    });

    it('reserva cancelada não impede a remoção', async () => {
      const slot = await seedSlot(prisma, resource.id, admin.id, at(13), at(14));
      await seedReservation(prisma, slot.id, agent.id, { status: 'CANCELLED' });
      const res = await http()
        .delete(`/slots/${slot.id}`)
        .set('Authorization', await bearer(admin));
      expect(res.status).toBe(204);
    });

    it('AGENT 403, sem token 401, inexistente 404 SLOT_NOT_FOUND, id mal formado 422', async () => {
      const slot = await seedSlot(prisma, resource.id, admin.id, at(13), at(14));

      const forbidden = await http()
        .delete(`/slots/${slot.id}`)
        .set('Authorization', await bearer(agent));
      expect(forbidden.status).toBe(403);
      expect((await http().delete(`/slots/${slot.id}`)).status).toBe(401);

      const missing = await http()
        .delete('/slots/0b7e5c34-6f3c-4a43-9f75-2f1d5b7b7c11')
        .set('Authorization', await bearer(admin));
      expect(missing.status).toBe(404);
      expect(missing.body.code).toBe('SLOT_NOT_FOUND');

      const malformed = await http()
        .delete('/slots/nao-e-uuid')
        .set('Authorization', await bearer(admin));
      expect(malformed.status).toBe(422);
      expect(malformed.body.code).toBe('VALIDATION_ERROR');

      expect((await prisma.slot.findUnique({ where: { id: slot.id } }))?.deletedAt).toBeNull();
    });
  });
});

describe('Swagger', () => {
  it('/docs-json lista toda rota nova com seus schemas de body e query', async () => {
    const res = await http().get('/docs-json');
    expect(res.status).toBe(200);
    type Operation = {
      responses: Record<string, { content?: Record<string, { schema?: object }> }>;
      requestBody: { content: Record<string, { schema: { properties: object } }> };
      parameters: { name: string; in: string }[];
      security?: unknown;
    };
    const paths = res.body.paths as Record<string, Record<string, Operation>>;

    const expected: [string, string][] = [
      ['/auth/login', 'post'],
      ['/auth/refresh', 'post'],
      ['/auth/logout', 'post'],
      ['/auth/me', 'get'],
      ['/resources', 'get'],
      ['/resources/{id}', 'get'],
      ['/slots', 'get'],
      ['/slots', 'post'],
      ['/slots/board', 'get'],
      ['/slots/{id}', 'delete'],
    ];
    for (const [path, method] of expected) {
      expect(paths[path]?.[method], `${method.toUpperCase()} ${path}`).toBeDefined();
    }

    const loginBodySchema =
      paths['/auth/login']?.post?.requestBody.content['application/json']?.schema;
    expect(Object.keys(loginBodySchema?.properties ?? {}).sort()).toEqual(['email', 'password']);
    const createBody = paths['/slots']?.post?.requestBody.content['application/json']?.schema;
    expect(Object.keys(createBody?.properties ?? {}).sort()).toEqual([
      'endsAt',
      'resourceId',
      'startsAt',
    ]);

    const queryNames = (path: string) =>
      (paths[path]?.get?.parameters ?? [])
        .filter((p) => p.in === 'query')
        .map((p) => p.name)
        .sort();
    expect(queryNames('/slots')).toEqual([
      'availability',
      'date',
      'partySize',
      'resourceId',
      'resourceType',
    ]);
    expect(queryNames('/slots/board')).toEqual(['date']);

    // Schemas de resposta registrados.
    const responseSchema = (path: string, method: string, status: string) =>
      paths[path]?.[method]?.responses[status]?.content?.['application/json']?.schema;
    for (const [path, method, status] of [
      ['/auth/login', 'post', '200'],
      ['/auth/refresh', 'post', '200'],
      ['/auth/me', 'get', '200'],
      ['/resources', 'get', '200'],
      ['/resources/{id}', 'get', '200'],
      ['/slots', 'get', '200'],
      ['/slots/board', 'get', '200'],
      ['/slots/{id}', 'get', '200'],
      ['/slots', 'post', '201'],
    ] as const) {
      expect(responseSchema(path, method, status), `${method} ${path} ${status}`).toBeDefined();
    }

    // Logout é público (o refresh token no corpo é a credencial); me e slots exigem Bearer.
    expect(paths['/auth/logout']?.post?.security).toBeUndefined();
    expect(paths['/auth/refresh']?.post?.security).toBeUndefined();
    // Rotas protegidas declaram Bearer; públicas não.
    expect(paths['/auth/me']?.get?.security).toBeDefined();
    expect(paths['/slots']?.post?.security).toBeDefined();
    expect(paths['/resources']?.get?.security).toBeUndefined();
    expect(paths['/auth/login']?.post?.security).toBeUndefined();
  });
});

describe('portas compartilhadas entre módulos', () => {
  @Injectable()
  class Probe {
    constructor(
      readonly slots: SlotsRepository,
      readonly resources: ResourcesRepository,
      readonly users: UsersRepository,
    ) {}
  }
  @Module({ imports: [SlotsModule, IdentityModule], providers: [Probe] })
  class ProbeModule {}

  it('um módulo consumidor recebe a MESMA instância das portas (uma ligação só, exportada)', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule, ProbeModule],
    }).compile();
    const probe = moduleRef.get(Probe, { strict: false });

    expect(probe.slots).toBe(moduleRef.select(SlotsModule).get(SlotsRepository));
    expect(probe.resources).toBe(moduleRef.select(SlotsModule).get(ResourcesRepository));
    expect(probe.users).toBe(moduleRef.select(IdentityModule).get(UsersRepository));
    await moduleRef.close();
  });
});
