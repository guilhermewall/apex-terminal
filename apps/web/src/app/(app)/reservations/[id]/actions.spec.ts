import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/errors';
import { RESERVATION } from '@/lib/reservations/detail.fixtures';

const apiFetchMock = vi.fn();
vi.mock('@/lib/api/server', () => ({ apiFetch: (...args: unknown[]) => apiFetchMock(...args) }));
const getSessionMock = vi.fn();
vi.mock('@/lib/auth/session', () => ({ getSession: () => getSessionMock() }));
const revalidateTag = vi.fn();
const revalidatePath = vi.fn();
vi.mock('next/cache', () => ({
  revalidateTag: (tag: string) => revalidateTag(tag),
  revalidatePath: (path: string) => revalidatePath(path),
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

import { cancelAction, checkInAction, completeAction, confirmAction } from './actions';

const ID = RESERVATION.id;
const DETAIL = `/reservations/${ID}`;
const SESSION = { userId: 'u-1', role: 'AGENT', accessToken: 'at.jwt' };

beforeEach(() => {
  apiFetchMock.mockReset();
  revalidatePath.mockReset();
  revalidateTag.mockReset();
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

const expectRevalidatedAll = () => {
  expect(revalidatePath).toHaveBeenCalledWith('/reservations');
  expect(revalidatePath).toHaveBeenCalledWith(DETAIL);
  expect(revalidateTag).toHaveBeenCalledWith('slots');
};

describe('confirmAction', () => {
  it('PATCH /reservations/:id/confirm com o token; revalida detalhe, listagem e slots', async () => {
    apiFetchMock.mockResolvedValue({ ...RESERVATION, status: 'CONFIRMED', rejectedCount: 0 });
    expect(await confirmAction(ID)).toEqual({ ok: true });
    const [path, options] = apiFetchMock.mock.calls[0]!;
    expect(path).toBe(`/reservations/${ID}/confirm`);
    expect(options).toMatchObject({ method: 'PATCH', accessToken: 'at.jwt', cache: 'no-store' });
    expectRevalidatedAll();
  });

  it('rejectedCount > 0: aviso azul com o código e quantos foram recusados', async () => {
    apiFetchMock.mockResolvedValue({ ...RESERVATION, status: 'CONFIRMED', rejectedCount: 2 });
    expect(await confirmAction(ID)).toEqual({
      ok: true,
      banner: {
        tone: 'info',
        title: 'Reserva APX-9F1A confirmada. 2 pedidos recusados por conflito de horário.',
      },
    });
  });

  it('409 SLOT_ALREADY_BOOKED: banner com a mensagem da API e a reserva relida', async () => {
    apiFetchMock.mockRejectedValue(
      new ApiError({
        status: 409,
        code: 'SLOT_ALREADY_BOOKED',
        message: 'Este horário já tem uma reserva confirmada.',
      }),
    );
    expect(await confirmAction(ID)).toEqual({
      ok: false,
      banner: {
        tone: 'error',
        title: 'Este horário já tem uma reserva confirmada.',
        detail: 'A reserva abaixo já mostra a situação atual.',
      },
    });
    expect(revalidatePath).toHaveBeenCalledWith(DETAIL);
    expect(revalidatePath).toHaveBeenCalledWith('/reservations');
  });

  it('422 SLOT_ALREADY_STARTED (página aberta além do início): banner e releitura', async () => {
    apiFetchMock.mockRejectedValue(
      new ApiError({ status: 422, code: 'SLOT_ALREADY_STARTED', message: 'O horário já começou.' }),
    );
    const { result } = await run(() => confirmAction(ID));
    expect(result).toMatchObject({ ok: false, banner: { title: 'O horário já começou.' } });
    expect(revalidatePath).toHaveBeenCalledWith(DETAIL);
  });

  it('403 (VIEWER forçando a action): banner com a mensagem da API, sem revalidar', async () => {
    apiFetchMock.mockRejectedValue(
      new ApiError({
        status: 403,
        code: 'FORBIDDEN_ACTION',
        message: 'Seu papel não permite esta ação.',
      }),
    );
    expect(await confirmAction(ID)).toEqual({
      ok: false,
      banner: { tone: 'error', title: 'Seu papel não permite esta ação.' },
    });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it('rede: banner de tentar de novo, sem revalidar', async () => {
    apiFetchMock.mockRejectedValue(
      new ApiError({ status: 0, code: 'NETWORK_ERROR', message: 'x' }),
    );
    expect(await confirmAction(ID)).toMatchObject({
      ok: false,
      banner: { title: 'Não foi possível falar com o servidor.' },
    });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it('401: login de sessão expirada voltando ao detalhe', async () => {
    apiFetchMock.mockRejectedValue(
      new ApiError({ status: 401, code: 'TOKEN_EXPIRED', message: 'x' }),
    );
    expect(await run(() => confirmAction(ID))).toEqual({
      redirectedTo: `/login?reason=expired&next=${encodeURIComponent(DETAIL)}`,
    });
  });

  it('sem sessão: login, sem chamar a API', async () => {
    getSessionMock.mockResolvedValue(null);
    const { redirectedTo } = await run(() => confirmAction(ID));
    expect(redirectedTo).toMatch(/^\/login\?/);
    expect(apiFetchMock).not.toHaveBeenCalled();
  });

  it('id que não é UUID: banner de não encontrada, sem chamar a API', async () => {
    expect(await confirmAction('../../auth/logout')).toEqual({
      ok: false,
      banner: { tone: 'error', title: 'Reserva não encontrada.' },
    });
    expect(apiFetchMock).not.toHaveBeenCalled();
  });
});

describe('checkInAction e completeAction', () => {
  it('PATCH /checkin e /complete; revalidam', async () => {
    apiFetchMock.mockResolvedValue({ ...RESERVATION, status: 'CHECKED_IN' });
    expect(await checkInAction(ID)).toEqual({ ok: true });
    expect(apiFetchMock.mock.calls[0]![0]).toBe(`/reservations/${ID}/checkin`);
    expect(apiFetchMock.mock.calls[0]![1]).toMatchObject({ method: 'PATCH' });
    expectRevalidatedAll();

    apiFetchMock.mockResolvedValue({ ...RESERVATION, status: 'COMPLETED' });
    expect(await completeAction(ID)).toEqual({ ok: true });
    expect(apiFetchMock.mock.calls[1]![0]).toBe(`/reservations/${ID}/complete`);
  });

  it('422 CHECK_IN_WINDOW: banner com a mensagem da API', async () => {
    apiFetchMock.mockRejectedValue(
      new ApiError({
        status: 422,
        code: 'CHECK_IN_WINDOW',
        message: 'O check-in abre 2 h antes do início.',
      }),
    );
    expect(await checkInAction(ID)).toMatchObject({
      ok: false,
      banner: { title: 'O check-in abre 2 h antes do início.' },
    });
  });
});

describe('cancelAction', () => {
  const form = (reason?: string) => {
    const data = new FormData();
    if (reason !== undefined) data.set('reason', reason);
    return data;
  };

  it('DELETE /reservations/:id com o motivo aparado; revalida', async () => {
    apiFetchMock.mockResolvedValue({ ...RESERVATION, status: 'CANCELLED' });
    expect(await cancelAction(ID, { ok: false }, form('  Voo remarcado pelo operador. '))).toEqual({
      ok: true,
    });
    const [path, options] = apiFetchMock.mock.calls[0]!;
    expect(path).toBe(`/reservations/${ID}`);
    expect(options).toMatchObject({
      method: 'DELETE',
      body: { reason: 'Voo remarcado pelo operador.' },
      accessToken: 'at.jwt',
    });
    expectRevalidatedAll();
  });

  it('sem motivo: corpo vazio', async () => {
    apiFetchMock.mockResolvedValue({ ...RESERVATION, status: 'CANCELLED' });
    await cancelAction(ID, { ok: false }, form(''));
    expect(apiFetchMock.mock.calls[0]![1]).toMatchObject({ body: {} });
  });

  it('motivo com mais de 300 caracteres: erro no campo, sem chamar a API', async () => {
    expect(await cancelAction(ID, { ok: false }, form('a'.repeat(301)))).toEqual({
      ok: false,
      fieldError: 'O motivo pode ter no máximo 300 caracteres.',
    });
    expect(apiFetchMock).not.toHaveBeenCalled();
  });

  it('422 CANCELLATION_WINDOW_CLOSED: banner e a reserva relida', async () => {
    apiFetchMock.mockRejectedValue(
      new ApiError({
        status: 422,
        code: 'CANCELLATION_WINDOW_CLOSED',
        message: 'Cancelamentos fecham 4 h antes do início.',
      }),
    );
    expect(await cancelAction(ID, { ok: false }, form())).toMatchObject({
      ok: false,
      banner: { tone: 'error', title: 'Cancelamentos fecham 4 h antes do início.' },
    });
    expect(revalidatePath).toHaveBeenCalledWith(DETAIL);
  });
});
