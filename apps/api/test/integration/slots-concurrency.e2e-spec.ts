import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PrismaService } from '@/infra/database/prisma.service';
import { accessTokenFor } from './helpers/access-token';
import { createTestApp } from './helpers/create-test-app';
import { resetDatabase } from './helpers/reset-database';
import { seedResource, seedUser } from './helpers/seed';

const ROUNDS = 6;
const DAY = '2031-03-10';
const at = (hourUtc: number) => `${DAY}T${String(hourUtc).padStart(2, '0')}:00:00.000Z`;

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

describe('corrida: dois POST /slots concorrentes com janelas sobrepostas', () => {
  it(`exatamente um 201 e um 409 SLOT_OVERLAP, sem slot duplicado, em ${ROUNDS} rodadas`, async () => {
    const admin = await seedUser(prisma, { role: 'ADMIN' });
    const token = `Bearer ${await accessTokenFor(app, admin)}`;

    for (let round = 0; round < ROUNDS; round += 1) {
      const resource = await seedResource(prisma, { name: 'Sala VIP 1' });
      const post = (startsAt: string, endsAt: string) =>
        http()
          .post('/slots')
          .set('Authorization', token)
          .send({ resourceId: resource.id, startsAt, endsAt });

      const results = await Promise.all([post(at(13), at(15)), post(at(14), at(16))]);

      expect(results.map((r) => r.status).sort(), `rodada ${round}`).toEqual([201, 409]);
      const loser = results.find((r) => r.status === 409)!;
      expect(loser.body).toMatchObject({ statusCode: 409, code: 'SLOT_OVERLAP' });
      expect(loser.body.message).toMatch(/sobrepõe este horário\.$/);
      expect(
        await prisma.slot.count({ where: { resourceId: resource.id } }),
        `rodada ${round}`,
      ).toBe(1);
    }
  });
});
