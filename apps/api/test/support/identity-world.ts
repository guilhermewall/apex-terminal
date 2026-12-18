import type { Role } from '@apex/contracts';
import { FakeDateProvider } from '@test/fakes/fake-date-provider';
import { FakeEncrypter } from '@test/fakes/fake-encrypter';
import { FakeHashComparer } from '@test/fakes/fake-hasher';
import { FakeTokenGenerator } from '@test/fakes/fake-token-generator';
import { FakeTokenHasher } from '@test/fakes/fake-token-hasher';
import { InMemoryRefreshTokensRepository } from '@test/in-memory/in-memory-refresh-tokens.repository';
import { InMemoryTransactionManager } from '@test/in-memory/in-memory-transaction-manager';
import { InMemoryUsersRepository } from '@test/in-memory/in-memory-users.repository';
import type { SessionOptions } from '@/modules/identity/domain/user/application/use-cases/session-tokens';
import { User } from '@/modules/identity/domain/user/enterprise/entities/user';

export const OPTIONS: SessionOptions = {
  accessTokenTtlSeconds: 900,
  refreshTokenTtlDays: 7,
  refreshReuseGraceSeconds: 10,
};

/** Dependências compartilhadas pelos specs de identidade. */
export function makeIdentityWorld() {
  const world = {
    users: new InMemoryUsersRepository(),
    refreshTokens: new InMemoryRefreshTokensRepository(),
    comparer: new FakeHashComparer(),
    encrypter: new FakeEncrypter(),
    tokenGenerator: new FakeTokenGenerator(),
    tokenHasher: new FakeTokenHasher(),
    transactions: new InMemoryTransactionManager(),
    dates: new FakeDateProvider(),
    options: OPTIONS,
    addUser(input: { email?: string; password?: string | null; role?: Role; name?: string } = {}) {
      const user = User.create(
        {
          name: input.name ?? 'Ana Souza',
          email: input.email ?? 'ana@apex.test',
          passwordHash: input.password === null ? null : `hashed:${input.password ?? 'Apex@2026!'}`,
          role: input.role ?? 'AGENT',
        },
        world.dates.now(),
      );
      world.users.items.push(user);
      return user;
    },
  };
  return world;
}
