import { RefreshTokensRepository } from '@/modules/identity/domain/user/application/repositories/refresh-tokens.repository';
import { RefreshToken } from '@/modules/identity/domain/user/enterprise/entities/refresh-token';

function copyOf(token: RefreshToken): RefreshToken {
  return RefreshToken.restore(
    {
      userId: token.userId,
      tokenHash: token.tokenHash,
      familyId: token.familyId,
      expiresAt: new Date(token.expiresAt),
      revokedAt: token.revokedAt ? new Date(token.revokedAt) : null,
      rotatedAt: token.rotatedAt ? new Date(token.rotatedAt) : null,
      replacedById: token.replacedById,
      createdAt: new Date(token.createdAt),
    },
    token.id,
  );
}

/** Guarda e devolve cópias: o que o use case muta só vira realidade no save. */
export class InMemoryRefreshTokensRepository extends RefreshTokensRepository {
  items: RefreshToken[] = [];

  async findByTokenHash(tokenHash: string): Promise<RefreshToken | null> {
    const found = this.items.find((t) => t.tokenHash === tokenHash);
    return found ? copyOf(found) : null;
  }

  async create(token: RefreshToken): Promise<void> {
    this.items.push(copyOf(token));
  }

  async markRotated(id: string, replacedById: string, now: Date): Promise<boolean> {
    const stored = this.items.find((t) => t.id.toString() === id);
    if (!stored || stored.isRotated || stored.isRevoked) return false;
    stored.markRotated(now, replacedById);
    return true;
  }

  async revokeFamily(familyId: string, now: Date): Promise<void> {
    this.items = this.items.map((t) => {
      if (t.familyId !== familyId || t.isRevoked) return t;
      const revoked = copyOf(t);
      revoked.revoke(now);
      return revoked;
    });
  }
}
