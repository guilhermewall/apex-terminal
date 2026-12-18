// @vitest-environment node
// jose compara Uint8Array por realm; no jsdom a chave de teste seria recusada.
import { SignJWT, generateKeyPair } from 'jose';
import { describe, expect, it } from 'vitest';
import { cookieOptions, verifyAccessToken } from './tokens';

const SECRET = 'a'.repeat(32);
const USER_ID = '0b5f2c4e-8a5f-4c1e-9a53-1c0f6a2d7e11';
const key = (s: string) => new TextEncoder().encode(s);
const now = () => Math.floor(Date.now() / 1000);

async function sign(
  opts: { secret?: string; iss?: string; aud?: string; exp?: number; role?: string } = {},
) {
  return new SignJWT({ role: opts.role ?? 'AGENT', name: 'Ana' })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(USER_ID)
    .setIssuer(opts.iss ?? 'apex-api')
    .setAudience(opts.aud ?? 'apex-api:access')
    .setIssuedAt(now() - 5)
    .setExpirationTime(opts.exp ?? now() + 600)
    .sign(key(opts.secret ?? SECRET));
}

describe('verifyAccessToken', () => {
  it('aceita um token válido', async () => {
    const exp = now() + 600;
    expect(await verifyAccessToken(await sign({ exp }), SECRET)).toEqual({
      userId: USER_ID,
      role: 'AGENT',
      exp,
      name: 'Ana',
    });
  });

  it('rejeita assinatura errada', async () => {
    expect(await verifyAccessToken(await sign({ secret: 'b'.repeat(32) }), SECRET)).toBeNull();
  });

  it('rejeita audience errada', async () => {
    expect(await verifyAccessToken(await sign({ aud: 'apex-api:refresh' }), SECRET)).toBeNull();
  });

  it('rejeita issuer errado', async () => {
    expect(await verifyAccessToken(await sign({ iss: 'outro' }), SECRET)).toBeNull();
  });

  it('rejeita token expirado', async () => {
    expect(await verifyAccessToken(await sign({ exp: now() - 1 }), SECRET)).toBeNull();
  });

  it('rejeita papel desconhecido e lixo', async () => {
    expect(await verifyAccessToken(await sign({ role: 'ROOT' }), SECRET)).toBeNull();
    expect(await verifyAccessToken('nao-e-jwt', SECRET)).toBeNull();
  });
});

describe('verifyAccessToken: algoritmos', () => {
  const claims = () =>
    new SignJWT({ role: 'AGENT', name: 'Ana' })
      .setSubject(USER_ID)
      .setIssuer('apex-api')
      .setAudience('apex-api:access')
      .setIssuedAt(now() - 5)
      .setExpirationTime(now() + 600);

  it('rejeita alg none', async () => {
    const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const payload = {
      sub: USER_ID,
      role: 'ADMIN',
      iss: 'apex-api',
      aud: 'apex-api:access',
      iat: now(),
      exp: now() + 600,
    };
    const token = `${b64({ alg: 'none', typ: 'JWT' })}.${b64(payload)}.`;
    expect(await verifyAccessToken(token, SECRET)).toBeNull();
  });

  it('rejeita token assinado com RS256', async () => {
    const { privateKey } = await generateKeyPair('RS256');
    const token = await claims().setProtectedHeader({ alg: 'RS256' }).sign(privateKey);
    expect(await verifyAccessToken(token, SECRET)).toBeNull();
  });
});

describe('cookieOptions', () => {
  it('é httpOnly, lax, path / e leva o max-age', () => {
    expect(cookieOptions(900)).toMatchObject({
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 900,
    });
  });
});
