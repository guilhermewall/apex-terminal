import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/errors';
import type { Session } from './session';

const getSessionMock = vi.fn<() => Promise<Session | null>>();
vi.mock('./session', () => ({ getSession: () => getSessionMock() }));
const apiFetchMock = vi.fn();
vi.mock('@/lib/api/server', () => ({ apiFetch: (...args: unknown[]) => apiFetchMock(...args) }));
vi.mock('next/navigation', () => ({ unstable_rethrow: () => undefined }));

import { getShellUser } from './current-user';

const session: Session = {
  userId: '7d1f5f0e-3f4b-4b8a-9a43-0f7b2d0c9a11',
  role: 'AGENT',
  name: 'Nome do Token',
  accessToken: 'tok',
};

describe('getShellUser', () => {
  beforeEach(() => {
    getSessionMock.mockReset();
    apiFetchMock.mockReset();
  });

  it('nome vem de /auth/me (sem cache compartilhado, com o Bearer); papel vem da sessão', async () => {
    getSessionMock.mockResolvedValue(session);
    apiFetchMock.mockResolvedValue({ id: 'x', name: 'Marina Alves', email: 'm@x', role: 'AGENT' });
    expect(await getShellUser()).toEqual({ name: 'Marina Alves', role: 'AGENT' });
    const [path, options] = apiFetchMock.mock.calls[0]!;
    expect(path).toBe('/auth/me');
    expect(options).toMatchObject({ accessToken: 'tok', cache: 'no-store' });
  });

  it('API fora do ar: usa o nome do token e não derruba o layout', async () => {
    getSessionMock.mockResolvedValue(session);
    apiFetchMock.mockRejectedValue(
      new ApiError({ status: 0, code: 'NETWORK_ERROR', message: 'x' }),
    );
    expect(await getShellUser()).toEqual({ name: 'Nome do Token', role: 'AGENT' });
  });

  it('sem nome no token nem na API: "Sua conta"', async () => {
    getSessionMock.mockResolvedValue({ ...session, name: undefined });
    apiFetchMock.mockRejectedValue(new Error('boom'));
    expect(await getShellUser()).toEqual({ name: 'Sua conta', role: 'AGENT' });
  });

  it('sem sessão: null, sem chamar a API', async () => {
    getSessionMock.mockResolvedValue(null);
    expect(await getShellUser()).toBeNull();
    expect(apiFetchMock).not.toHaveBeenCalled();
  });
});
