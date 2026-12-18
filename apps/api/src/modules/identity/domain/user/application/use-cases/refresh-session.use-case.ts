import { type Either, left, right } from '@/core/either';
import type { DateProvider } from '@/core/ports/date-provider';
import type { TransactionManager } from '@/core/ports/transaction-manager';
import { RefreshToken } from '../../enterprise/entities/refresh-token';
import type { User } from '../../enterprise/entities/user';
import type { Encrypter } from '../cryptography/encrypter';
import type { TokenGenerator } from '../cryptography/token-generator';
import type { TokenHasher } from '../cryptography/token-hasher';
import type { RefreshTokensRepository } from '../repositories/refresh-tokens.repository';
import type { UsersRepository } from '../repositories/users.repository';
import { InvalidRefreshTokenError } from './errors/invalid-refresh-token.error';
import { RefreshTokenRotatedError } from './errors/refresh-token-rotated.error';
import type { SessionOptions, SessionTokens } from './session-tokens';

export interface RefreshSessionInput {
  refreshToken: string;
}

export type RefreshSessionOutput = Either<
  InvalidRefreshTokenError | RefreshTokenRotatedError,
  SessionTokens
>;

type Outcome = Either<
  InvalidRefreshTokenError | RefreshTokenRotatedError,
  { newRaw: string; user: User }
>;

export class RefreshSessionUseCase {
  constructor(
    private readonly users: UsersRepository,
    private readonly refreshTokens: RefreshTokensRepository,
    private readonly encrypter: Encrypter,
    private readonly tokenGenerator: TokenGenerator,
    private readonly tokenHasher: TokenHasher,
    private readonly transactions: TransactionManager,
    private readonly dates: DateProvider,
    private readonly options: SessionOptions,
  ) {}

  async execute(input: RefreshSessionInput): Promise<RefreshSessionOutput> {
    const now = this.dates.now();
    const hash = this.tokenHasher.hash(input.refreshToken);

    // O Left também sai de dentro da closure (sem throw): a revogação da família por reuso
    // precisa ser confirmada mesmo quando a resposta é um erro.
    const outcome = await this.transactions.run<Outcome>(async () => {
      const current = await this.refreshTokens.findByTokenHash(hash);
      if (!current || current.isRevoked || current.isExpired(now)) {
        return left(new InvalidRefreshTokenError());
      }

      if (current.isRotated) {
        const elapsed = now.getTime() - current.rotatedAt!.getTime();
        if (elapsed <= this.options.refreshReuseGraceSeconds * 1000) {
          return left(new RefreshTokenRotatedError());
        }
        await this.refreshTokens.revokeFamily(current.familyId, now);
        return left(new InvalidRefreshTokenError());
      }

      const user = await this.users.findById(current.userId);
      if (!user) {
        // Usuário apagado: nenhuma sessão da família deve sobreviver.
        await this.refreshTokens.revokeFamily(current.familyId, now);
        return left(new InvalidRefreshTokenError());
      }

      const newRaw = this.tokenGenerator.random();
      const next = RefreshToken.create(
        {
          userId: current.userId,
          tokenHash: this.tokenHasher.hash(newRaw),
          familyId: current.familyId,
          expiresAt: new Date(now.getTime() + this.options.refreshTokenTtlDays * 86_400_000),
        },
        now,
      );
      // Rotação condicional antes de criar o filho: se outra aba chegou primeiro, não bifurcamos a família.
      const rotated = await this.refreshTokens.markRotated(
        current.id.toString(),
        next.id.toString(),
        now,
      );
      if (!rotated) return left(new RefreshTokenRotatedError());
      await this.refreshTokens.create(next);
      return right({ newRaw, user });
    });

    if (outcome.isLeft()) return left(outcome.value);

    const { user, newRaw } = outcome.value;
    const accessToken = await this.encrypter.sign(
      { sub: user.id.toString(), role: user.role, name: user.name },
      this.options.accessTokenTtlSeconds,
    );
    return right({
      accessToken,
      refreshToken: newRaw,
      user: { id: user.id.toString(), name: user.name, email: user.email, role: user.role },
    });
  }
}
