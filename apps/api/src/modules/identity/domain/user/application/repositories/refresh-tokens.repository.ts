import type { RefreshToken } from '../../enterprise/entities/refresh-token';

export abstract class RefreshTokensRepository {
  abstract findByTokenHash(tokenHash: string): Promise<RefreshToken | null>;
  abstract create(token: RefreshToken): Promise<void>;
  abstract save(token: RefreshToken): Promise<void>;
  /** Revoga (revokedAt = now) todos os tokens ainda não revogados da família, numa operação só. */
  abstract revokeFamily(familyId: string, now: Date): Promise<void>;
}
