import { Role } from '@apex/contracts';
import { Injectable } from '@nestjs/common';
import { errors, jwtVerify } from 'jose';
import { z } from 'zod';
import { EnvService } from '@/infra/env/env.service';
import { DomainErrorHttpException } from '../domain-error-http.exception';
import type { AuthenticatedUser } from './authenticated-user';
import { ACCESS_TOKEN_AUDIENCE, ACCESS_TOKEN_ISSUER } from './token-claims';
import { TokenExpiredError, UnauthenticatedError } from './auth-errors';

const payloadSchema = z.object({ sub: z.uuid(), role: Role, name: z.string() });

/**
 * Verifica o access token: só HS256 (rejeita `none` e qualquer outro alg), sem tolerância de
 * relógio. A assinatura é checada antes da expiração, então um token forjado nunca vira
 * TOKEN_EXPIRED. Todo token inválido, de qualquer tipo, é UNAUTHENTICATED.
 */
@Injectable()
export class JwtVerifier {
  private readonly key: Uint8Array;
  private readonly maxLifetimeSeconds: number;

  constructor(env: EnvService) {
    this.key = new TextEncoder().encode(env.get('JWT_SECRET'));
    this.maxLifetimeSeconds = env.get('ACCESS_TOKEN_TTL_SECONDS');
  }

  async verify(token: string): Promise<AuthenticatedUser> {
    let payload: unknown;
    try {
      ({ payload } = await jwtVerify(token, this.key, {
        algorithms: ['HS256'],
        clockTolerance: 0,
        issuer: ACCESS_TOKEN_ISSUER,
        audience: ACCESS_TOKEN_AUDIENCE,
        // Sem `exp` o token valeria para sempre.
        requiredClaims: ['exp', 'iat', 'sub', 'iss', 'aud'],
      }));
    } catch (error) {
      if (error instanceof errors.JWTExpired) {
        throw new DomainErrorHttpException(new TokenExpiredError());
      }
      throw new DomainErrorHttpException(new UnauthenticatedError());
    }

    // Um exp muito à frente do iat (ex.: 1 ano) vale como token forjado, mesmo com a assinatura certa.
    const { exp, iat } = payload as { exp: number; iat: number };
    if (exp - iat > this.maxLifetimeSeconds) {
      throw new DomainErrorHttpException(new UnauthenticatedError());
    }

    const parsed = payloadSchema.safeParse(payload);
    if (!parsed.success) throw new DomainErrorHttpException(new UnauthenticatedError());
    return { userId: parsed.data.sub, role: parsed.data.role, name: parsed.data.name };
  }
}
