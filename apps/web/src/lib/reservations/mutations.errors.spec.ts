import { z } from 'zod';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/errors';

/* Rejeições do núcleo, num arquivo sem `mockReset` em beforeEach (quirk do Vitest). */
const apiFetchMock = vi.fn();
vi.mock('@/lib/api/server', () => ({ apiFetch: (...args: unknown[]) => apiFetchMock(...args) }));
vi.mock('@/lib/auth/session', () => ({
  getSession: async () => ({ userId: 'u-1', role: 'AGENT', accessToken: 'at.jwt' }),
}));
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

import { apiMutation } from './mutations';

const BACK = '/admin/slots?date=2026-12-17';
const request = { path: '/slots/x', method: 'DELETE' as const, schema: z.undefined() };
const fail = (status: number, code: string, message = 'Mensagem da API.') =>
  apiFetchMock.mockImplementationOnce(async () => {
    throw new ApiError({ status, code: code as never, message });
  });

describe('apiMutation: falhas', () => {
  it('409: banner com a mensagem da API, o detalhe de releitura e revalida', async () => {
    fail(409, 'SLOT_HAS_RESERVATIONS', 'O slot tem reservas ativas.');
    const revalidate = vi.fn();
    expect(
      await apiMutation(request, {
        back: BACK,
        revalidate,
        refreshDetail: 'O mapa já mostra a situação atual.',
      }),
    ).toEqual({
      ok: false,
      code: 'SLOT_HAS_RESERVATIONS',
      refresh: true,
      banner: {
        tone: 'error',
        title: 'O slot tem reservas ativas.',
        detail: 'O mapa já mostra a situação atual.',
      },
    });
    expect(revalidate).toHaveBeenCalledOnce();
  });

  it('sem refreshDetail: o texto do Detalhe (o mapeamento é um só)', async () => {
    fail(422, 'SLOT_ALREADY_STARTED', 'O horário já começou.');
    expect(await apiMutation(request, { back: BACK, revalidate: vi.fn() })).toMatchObject({
      banner: { detail: 'A reserva abaixo já mostra a situação atual.' },
    });
  });

  it('403 (AGENT numa action de ADMIN): banner da API, sem revalidar', async () => {
    fail(403, 'FORBIDDEN_ACTION', 'Seu papel não permite esta ação.');
    const revalidate = vi.fn();
    expect(await apiMutation(request, { back: BACK, revalidate })).toEqual({
      ok: false,
      code: 'FORBIDDEN_ACTION',
      refresh: false,
      banner: { tone: 'error', title: 'Seu papel não permite esta ação.' },
    });
    expect(revalidate).not.toHaveBeenCalled();
  });

  it('rede: banner de tentar de novo, sem revalidar', async () => {
    fail(0, 'NETWORK_ERROR', 'x');
    const revalidate = vi.fn();
    expect(await apiMutation(request, { back: BACK, revalidate })).toMatchObject({
      ok: false,
      refresh: false,
      banner: { title: 'Não foi possível falar com o servidor.' },
    });
    expect(revalidate).not.toHaveBeenCalled();
  });

  it('401: login de sessão expirada voltando a `back`', async () => {
    fail(401, 'TOKEN_EXPIRED', 'x');
    await expect(apiMutation(request, { back: BACK, revalidate: vi.fn() })).rejects.toMatchObject({
      to: `/login?reason=expired&next=${encodeURIComponent(BACK)}`,
    });
  });

  it('401 no modo "report": o login no resultado, sem redirect', async () => {
    fail(401, 'TOKEN_EXPIRED', 'x');
    expect(
      await apiMutation(request, { back: BACK, revalidate: vi.fn(), unauthenticated: 'report' }),
    ).toMatchObject({
      ok: false,
      code: 'UNAUTHENTICATED',
      login: `/login?reason=expired&next=${encodeURIComponent(BACK)}`,
    });
  });

  it('erro que não é da API sobe (vira a tela de erro)', async () => {
    apiFetchMock.mockImplementationOnce(async () => {
      throw new TypeError('bug');
    });
    await expect(apiMutation(request, { back: BACK, revalidate: vi.fn() })).rejects.toThrow('bug');
  });
});
