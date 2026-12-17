import { type Either, left, right } from '@/core/either';
import { UniqueEntityId } from '@/core/entities/unique-entity-id';
import type { DateProvider } from '@/core/ports/date-provider';
import { RefreshToken } from '../../enterprise/entities/refresh-token';
import { normalizeEmail } from '../../enterprise/entities/user';
import type { Encrypter } from '../cryptography/encrypter';
import type { HashComparer } from '../cryptography/hash-comparer';
import type { TokenGenerator } from '../cryptography/token-generator';
import type { TokenHasher } from '../cryptography/token-hasher';
import type { RefreshTokensRepository } from '../repositories/refresh-tokens.repository';
import type { UsersRepository } from '../repositories/users.repository';
import { InvalidCredentialsError } from './errors/invalid-credentials.error';
import type { SessionOptions, SessionTokens } from './session-tokens';

/**
 * Hash bcrypt (custo 10) de uma senha descartável. Quando o e-mail não existe, comparamos contra
 * ele só para gastar o mesmo tempo de um login real e não revelar quais e-mails existem.
 * Precisa ser um hash bcrypt válido, e o Hasher de infra DEVE usar bcrypt com custo 10: com
 * custo diferente o tempo da comparação difere e a anti-enumeração por tempo se perde
 * (a Tarefa 12 adiciona um teste de infra que trava esse acoplamento).
 */
export const DUMMY_PASSWORD_HASH = '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy';

export interface AuthenticateUserInput {
  email: string;
  password: string;
}

export type AuthenticateUserOutput = Either<InvalidCredentialsError, SessionTokens>;

export class AuthenticateUserUseCase {
  constructor(
    private readonly users: UsersRepository,
    private readonly refreshTokens: RefreshTokensRepository,
    private readonly hashComparer: HashComparer,
    private readonly encrypter: Encrypter,
    private readonly tokenGenerator: TokenGenerator,
    private readonly tokenHasher: TokenHasher,
    private readonly dates: DateProvider,
    private readonly options: SessionOptions,
  ) {}

  async execute(input: AuthenticateUserInput): Promise<AuthenticateUserOutput> {
    const user = await this.users.findByEmail(normalizeEmail(input.email));

    // Sempre uma comparação, exista o usuário ou não (anti-enumeração por tempo).
    const matches = await this.hashComparer.compare(
      input.password,
      user?.passwordHash ?? DUMMY_PASSWORD_HASH,
    );
    if (!user || user.passwordHash === null || !matches) return left(new InvalidCredentialsError());

    const now = this.dates.now();
    const refreshToken = this.tokenGenerator.random();
    const expiresAt = new Date(now.getTime() + this.options.refreshTokenTtlDays * 86_400_000);
    await this.refreshTokens.create(
      RefreshToken.create(
        {
          userId: user.id.toString(),
          tokenHash: this.tokenHasher.hash(refreshToken),
          familyId: new UniqueEntityId().toString(),
          expiresAt,
        },
        now,
      ),
    );

    const accessToken = await this.encrypter.sign(
      { sub: user.id.toString(), role: user.role, name: user.name },
      this.options.accessTokenTtlSeconds,
    );

    return right({
      accessToken,
      refreshToken,
      user: { id: user.id.toString(), name: user.name, email: user.email, role: user.role },
    });
  }
}
