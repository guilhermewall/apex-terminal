import { describe, expect, it } from 'vitest';
import type { EnvService } from '@/infra/env/env.service';
import { JoseEncrypter } from './jose-encrypter';
import { JwtVerifier } from './jwt-verifier';

const env = {
  get: () => 'unit-test-secret-with-more-than-32-characters!!',
} as unknown as EnvService;
const payload = {
  sub: '0b7e5c34-6f3c-4a43-9f75-2f1d5b7b7c11',
  role: 'ADMIN',
  name: 'Ana',
} as const;

describe('JoseEncrypter + JwtVerifier', () => {
  it('o token assinado é aceito pelo verificador e carrega sub, role, name e exp', async () => {
    const token = await new JoseEncrypter(env).sign(payload, 900);
    const claims = JSON.parse(Buffer.from(token.split('.')[1]!, 'base64url').toString());
    expect(claims.sub).toBe(payload.sub);
    expect(claims.exp - claims.iat).toBe(900);
    expect(claims.iss).toBe('apex-api');
    expect(claims.aud).toBe('apex-api:access');
    await expect(new JwtVerifier(env).verify(token)).resolves.toEqual({
      userId: payload.sub,
      role: 'ADMIN',
      name: 'Ana',
    });
  });

  it('expiresIn de 0 já nasce expirado (TOKEN_EXPIRED)', async () => {
    const token = await new JoseEncrypter(env).sign(payload, 0);
    await expect(new JwtVerifier(env).verify(token)).rejects.toMatchObject({
      domainError: { code: 'TOKEN_EXPIRED' },
    });
  });
});
