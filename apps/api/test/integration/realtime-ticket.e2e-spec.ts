import { realtimeTicketResponseSchema } from '@apex/contracts';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PrismaService } from '@/infra/database/prisma.service';
import { RealtimeTicketsStore } from '@/modules/identity/domain/user/application/repositories/realtime-tickets.store';
import { accessTokenFor } from './helpers/access-token';
import { createTestApp } from './helpers/create-test-app';
import { resetDatabase } from './helpers/reset-database';
import { seedUser } from './helpers/seed';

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

describe('POST /events/ticket', () => {
  it('sem token é 401 no formato padrão', async () => {
    const res = await http().post('/events/ticket');

    expect(res.status).toBe(401);
    expect(res.body).toMatchObject({ statusCode: 401, code: 'UNAUTHENTICATED' });
  });

  it('VIEWER recebe 201 com um ticket válido de uso único', async () => {
    const viewer = await seedUser(prisma, { role: 'VIEWER' });
    const token = await accessTokenFor(app, viewer);

    const res = await http().post('/events/ticket').set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(201);
    expect(realtimeTicketResponseSchema.safeParse(res.body).success).toBe(true);
    expect(new Date(res.body.expiresAt).getTime()).toBeGreaterThan(Date.now());
    const store = app.get(RealtimeTicketsStore, { strict: false });
    expect(await store.consume(res.body.ticket, new Date())).toEqual({
      id: viewer.id,
      role: 'VIEWER',
    });
    expect(await store.consume(res.body.ticket, new Date())).toBeNull();
  });
});
