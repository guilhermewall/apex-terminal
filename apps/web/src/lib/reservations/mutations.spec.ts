import { z } from 'zod';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/*
 * O núcleo das mutações (Detalhe e painel do admin): sessão, chamada sem cache compartilhado,
 * mapeamento de erro único (`describeActionFailure`) e revalidação. Rejeições ficam nos testes
 * sem `mockReset` em beforeEach (quirk do Vitest com mock assíncrono rejeitando).
 */
const apiFetchMock = vi.fn();
vi.mock('@/lib/api/server', () => ({ apiFetch: (...args: unknown[]) => apiFetchMock(...args) }));
const getSessionMock = vi.fn();
vi.mock('@/lib/auth/session', () => ({ getSession: () => getSessionMock() }));
vi.mock('next/cache', () => ({ revalidateTag: vi.fn(), revalidatePath: vi.fn() }));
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

import { apiMutation, RESERVATION_TRANSITION } from './mutations';

const SESSION = { userId: 'u-1', role: 'ADMIN', accessToken: 'at.jwt' };
const BACK = '/admin/slots?date=2026-12-17';
const request = { path: '/slots/x', method: 'DELETE' as const, schema: z.undefined() };

beforeEach(() => {
  apiFetchMock.mockReset();
  getSessionMock.mockReset().mockResolvedValue(SESSION);
});

async function run<T>(fn: () => Promise<T>) {
  try {
    return { result: await fn() };
  } catch (error) {
    if (error instanceof RedirectSignal) return { redirectedTo: error.to };
    throw error;
  }
}

describe('apiMutation', () => {
  it('chama a API com o token e sem cache; sucesso revalida e devolve os dados', async () => {
    apiFetchMock.mockResolvedValue({ id: 's1' });
    const revalidate = vi.fn();
    const outcome = await apiMutation(
      { path: '/slots', method: 'POST', schema: z.object({ id: z.string() }), body: { a: 1 } },
      { back: BACK, revalidate },
    );
    expect(outcome).toEqual({ ok: true, data: { id: 's1' } });
    expect(apiFetchMock).toHaveBeenCalledWith('/slots', {
      method: 'POST',
      schema: expect.anything(),
      accessToken: 'at.jwt',
      body: { a: 1 },
      cache: 'no-store',
    });
    expect(revalidate).toHaveBeenCalledOnce();
  });

  it('sem sessão: login de sessão expirada voltando a `back`, sem chamar a API', async () => {
    getSessionMock.mockResolvedValue(null);
    expect(await run(() => apiMutation(request, { back: BACK, revalidate: vi.fn() }))).toEqual({
      redirectedTo: `/login?reason=expired&next=${encodeURIComponent(BACK)}`,
    });
    expect(apiFetchMock).not.toHaveBeenCalled();
  });

  it('sem sessão, modo "report" (rotas do BFF): devolve o login em vez de redirecionar', async () => {
    getSessionMock.mockResolvedValue(null);
    expect(
      await apiMutation(request, { back: BACK, revalidate: vi.fn(), unauthenticated: 'report' }),
    ).toEqual({
      ok: false,
      refresh: false,
      code: 'UNAUTHENTICATED',
      banner: { tone: 'error', title: 'Sua sessão expirou. Entre novamente para continuar.' },
      login: `/login?reason=expired&next=${encodeURIComponent(BACK)}`,
    });
    expect(apiFetchMock).not.toHaveBeenCalled();
  });

  it('caminhos das transições de reserva', () => {
    expect(RESERVATION_TRANSITION.confirm('r1').path).toBe('/reservations/r1/confirm');
    expect(RESERVATION_TRANSITION['check-in']('r1').path).toBe('/reservations/r1/checkin');
    expect(RESERVATION_TRANSITION.complete('r1').path).toBe('/reservations/r1/complete');
    expect(RESERVATION_TRANSITION.confirm('r1').method).toBe('PATCH');
  });
});
