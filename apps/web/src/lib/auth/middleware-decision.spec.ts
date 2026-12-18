import { describe, expect, it, vi } from 'vitest';
import { decideMiddleware, type DecideInput } from './middleware-decision';

const NOW = 1_800_000_000_000;
const sec = (ms: number) => Math.floor(ms / 1000);

/** verify falso: o token "valid-<exp>" vale até exp (segundos); qualquer outro é inválido. */
const verify = vi.fn(async (token: string) => {
  const match = /^valid-(\d+)$/.exec(token);
  if (!match) return null;
  const exp = Number(match[1]);
  return exp * 1000 > NOW ? { exp } : null;
});

const input = (over: Partial<DecideInput>): DecideInput => ({
  pathname: '/reservations',
  search: '',
  accessToken: undefined,
  refreshToken: undefined,
  now: NOW,
  verify,
  ...over,
});

const validFor = (seconds: number) => `valid-${sec(NOW) + seconds}`;

describe('decideMiddleware: rotas protegidas', () => {
  it('sem cookie redireciona para /login?next=<caminho+query>', async () => {
    expect(await decideMiddleware(input({ search: '?date=2026-12-17' }))).toEqual({
      kind: 'redirect',
      to: '/login?next=%2Freservations%3Fdate%3D2026-12-17',
    });
    expect(await decideMiddleware(input({ pathname: '/reservations/abc' }))).toEqual({
      kind: 'redirect',
      to: '/login?next=%2Freservations%2Fabc',
    });
    expect(await decideMiddleware(input({ pathname: '/admin/slots' }))).toEqual({
      kind: 'redirect',
      to: '/login?next=%2Fadmin%2Fslots',
    });
  });

  it('access válido com mais de 60 s segue', async () => {
    expect(
      await decideMiddleware(input({ accessToken: validFor(61), refreshToken: 'rt' })),
    ).toEqual({ kind: 'next' });
    expect(await decideMiddleware(input({ accessToken: validFor(600) }))).toEqual({
      kind: 'next',
    });
  });

  it('access expirando em menos de 60 s, com refresh, gera refresh', async () => {
    expect(
      await decideMiddleware(input({ accessToken: validFor(59), refreshToken: 'rt' })),
    ).toEqual({ kind: 'refresh' });
    expect(
      await decideMiddleware(input({ accessToken: validFor(60), refreshToken: 'rt' })),
    ).toEqual({ kind: 'refresh' });
  });

  it('access expirado, inválido ou ausente, com refresh, gera refresh', async () => {
    expect(
      await decideMiddleware(input({ accessToken: `valid-${sec(NOW) - 1}`, refreshToken: 'rt' })),
    ).toEqual({ kind: 'refresh' });
    expect(await decideMiddleware(input({ accessToken: 'garbage', refreshToken: 'rt' }))).toEqual({
      kind: 'refresh',
    });
    expect(await decideMiddleware(input({ refreshToken: 'rt' }))).toEqual({ kind: 'refresh' });
  });

  it('access ainda válido por menos de 60 s e sem refresh segue com o que tem', async () => {
    expect(await decideMiddleware(input({ accessToken: validFor(30) }))).toEqual({
      kind: 'next',
    });
  });

  it('access expirado e sem refresh: a sessão existiu, então avisa que expirou', async () => {
    expect(await decideMiddleware(input({ accessToken: 'garbage' }))).toEqual({
      kind: 'redirect',
      to: '/login?reason=expired&next=%2Freservations',
    });
  });

  it('protege /forbidden e a raiz de /admin, mas não prefixos parecidos', async () => {
    expect((await decideMiddleware(input({ pathname: '/forbidden' }))).kind).toBe('redirect');
    expect((await decideMiddleware(input({ pathname: '/admin' }))).kind).toBe('redirect');
    expect(await decideMiddleware(input({ pathname: '/reservationsx' }))).toEqual({
      kind: 'next',
    });
  });
});

describe('decideMiddleware: rotas públicas', () => {
  it('/ e /login seguem sempre sem sessão, mesmo com refresh (não gasta rotação)', async () => {
    expect(await decideMiddleware(input({ pathname: '/' }))).toEqual({ kind: 'next' });
    expect(await decideMiddleware(input({ pathname: '/', refreshToken: 'rt' }))).toEqual({
      kind: 'next',
    });
    expect(
      await decideMiddleware(
        input({ pathname: '/login', accessToken: 'garbage', refreshToken: 'rt' }),
      ),
    ).toEqual({ kind: 'next' });
  });

  it('/ com sessão válida segue (a Home é pública)', async () => {
    expect(await decideMiddleware(input({ pathname: '/', accessToken: validFor(600) }))).toEqual({
      kind: 'next',
    });
  });

  it('/login com sessão válida redireciona para next ou /reservations', async () => {
    expect(
      await decideMiddleware(input({ pathname: '/login', accessToken: validFor(600) })),
    ).toEqual({ kind: 'redirect', to: '/reservations' });
    expect(
      await decideMiddleware(
        input({
          pathname: '/login',
          search: '?next=%2Freservations%2Fnew%3FslotId%3Dabc',
          accessToken: validFor(30),
        }),
      ),
    ).toEqual({ kind: 'redirect', to: '/reservations/new?slotId=abc' });
  });

  it('/login com sessão válida e next malicioso cai em /reservations', async () => {
    expect(
      await decideMiddleware(
        input({ pathname: '/login', search: '?next=//evil.com', accessToken: validFor(600) }),
      ),
    ).toEqual({ kind: 'redirect', to: '/reservations' });
  });
});
