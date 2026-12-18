import { Global, Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { EnvService } from '@/infra/env/env.service';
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
import { LoginFailureLimiter } from './login-failure-limiter';
import { LoginFailureThrottleInterceptor } from './login-failure-throttle.interceptor';
import { buildThrottlerOptions } from './throttler-config';

@Global()
@Module({
  imports: [
    // Só declara o throttler; quem aplica é @AuthRateLimit()/@LoginRateLimit() por rota (sem APP_GUARD).
    ThrottlerModule.forRootAsync({
      inject: [EnvService],
      useFactory: buildThrottlerOptions,
    }),
  ],
  providers: [
    JwtVerifier,
    AuthThrottlerGuard,
    {
      provide: LoginFailureLimiter,
      inject: [EnvService],
      useFactory: (env: EnvService) =>
        new LoginFailureLimiter({
          limit: env.get('LOGIN_EMAIL_RATE_LIMIT'),
          ttlSeconds: env.get('AUTH_RATE_TTL_SECONDS'),
        }),
    },
    LoginFailureThrottleInterceptor,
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
  exports: [
    JwtVerifier,
    LoginFailureLimiter,
    LoginFailureThrottleInterceptor,
    Hasher,
    HashComparer,
    Encrypter,
    TokenGenerator,
    TokenHasher,
  ],
})
export class HttpModule {}
