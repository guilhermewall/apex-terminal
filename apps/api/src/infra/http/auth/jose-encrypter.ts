import { Injectable } from '@nestjs/common';
import { SignJWT } from 'jose';
import { ACCESS_TOKEN_AUDIENCE, ACCESS_TOKEN_ISSUER } from './token-claims';
import { EnvService } from '@/infra/env/env.service';
import {
  type AccessTokenPayload,
  Encrypter,
} from '@/modules/identity/domain/user/application/cryptography/encrypter';

/** Assina o access token em HS256 com o JWT_SECRET. */
@Injectable()
export class JoseEncrypter extends Encrypter {
  private readonly key: Uint8Array;

  constructor(env: EnvService) {
    super();
    this.key = new TextEncoder().encode(env.get('JWT_SECRET'));
  }

  sign(payload: AccessTokenPayload, expiresInSeconds: number): Promise<string> {
    const now = Math.floor(Date.now() / 1000);
    return new SignJWT({ role: payload.role, name: payload.name })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(payload.sub)
      .setIssuer(ACCESS_TOKEN_ISSUER)
      .setAudience(ACCESS_TOKEN_AUDIENCE)
      .setIssuedAt(now)
      .setExpirationTime(now + expiresInSeconds)
      .sign(this.key);
  }
}
