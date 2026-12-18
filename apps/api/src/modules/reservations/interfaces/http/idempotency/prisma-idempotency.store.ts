import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { DateProvider } from '@/core/ports/date-provider';
import { PrismaService } from '@/infra/database/prisma.service';
import {
  IDEMPOTENCY_KEY_TTL_MS,
  IDEMPOTENCY_STALE_IN_PROGRESS_MS,
  type IdempotencyBegin,
  type IdempotencyClaim,
  IdempotencyStore,
} from './idempotency.store';

/** Tentativas de `begin` quando a linha some entre o INSERT recusado e a leitura (release concorrente). */
const MAX_BEGIN_ATTEMPTS = 5;

/** A claim do dono: mesmo hash e o createdAt gravado por ele (um reaproveitamento muda os dois). */
const ownedBy = (claim: IdempotencyClaim) => ({
  requestHash: claim.requestHash,
  createdAt: claim.claimedAt,
});

/**
 * Serialização por `INSERT ... ON CONFLICT DO NOTHING` na PK (userId, key): o banco decide, em uma
 * instrução atômica, quem é o dono da chave. Fora de transação de propósito: o registro da chave
 * precisa ser visível para as outras requisições antes de o use case terminar.
 */
@Injectable()
export class PrismaIdempotencyStore extends IdempotencyStore {
  constructor(
    private readonly prisma: PrismaService,
    private readonly dates: DateProvider,
  ) {
    super();
  }

  async begin(userId: string, key: string, requestHash: string): Promise<IdempotencyBegin> {
    for (let attempt = 0; attempt < MAX_BEGIN_ATTEMPTS; attempt += 1) {
      const now = this.dates.now();
      const expiresAt = new Date(now.getTime() + IDEMPOTENCY_KEY_TTL_MS);

      const inserted = await this.prisma.client.$executeRaw`
        INSERT INTO "IdempotencyKey" ("userId", "key", "requestHash", "state", "createdAt", "expiresAt")
        VALUES (${userId}::uuid, ${key}, ${requestHash}, 'in_progress', ${now}, ${expiresAt})
        ON CONFLICT ("userId", "key") DO NOTHING`;
      if (inserted === 1) return { state: 'new', claimedAt: now };

      // Chave vencida (concluída há mais de 24h) ou abandonada (in_progress parada): reaproveita.
      // O UPDATE trava a linha, então dois reaproveitadores simultâneos não ganham os dois.
      const staleBefore = new Date(now.getTime() - IDEMPOTENCY_STALE_IN_PROGRESS_MS);
      const reclaimed = await this.prisma.client.$executeRaw`
        UPDATE "IdempotencyKey"
        SET "requestHash" = ${requestHash}, "state" = 'in_progress', "responseStatus" = NULL,
            "responseBody" = NULL, "createdAt" = ${now}, "expiresAt" = ${expiresAt}
        WHERE "userId" = ${userId}::uuid AND "key" = ${key}
          AND (("state" = 'completed' AND "expiresAt" <= ${now})
            OR ("state" = 'in_progress' AND "createdAt" <= ${staleBefore}))`;
      if (reclaimed === 1) return { state: 'new', claimedAt: now };

      const row = await this.prisma.client.idempotencyKey.findUnique({
        where: { userId_key: { userId, key } },
      });
      if (!row) continue; // liberada entre o INSERT e a leitura: tenta ser a dona.
      if (row.requestHash !== requestHash) return { state: 'conflict' };
      if (row.state === 'completed' && row.responseStatus !== null) {
        return { state: 'replay', status: row.responseStatus, body: row.responseBody };
      }
      return { state: 'in_progress' };
    }
    return { state: 'in_progress' };
  }

  async complete(
    userId: string,
    key: string,
    claim: IdempotencyClaim,
    status: number,
    body: unknown,
  ): Promise<void> {
    const expiresAt = new Date(this.dates.now().getTime() + IDEMPOTENCY_KEY_TTL_MS);
    await this.prisma.client.idempotencyKey.updateMany({
      where: { userId, key, state: 'in_progress', ...ownedBy(claim) },
      data: {
        state: 'completed',
        responseStatus: status,
        responseBody: body as Prisma.InputJsonValue,
        expiresAt,
      },
    });
  }

  async release(userId: string, key: string, claim: IdempotencyClaim): Promise<void> {
    await this.prisma.client.idempotencyKey.deleteMany({
      where: { userId, key, state: 'in_progress', ...ownedBy(claim) },
    });
  }
}
