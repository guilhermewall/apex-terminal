import type { Prisma, RefreshToken as PrismaRefreshToken } from '@prisma/client';
import { UniqueEntityId } from '@/core/entities/unique-entity-id';
import { RefreshToken } from '@/modules/identity/domain/user/enterprise/entities/refresh-token';

const copyOrNull = (d: Date | null): Date | null => (d ? new Date(d) : null);

export class PrismaRefreshTokenMapper {
  static toDomain(raw: PrismaRefreshToken): RefreshToken {
    return RefreshToken.restore(
      {
        userId: raw.userId,
        tokenHash: raw.tokenHash,
        familyId: raw.familyId,
        expiresAt: new Date(raw.expiresAt),
        revokedAt: copyOrNull(raw.revokedAt),
        rotatedAt: copyOrNull(raw.rotatedAt),
        replacedById: raw.replacedById,
        createdAt: new Date(raw.createdAt),
      },
      new UniqueEntityId(raw.id),
    );
  }

  static toPrisma(token: RefreshToken): Prisma.RefreshTokenUncheckedCreateInput {
    return {
      id: token.id.toString(),
      userId: token.userId,
      tokenHash: token.tokenHash,
      familyId: token.familyId,
      expiresAt: token.expiresAt,
      revokedAt: token.revokedAt,
      rotatedAt: token.rotatedAt,
      replacedById: token.replacedById,
      createdAt: token.createdAt,
    };
  }
}
