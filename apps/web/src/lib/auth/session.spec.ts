// @vitest-environment node
// jose compara Uint8Array por realm; no jsdom a chave de teste seria recusada.
import { SignJWT } from 'jose';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const SECRET = 'a'.repeat(32);
const USER_ID = '0b5f2c4e-8a5f-4c1e-9a53-1c0f6a2d7e11';

const cookieGet = vi.fn();
const cookiesMock = vi.fn(async () => ({ get: cookieGet }));
vi.mock('next/headers', () => ({ cookies: () => cookiesMock() }));
vi.mock('@/env', () => ({ env: { JWT_SECRET: 'a'.repeat(32) } }));
// Fora de uma renderização RSC o `cache` do React não memoiza; aqui simulamos o escopo de request.
vi.mock('react', async (original) => ({
  ...(await original<typeof import('react')>()),
  cache: <T extends (...a: never[]) => unknown>(fn: T): T => {
    let memo: unknown;
    let done = false;
    return ((...args: never[]) => {
      if (!done) {
        memo = fn(...args);
        done = true;
      }
      return memo;
    }) as T;
  },
}));

const sign = (secret: string, exp: number, aud = 'apex-api:access') =>
  new SignJWT({ role: 'ADMIN', name: 'Bia' })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(USER_ID)
    .setIssuer('apex-api')
    .setAudience(aud)
    .setIssuedAt(Math.floor(Date.now() / 1000) - 5)
    .setExpirationTime(exp)
    .sign(new TextEncoder().encode(secret));

async function freshGetSession() {
  vi.resetModules();
  return (await import('./session')).getSession;
}

describe('getSession', () => {
  beforeEach(() => {
    cookieGet.mockReset();
    cookiesMock.mockClear();
  });

  it('devolve a sessão de um token válido', async () => {
    const token = await sign(SECRET, Math.floor(Date.now() / 1000) + 600);
    cookieGet.mockReturnValue({ value: token });
    const getSession = await freshGetSession();
    expect(await getSession()).toEqual({
      userId: USER_ID,
      role: 'ADMIN',
      name: 'Bia',
      accessToken: token,
    });
    expect(cookieGet).toHaveBeenCalledWith('apex_at');
  });

  it('devolve null sem cookie, expirado ou com assinatura errada', async () => {
    const future = Math.floor(Date.now() / 1000) + 600;
    const cases = [
      undefined,
      { value: await sign(SECRET, Math.floor(Date.now() / 1000) - 1) },
      { value: await sign('b'.repeat(32), future) },
      { value: await sign(SECRET, future, 'apex-api:refresh') },
    ];
    for (const cookie of cases) {
      cookieGet.mockReturnValue(cookie);
      expect(await (await freshGetSession())()).toBeNull();
    }
  });

  it('lê e verifica uma vez só por request', async () => {
    cookieGet.mockReturnValue({ value: await sign(SECRET, Math.floor(Date.now() / 1000) + 600) });
    const getSession = await freshGetSession();
    const [a, b] = [await getSession(), await getSession()];
    expect(a).toBe(b);
    expect(cookiesMock).toHaveBeenCalledTimes(1);
  });
});

describe('toSessionUser', () => {
  it('remove o accessToken', async () => {
    const { toSessionUser } = await import('./session');
    expect(
      toSessionUser({ userId: USER_ID, role: 'ADMIN', name: 'Bia', accessToken: 'segredo' }),
    ).toEqual({ userId: USER_ID, role: 'ADMIN', name: 'Bia' });
  });
});
