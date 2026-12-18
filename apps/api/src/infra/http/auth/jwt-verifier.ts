import { Role } from '@apex/contracts';
import { Injectable } from '@nestjs/common';
import { errors, jwtVerify } from 'jose';
import { z } from 'zod';
import { EnvService } from '@/infra/env/env.service';
import { DomainErrorHttpException } from '../domain-error-http.exception';
import type { AuthenticatedUser } from './authenticated-user';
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

  constructor(env: EnvService) {
    this.key = new TextEncoder().encode(env.get('JWT_SECRET'));
  }

  async verify(token: string): Promise<AuthenticatedUser> {
    let payload: unknown;
    try {
      ({ payload } = await jwtVerify(token, this.key, {
        algorithms: ['HS256'],
        clockTolerance: 0,
      }));
    } catch (error) {
      if (error instanceof errors.JWTExpired) {
        throw new DomainErrorHttpException(new TokenExpiredError());
      }
      throw new DomainErrorHttpException(new UnauthenticatedError());
    }

    const parsed = payloadSchema.safeParse(payload);
    if (!parsed.success) throw new DomainErrorHttpException(new UnauthenticatedError());
    return { userId: parsed.data.sub, role: parsed.data.role, name: parsed.data.name };
  }
}
