import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/errors';

const apiFetchMock = vi.fn();
vi.mock('@/lib/api/server', () => ({ apiFetch: (...args: unknown[]) => apiFetchMock(...args) }));
const jar = new Map<string, string>();
const cookieSet = vi.fn();
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name) } : undefined),
    set: cookieSet,
  }),
}));
class RedirectSignal extends Error {
  constructor(readonly to: string) {
    super(`NEXT_REDIRECT:${to}`);
  }
}
vi.mock('next/navigation', () => ({
  redirect: (to: string) => {
    throw new RedirectSignal(to);
  },
  unstable_rethrow: (error: unknown) => {
    if (error instanceof RedirectSignal) throw error;
  },
}));

import { logoutAction } from './logout-action';

async function run() {
  try {
    await logoutAction();
    return undefined;
  } catch (error) {
    if (error instanceof RedirectSignal) return error.to;
    throw error;
  }
}

const cleared = (name: string) =>
  expect(cookieSet).toHaveBeenCalledWith(
    name,
    '',
    expect.objectContaining({ maxAge: 0, path: '/', httpOnly: true }),
  );

beforeEach(() => {
  jar.clear();
  apiFetchMock.mockReset();
  cookieSet.mockReset();
});

describe('logoutAction', () => {
  it('chama POST /auth/logout com o refresh token no corpo, sem access, apaga os cookies e vai ao login', async () => {
    jar.set('apex_at', 'at.jwt');
    jar.set('apex_rt', 'rt-raw');
    apiFetchMock.mockResolvedValueOnce(undefined);
    expect(await run()).toBe('/login');
    expect(apiFetchMock).toHaveBeenCalledWith(
      '/auth/logout',
      expect.objectContaining({ method: 'POST', body: { refreshToken: 'rt-raw' } }),
    );
    expect(apiFetchMock.mock.calls[0]![1].accessToken).toBeUndefined();
    cleared('apex_at');
    cleared('apex_rt');
  });

  it('apaga os cookies e redireciona mesmo se a API falhar', async () => {
    jar.set('apex_rt', 'rt-raw');
    apiFetchMock.mockRejectedValueOnce(
      new ApiError({ status: 0, code: 'NETWORK_ERROR', message: 'Sem rede.' }),
    );
    expect(await run()).toBe('/login');
    cleared('apex_at');
    cleared('apex_rt');
  });

  it('apaga os cookies mesmo com um erro inesperado', async () => {
    jar.set('apex_rt', 'rt-raw');
    apiFetchMock.mockRejectedValueOnce(new Error('bug'));
    expect(await run()).toBe('/login');
    cleared('apex_rt');
  });

  it('sem refresh token (ou fora do contrato) nem chama a API', async () => {
    expect(await run()).toBe('/login');
    jar.set('apex_rt', 'x'.repeat(300));
    expect(await run()).toBe('/login');
    expect(apiFetchMock).not.toHaveBeenCalled();
    cleared('apex_rt');
  });
});
