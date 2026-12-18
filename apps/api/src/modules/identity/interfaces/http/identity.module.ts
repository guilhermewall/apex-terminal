import { Module } from '@nestjs/common';
import { DateProvider } from '@/core/ports/date-provider';
import { TransactionManager } from '@/core/ports/transaction-manager';
import { EnvService } from '@/infra/env/env.service';
import { Encrypter } from '@/modules/identity/domain/user/application/cryptography/encrypter';
import { HashComparer } from '@/modules/identity/domain/user/application/cryptography/hash-comparer';
import { TokenGenerator } from '@/modules/identity/domain/user/application/cryptography/token-generator';
import { TokenHasher } from '@/modules/identity/domain/user/application/cryptography/token-hasher';
import { RefreshTokensRepository } from '@/modules/identity/domain/user/application/repositories/refresh-tokens.repository';
import { RealtimeTicketsStore } from '@/modules/identity/domain/user/application/repositories/realtime-tickets.store';
import { UsersRepository } from '@/modules/identity/domain/user/application/repositories/users.repository';
import { AuthenticateUserUseCase } from '@/modules/identity/domain/user/application/use-cases/authenticate-user.use-case';
import { GetCurrentUserUseCase } from '@/modules/identity/domain/user/application/use-cases/get-current-user.use-case';
import { IssueRealtimeTicketUseCase } from '@/modules/identity/domain/user/application/use-cases/issue-realtime-ticket.use-case';
import { RefreshSessionUseCase } from '@/modules/identity/domain/user/application/use-cases/refresh-session.use-case';
import { RevokeSessionUseCase } from '@/modules/identity/domain/user/application/use-cases/revoke-session.use-case';
import type { SessionOptions } from '@/modules/identity/domain/user/application/use-cases/session-tokens';
import { InMemoryRealtimeTicketsStore } from '@/modules/identity/infra/realtime/in-memory-realtime-tickets.store';
import { PrismaRefreshTokensRepository } from '@/modules/identity/infra/database/repositories/prisma-refresh-tokens';
import { PrismaUsersRepository } from '@/modules/identity/infra/database/repositories/prisma-users';
import { GetMeController } from './controllers/get-me.controller';
import { IssueRealtimeTicketController } from './controllers/issue-realtime-ticket.controller';
import { LoginController } from './controllers/login.controller';
import { LogoutController } from './controllers/logout.controller';
import { RefreshSessionController } from './controllers/refresh-session.controller';

/** Tempo de vida das sessões vem do ambiente, lido aqui: os use cases não leem env. */
const SESSION_OPTIONS = Symbol('SESSION_OPTIONS');

/**
 * Os use cases são classes puras (sem decorators do Nest): cada um é montado por fábrica,
 * com as portas ligadas às implementações de infra (Prisma, bcrypt, jose, relógio do sistema).
 */
@Module({
  controllers: [
    LoginController,
    RefreshSessionController,
    LogoutController,
    GetMeController,
    IssueRealtimeTicketController,
  ],
  providers: [
    { provide: UsersRepository, useClass: PrismaUsersRepository },
    { provide: RefreshTokensRepository, useClass: PrismaRefreshTokensRepository },
    {
      provide: SESSION_OPTIONS,
      inject: [EnvService],
      useFactory: (env: EnvService): SessionOptions => ({
        accessTokenTtlSeconds: env.get('ACCESS_TOKEN_TTL_SECONDS'),
        refreshTokenTtlDays: env.get('REFRESH_TOKEN_TTL_DAYS'),
        refreshReuseGraceSeconds: env.get('REFRESH_REUSE_GRACE_SECONDS'),
      }),
    },
    {
      provide: AuthenticateUserUseCase,
      inject: [
        UsersRepository,
        RefreshTokensRepository,
        HashComparer,
        Encrypter,
        TokenGenerator,
        TokenHasher,
        DateProvider,
        SESSION_OPTIONS,
      ],
      useFactory: (...deps: ConstructorParameters<typeof AuthenticateUserUseCase>) =>
        new AuthenticateUserUseCase(...deps),
    },
    {
      provide: RefreshSessionUseCase,
      inject: [
        UsersRepository,
        RefreshTokensRepository,
        Encrypter,
        TokenGenerator,
        TokenHasher,
        TransactionManager,
        DateProvider,
        SESSION_OPTIONS,
      ],
      useFactory: (...deps: ConstructorParameters<typeof RefreshSessionUseCase>) =>
        new RefreshSessionUseCase(...deps),
    },
    {
      provide: RevokeSessionUseCase,
      inject: [RefreshTokensRepository, TokenHasher, TransactionManager, DateProvider],
      useFactory: (...deps: ConstructorParameters<typeof RevokeSessionUseCase>) =>
        new RevokeSessionUseCase(...deps),
    },
    // Instância única (spec §9): os tickets vivem na memória do processo. O relógio é o do app,
    // para a limpeza dos vencidos (no issue) e a validade (no consume) usarem a mesma hora.
    {
      provide: RealtimeTicketsStore,
      inject: [DateProvider],
      useFactory: (dates: DateProvider) => new InMemoryRealtimeTicketsStore(() => dates.now()),
    },
    {
      provide: IssueRealtimeTicketUseCase,
      inject: [RealtimeTicketsStore, DateProvider],
      useFactory: (tickets: RealtimeTicketsStore, dates: DateProvider) =>
        new IssueRealtimeTicketUseCase(tickets, dates),
    },
    {
      provide: GetCurrentUserUseCase,
      inject: [UsersRepository],
      useFactory: (users: UsersRepository) => new GetCurrentUserUseCase(users),
    },
  ],
  exports: [UsersRepository, RefreshTokensRepository, RealtimeTicketsStore],
})
export class IdentityModule {}
