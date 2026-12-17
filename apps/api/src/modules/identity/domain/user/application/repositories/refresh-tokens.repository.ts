import type { RefreshToken } from '../../enterprise/entities/refresh-token';

export abstract class RefreshTokensRepository {
  abstract findByTokenHash(tokenHash: string): Promise<RefreshToken | null>;
  abstract create(token: RefreshToken): Promise<void>;
  /**
   * Rotação atômica e condicional: `UPDATE ... WHERE id = ? AND rotatedAt IS NULL AND revokedAt IS NULL`.
   * Devolve true só quando exatamente uma linha mudou; false quando outra requisição (outra aba)
   * rotacionou ou revogou o token antes. Chame ANTES de criar o filho.
   */
  abstract markRotated(id: string, replacedById: string, now: Date): Promise<boolean>;
  /** Revoga (revokedAt = now) todos os tokens ainda não revogados da família, numa operação só. */
  abstract revokeFamily(familyId: string, now: Date): Promise<void>;
}
