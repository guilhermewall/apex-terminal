import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { UniqueEntityId } from '@/core/entities/unique-entity-id';
import { PrismaService } from '@/infra/database/prisma.service';
import { RefreshToken } from '@/modules/identity/domain/user/enterprise/entities/refresh-token';
import { PrismaRefreshTokensRepository } from '@/modules/identity/infra/database/repositories/prisma-refresh-tokens';
import { PrismaUsersRepository } from '@/modules/identity/infra/database/repositories/prisma-users';
import { createTestApp } from './helpers/create-test-app';
import { resetDatabase } from './helpers/reset-database';
import { seedUser } from './helpers/seed';

describe('repositórios de identidade (Prisma)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let users: PrismaUsersRepository;
  let tokens: PrismaRefreshTokensRepository;
  let userId: string;

  const now = new Date('2030-01-01T00:00:00.000Z');

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
    users = new PrismaUsersRepository(prisma);
    tokens = new PrismaRefreshTokensRepository(prisma);
    userId = (await seedUser(prisma, { name: 'Ana Admin', email: 'ana@apex.dev', role: 'ADMIN' }))
      .id;
  });

  function newToken(over: { familyId?: string; hash?: string } = {}) {
    return RefreshToken.create(
      {
        userId,
        tokenHash: over.hash ?? `hash-${randomUUID()}`,
        familyId: over.familyId ?? randomUUID(),
        expiresAt: new Date('2030-01-08T00:00:00.000Z'),
      },
      now,
    );
  }

  describe('PrismaUsersRepository', () => {
    it('findByEmail e findById reidratam o usuário', async () => {
      const byEmail = await users.findByEmail('ana@apex.dev');
      const byId = await users.findById(userId);

      expect(byEmail?.id.toString()).toBe(userId);
      expect(byEmail).toMatchObject({
        name: 'Ana Admin',
        email: 'ana@apex.dev',
        role: 'ADMIN',
        googleId: null,
      });
      expect(byEmail?.passwordHash).toBe('hash');
      expect(byId?.email).toBe('ana@apex.dev');
      expect(byId?.createdAt).toBeInstanceOf(Date);
    });

    it('a busca por e-mail usa o valor recebido (o domínio é quem normaliza)', async () => {
      expect(await users.findByEmail('ANA@APEX.DEV')).toBeNull();
      expect(await users.findByEmail('ninguem@apex.dev')).toBeNull();
    });

    it('findById ausente ou malformado é null', async () => {
      expect(await users.findById(new UniqueEntityId().toString())).toBeNull();
      expect(await users.findById('nao-e-uuid')).toBeNull();
    });
  });

  describe('PrismaRefreshTokensRepository', () => {
    it('create e findByTokenHash fazem ida e volta de todos os campos', async () => {
      const token = newToken({ hash: 'abc123' });

      await tokens.create(token);
      const found = await tokens.findByTokenHash('abc123');

      expect(found?.id.toString()).toBe(token.id.toString());
      expect(found).toMatchObject({ userId, tokenHash: 'abc123', familyId: token.familyId });
      expect(found?.expiresAt).toEqual(token.expiresAt);
      expect(found?.createdAt).toEqual(now);
      expect(found?.rotatedAt).toBeNull();
      expect(found?.revokedAt).toBeNull();
      expect(found?.replacedById).toBeNull();
      expect(await tokens.findByTokenHash('outro')).toBeNull();
    });

    it('markRotated devolve true na primeira chamada e false na segunda', async () => {
      const token = newToken();
      await tokens.create(token);
      const child = randomUUID();

      expect(await tokens.markRotated(token.id.toString(), child, now)).toBe(true);
      expect(await tokens.markRotated(token.id.toString(), randomUUID(), new Date())).toBe(false);

      const row = await prisma.refreshToken.findUniqueOrThrow({
        where: { id: token.id.toString() },
      });
      expect(row.replacedById).toBe(child);
      expect(row.rotatedAt).toEqual(now);
    });

    it('markRotated devolve false para token revogado ou inexistente', async () => {
      const revoked = newToken();
      await tokens.create(revoked);
      await tokens.revokeFamily(revoked.familyId, now);

      expect(await tokens.markRotated(revoked.id.toString(), randomUUID(), now)).toBe(false);
      expect(await tokens.markRotated(randomUUID(), randomUUID(), now)).toBe(false);
      expect(await tokens.markRotated('nao-e-uuid', randomUUID(), now)).toBe(false);
    });

    it('rotações concorrentes do mesmo token: exatamente uma vence', async () => {
      const token = newToken();
      await tokens.create(token);

      const results = await Promise.all(
        Array.from({ length: 8 }, () => tokens.markRotated(token.id.toString(), randomUUID(), now)),
      );

      expect(results.filter(Boolean)).toHaveLength(1);
    });

    it('revokeFamily revoga só os não revogados da família e preserva os de outras famílias', async () => {
      const family = randomUUID();
      const a = newToken({ familyId: family });
      const b = newToken({ familyId: family });
      const other = newToken();
      for (const t of [a, b, other]) await tokens.create(t);
      const earlier = new Date('2029-12-31T00:00:00.000Z');
      await prisma.refreshToken.update({
        where: { id: a.id.toString() },
        data: { revokedAt: earlier },
      });

      await tokens.revokeFamily(family, now);

      const rows = await prisma.refreshToken.findMany();
      const byId = new Map(rows.map((r) => [r.id, r]));
      expect(byId.get(a.id.toString())?.revokedAt).toEqual(earlier);
      expect(byId.get(b.id.toString())?.revokedAt).toEqual(now);
      expect(byId.get(other.id.toString())?.revokedAt).toBeNull();
    });
  });
});
