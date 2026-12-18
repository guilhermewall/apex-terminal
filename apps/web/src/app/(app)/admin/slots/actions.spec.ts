import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AURORA, at, H3, S_H3_FREE } from '@/lib/admin/board.fixtures';

/*
 * Actions do painel do admin, caminho feliz e validação local. As rejeições da API estão em
 * actions.errors.spec.ts (sem `mockReset` em beforeEach: quirk do Vitest com mock que rejeita).
 */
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
  constructor(
    readonly to: string,
    readonly type?: string,
  ) {
    super(`NEXT_REDIRECT:${to}`);
  }
}
vi.mock('next/navigation', () => ({
  redirect: (to: string, type?: string) => {
    throw new RedirectSignal(to, type);
  },
  unstable_rethrow: (error: unknown) => {
    if (error instanceof RedirectSignal) throw error;
  },
  RedirectType: { push: 'push', replace: 'replace' },
}));

import {
  checkInAction,
  completeAction,
  confirmRequestAction,
  createSlotAction,
  removeSlotAction,
} from './actions';

const DAY = '2026-12-17';
const RESV = 'c0000000-0000-4000-8000-000000000001';
const SESSION = { userId: 'u-1', role: 'ADMIN', accessToken: 'at.jwt' };
const INITIAL = { ok: true } as const;

const form = (fields: Record<string, string>) => {
  const data = new FormData();
  for (const [k, v] of Object.entries(fields)) data.set(k, v);
  return data;
};

async function run<T>(fn: () => Promise<T>) {
  try {
    return { result: await fn() };
  } catch (error) {
    if (error instanceof RedirectSignal) return { redirectedTo: error.to, type: error.type };
    throw error;
  }
}

beforeEach(() => {
  apiFetchMock.mockReset();
  revalidatePath.mockReset();
  revalidateTag.mockReset();
  getSessionMock.mockReset().mockResolvedValue(SESSION);
});

const expectBoardRevalidated = () => {
  expect(revalidateTag).toHaveBeenCalledWith('slots');
  expect(revalidatePath).toHaveBeenCalledWith('/admin/slots');
};

describe('createSlotAction', () => {
  const fields = { date: DAY, resourceId: H3, start: '22:00', end: '23:59' };

  it('POST /slots com o corpo do contrato (23:59 de SP = 02:59Z); abre o slot criado', async () => {
    apiFetchMock.mockResolvedValue({
      id: 'd0000000-0000-4000-8000-000000000001',
      resourceId: H3,
      startsAt: at('22:00'),
      endsAt: '2026-12-18T02:59:00.000Z',
    });
    // Sem redirect (R13): o cliente navega para `href` (contorno da região com chave).
    expect(await run(() => createSlotAction(INITIAL, form(fields)))).toEqual({
      result: {
        ok: true,
        href: `/admin/slots?date=${DAY}&slot=d0000000-0000-4000-8000-000000000001`,
      },
    });
    const [path, options] = apiFetchMock.mock.calls[0]!;
    expect(path).toBe('/slots');
    expect(options).toMatchObject({
      method: 'POST',
      accessToken: 'at.jwt',
      cache: 'no-store',
      body: { resourceId: H3, startsAt: at('22:00'), endsAt: '2026-12-18T02:59:00.000Z' },
    });
    expectBoardRevalidated();
  });

  it('fim antes do início: a frase do protótipo, sem chamar a API', async () => {
    expect(
      await createSlotAction(INITIAL, form({ ...fields, start: '17:00', end: '15:00' })),
    ).toEqual({
      ok: false,
      banner: { tone: 'error', title: 'O fim precisa ser depois do início.' },
    });
    expect(apiFetchMock).not.toHaveBeenCalled();
  });

  it('sem sessão: login voltando ao novo slot, sem chamar a API', async () => {
    getSessionMock.mockResolvedValue(null);
    const { redirectedTo } = await run(() => createSlotAction(INITIAL, form(fields)));
    expect(redirectedTo).toBe(
      `/login?reason=expired&next=${encodeURIComponent(
        `/admin/slots?date=${DAY}&resource=${H3}&start=22:00&end=23:59`,
      )}`,
    );
    expect(apiFetchMock).not.toHaveBeenCalled();
  });
});

describe('removeSlotAction', () => {
  const fields = { date: DAY, slotId: S_H3_FREE, resourceId: H3, start: '14:00', end: '16:00' };

  it('DELETE /slots/:id; volta ao novo slot com o mesmo recurso e horário e a nota', async () => {
    apiFetchMock.mockResolvedValue(undefined);
    expect(await run(() => removeSlotAction(INITIAL, form(fields)))).toEqual({
      result: {
        ok: true,
        href: `/admin/slots?date=${DAY}&resource=${H3}&start=14:00&end=16:00&note=removed`,
      },
    });
    const [path, options] = apiFetchMock.mock.calls[0]!;
    expect(path).toBe(`/slots/${S_H3_FREE}`);
    expect(options).toMatchObject({ method: 'DELETE', accessToken: 'at.jwt' });
    expectBoardRevalidated();
  });

  it('campos escondidos adulterados: banner, sem chamar a API', async () => {
    expect(await removeSlotAction(INITIAL, form({ ...fields, slotId: '../x' }))).toMatchObject({
      ok: false,
      banner: { title: 'Não encontramos este slot. Atualize o mapa e tente de novo.' },
    });
    expect(apiFetchMock).not.toHaveBeenCalled();
  });
});

describe('confirmRequestAction', () => {
  const fields = { date: DAY, slotId: S_H3_FREE, reservationId: RESV };

  it('PATCH /confirm; o painel vira a reserva com o aviso e o nº de recusados da API', async () => {
    apiFetchMock.mockResolvedValue({ code: 'APX-5K1M', rejectedCount: 2 });
    expect(await run(() => confirmRequestAction(INITIAL, form(fields)))).toEqual({
      result: {
        ok: true,
        href: `/admin/slots?date=${DAY}&slot=${S_H3_FREE}&note=confirmed&rejected=2`,
      },
    });
    expect(apiFetchMock.mock.calls[0]![0]).toBe(`/reservations/${RESV}/confirm`);
    expect(apiFetchMock.mock.calls[0]![1]).toMatchObject({ method: 'PATCH', cache: 'no-store' });
    expectBoardRevalidated();
    expect(revalidatePath).toHaveBeenCalledWith('/reservations');
    expect(revalidatePath).toHaveBeenCalledWith(`/reservations/${RESV}`);
  });
});

describe('checkInAction e completeAction (ação rápida)', () => {
  const fields = { date: DAY, slotId: S_H3_FREE, reservationId: RESV };

  it('PATCH /checkin e /complete; revalidam o mapa e a reserva, sem aviso', async () => {
    apiFetchMock.mockResolvedValue({ id: RESV, status: 'CHECKED_IN' });
    expect(await checkInAction(INITIAL, form(fields))).toEqual({ ok: true });
    expect(apiFetchMock.mock.calls[0]![0]).toBe(`/reservations/${RESV}/checkin`);
    expectBoardRevalidated();
    expect(revalidatePath).toHaveBeenCalledWith(`/reservations/${RESV}`);

    apiFetchMock.mockResolvedValue({ id: RESV, status: 'COMPLETED' });
    expect(await completeAction(INITIAL, form(fields))).toEqual({ ok: true });
    expect(apiFetchMock.mock.calls[1]![0]).toBe(`/reservations/${RESV}/complete`);
  });

  it('reserva que não é UUID: banner, sem chamar a API', async () => {
    expect(
      await checkInAction(INITIAL, form({ ...fields, reservationId: AURORA.slice(0, 8) })),
    ).toMatchObject({ ok: false });
    expect(apiFetchMock).not.toHaveBeenCalled();
  });
});
