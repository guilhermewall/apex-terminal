import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '@/infra/database/prisma.service';
import { createTestApp } from './helpers/create-test-app';

describe('health através do filtro global', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createTestApp();
  });
  afterAll(async () => {
    await app.close();
  });

  it('503 com o banco fora passa pelo filtro sem ser reescrito', async () => {
    const prisma = app.get(PrismaService);
    const original = prisma.$queryRaw;
    (prisma as unknown as { $queryRaw: unknown }).$queryRaw = () =>
      Promise.reject(new Error('down'));
    try {
      const res = await request(app.getHttpServer()).get('/health');
      expect(res.status).toBe(503);
      expect(res.body).toEqual({ status: 'error', db: 'down' });
    } finally {
      (prisma as unknown as { $queryRaw: unknown }).$queryRaw = original;
    }
  });
});
