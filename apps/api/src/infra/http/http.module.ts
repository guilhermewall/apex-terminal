import { Global, Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { Encrypter } from '@/modules/identity/domain/user/application/cryptography/encrypter';
import { HashComparer } from '@/modules/identity/domain/user/application/cryptography/hash-comparer';
import { Hasher } from '@/modules/identity/domain/user/application/cryptography/hasher';
import { TokenGenerator } from '@/modules/identity/domain/user/application/cryptography/token-generator';
import { TokenHasher } from '@/modules/identity/domain/user/application/cryptography/token-hasher';
import { AuthThrottlerGuard } from './auth-throttler.guard';
import { JoseEncrypter } from './auth/jose-encrypter';
import { JwtAuthGuard } from './auth/jwt-auth.guard';
import { JwtVerifier } from './auth/jwt-verifier';
import { RolesGuard } from './auth/roles.guard';
import { BcryptHasher } from './cryptography/bcrypt-hasher';
import { CryptoTokenGenerator } from './cryptography/crypto-token-generator';
import { Sha256TokenHasher } from './cryptography/sha256-token-hasher';
import { DomainErrorFilter } from './domain-error.filter';
import { AUTH_RATE_LIMIT, AUTH_RATE_TTL_MS, AUTH_THROTTLER } from './rate-limit.constants';

@Global()
@Module({
  imports: [
    // Só declara o throttler `auth`; quem aplica é o @AuthRateLimit() por rota (sem APP_GUARD).
    ThrottlerModule.forRoot({
      throttlers: [{ name: AUTH_THROTTLER, limit: AUTH_RATE_LIMIT, ttl: AUTH_RATE_TTL_MS }],
    }),
  ],
  providers: [
    JwtVerifier,
    AuthThrottlerGuard,
    // A ordem importa: o Nest executa os APP_GUARD na ordem de registro (JWT, depois Roles).
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_FILTER, useClass: DomainErrorFilter },
    BcryptHasher,
    { provide: Hasher, useExisting: BcryptHasher },
    { provide: HashComparer, useExisting: BcryptHasher },
    { provide: Encrypter, useClass: JoseEncrypter },
    { provide: TokenGenerator, useClass: CryptoTokenGenerator },
    { provide: TokenHasher, useClass: Sha256TokenHasher },
  ],
  exports: [JwtVerifier, Hasher, HashComparer, Encrypter, TokenGenerator, TokenHasher],
})
export class HttpModule {}
