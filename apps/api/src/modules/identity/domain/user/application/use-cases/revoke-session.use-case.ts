import { type Either, right } from '@/core/either';
import type { DateProvider } from '@/core/ports/date-provider';
import type { TransactionManager } from '@/core/ports/transaction-manager';
import type { TokenHasher } from '../cryptography/token-hasher';
import type { RefreshTokensRepository } from '../repositories/refresh-tokens.repository';

export interface RevokeSessionInput {
  refreshToken: string;
}

export type RevokeSessionOutput = Either<never, void>;

/** Logout: revoga a família inteira. Idempotente: token desconhecido também é sucesso (sem vazar nada). */
export class RevokeSessionUseCase {
  constructor(
    private readonly refreshTokens: RefreshTokensRepository,
    private readonly tokenHasher: TokenHasher,
    private readonly transactions: TransactionManager,
    private readonly dates: DateProvider,
  ) {}

  async execute(input: RevokeSessionInput): Promise<RevokeSessionOutput> {
    const token = await this.refreshTokens.findByTokenHash(
      this.tokenHasher.hash(input.refreshToken),
    );
    if (token) {
      await this.transactions.run(() =>
        this.refreshTokens.revokeFamily(token.familyId, this.dates.now()),
      );
    }
    return right(undefined);
  }
}
