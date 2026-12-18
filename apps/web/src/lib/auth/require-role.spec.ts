import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Session } from './session';

const getSessionMock = vi.fn<() => Promise<Session | null>>();
vi.mock('./session', () => ({ getSession: () => getSessionMock() }));

class RedirectSignal extends Error {
  constructor(readonly to: string) {
    super(`NEXT_REDIRECT:${to}`);
  }
}
vi.mock('next/navigation', () => ({
  redirect: (to: string) => {
    throw new RedirectSignal(to);
  },
}));

import { requireRole } from './require-role';

const session = (role: Session['role']): Session => ({
  userId: '7d1f5f0e-3f4b-4b8a-9a43-0f7b2d0c9a11',
  role,
  name: 'Lia Campos',
  accessToken: 'token',
});

async function redirectOf(run: Promise<unknown>): Promise<string | undefined> {
  try {
    await run;
    return undefined;
  } catch (error) {
    if (error instanceof RedirectSignal) return error.to;
    throw error;
  }
}

describe('requireRole', () => {
  beforeEach(() => getSessionMock.mockReset());

  it('VIEWER em rota de AGENT/ADMIN vai para /forbidden com o pedido em from', async () => {
    getSessionMock.mockResolvedValue(session('VIEWER'));
    expect(await redirectOf(requireRole(['AGENT', 'ADMIN'], '/reservations/new'))).toBe(
      '/forbidden?from=%2Freservations%2Fnew',
    );
  });

  it('sem from conhecido, vai só para /forbidden', async () => {
    getSessionMock.mockResolvedValue(session('VIEWER'));
    expect(await redirectOf(requireRole(['AGENT', 'ADMIN']))).toBe('/forbidden');
  });

  it('AGENT em rota só de ADMIN também recebe 403', async () => {
    getSessionMock.mockResolvedValue(session('AGENT'));
    expect(await redirectOf(requireRole(['ADMIN'], '/admin/slots'))).toBe(
      '/forbidden?from=%2Fadmin%2Fslots',
    );
  });

  it('papel suficiente: devolve a sessão sem redirecionar', async () => {
    const agent = session('AGENT');
    getSessionMock.mockResolvedValue(agent);
    await expect(requireRole(['AGENT', 'ADMIN'], '/reservations/new')).resolves.toBe(agent);
  });

  it('sem sessão: vai para o login com o next', async () => {
    getSessionMock.mockResolvedValue(null);
    expect(await redirectOf(requireRole(['AGENT'], '/reservations/new'))).toBe(
      '/login?next=%2Freservations%2Fnew',
    );
    expect(await redirectOf(requireRole(['AGENT']))).toBe('/login');
  });

  it('from que não é um caminho interno não vai para a URL', async () => {
    getSessionMock.mockResolvedValue(session('VIEWER'));
    expect(await redirectOf(requireRole(['ADMIN'], '//evil.com'))).toBe('/forbidden');
  });
});
