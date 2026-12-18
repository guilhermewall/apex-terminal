import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/errors';
import { H3, S_H3_FREE } from '@/lib/admin/board.fixtures';

/* Rejeições da API nas actions do painel; sem `mockReset` em beforeEach (quirk do Vitest). */
const apiFetchMock = vi.fn();
vi.mock('@/lib/api/server', () => ({ apiFetch: (...args: unknown[]) => apiFetchMock(...args) }));
const session = { userId: 'u-1', role: 'ADMIN', accessToken: 'at.jwt' };
vi.mock('@/lib/auth/session', () => ({ getSession: async () => session }));
const revalidatePath = vi.fn();
vi.mock('next/cache', () => ({
  revalidateTag: vi.fn(),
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
  RedirectType: { push: 'push', replace: 'replace' },
}));

import { checkInAction, confirmRequestAction, createSlotAction, removeSlotAction } from './actions';

const DAY = '2026-12-17';
const RESV = 'c0000000-0000-4000-8000-000000000001';
const INITIAL = { ok: true } as const;
const MAP = 'O mapa já mostra a situação atual.';
const form = (fields: Record<string, string>) => {
  const data = new FormData();
  for (const [k, v] of Object.entries(fields)) data.set(k, v);
  return data;
};
const fail = (status: number, code: string, message: string) =>
  apiFetchMock.mockImplementationOnce(async () => {
    throw new ApiError({ status, code: code as never, message });
  });
const reservationFields = { date: DAY, slotId: S_H3_FREE, reservationId: RESV };

describe('createSlotAction: falhas', () => {
  const fields = { date: DAY, resourceId: H3, start: '15:00', end: '17:00' };

  it('409 SLOT_OVERLAP: banner com o código (o formulário troca pela frase do protótipo) e relê', async () => {
    revalidatePath.mockClear();
    fail(409, 'SLOT_OVERLAP', 'O recurso já tem um slot que se sobrepõe a esta janela.');
    expect(await createSlotAction(INITIAL, form(fields))).toEqual({
      ok: false,
      code: 'SLOT_OVERLAP',
      refresh: true,
      banner: {
        tone: 'error',
        title: 'O recurso já tem um slot que se sobrepõe a esta janela.',
        detail: MAP,
      },
      // A janela enviada vira a seleção da URL: sem seleção, a sugestão relida mudaria de horário
      // e o banner (preso a esta janela) sumiria.
      href: `/admin/slots?date=${DAY}&resource=${H3}&start=15:00&end=17:00`,
      feedbackKey: `new:${H3}:15:00-17:00`,
    });
    expect(revalidatePath).toHaveBeenCalledWith('/admin/slots');
  });

  it('rede: banner sem releitura e sem navegar', async () => {
    fail(0, 'NETWORK_ERROR', 'x');
    const result = await createSlotAction(INITIAL, form(fields));
    expect(result).toMatchObject({ ok: false, refresh: false });
    expect(result).not.toHaveProperty('href');
  });
});

describe('removeSlotAction: falhas (tweak removerFalha, AdminSlots.dc.html:164)', () => {
  const fields = { date: DAY, slotId: S_H3_FREE, resourceId: H3, start: '14:00', end: '16:00' };

  it('409 SLOT_HAS_RESERVATIONS: o banner literal do protótipo, e o mapa relido', async () => {
    revalidatePath.mockClear();
    fail(409, 'SLOT_HAS_RESERVATIONS', 'O slot tem reservas ativas.');
    expect(await removeSlotAction(INITIAL, form(fields))).toEqual({
      ok: false,
      code: 'SLOT_HAS_RESERVATIONS',
      refresh: true,
      banner: { tone: 'error', title: 'Este slot tem reservas ativas e não pode ser removido.' },
    });
    expect(revalidatePath).toHaveBeenCalledWith('/admin/slots');
  });

  it('404 SLOT_NOT_FOUND (removido por outra pessoa): o painel de novo slot com o banner', async () => {
    fail(404, 'SLOT_NOT_FOUND', 'Slot não encontrado.');
    expect(await removeSlotAction(INITIAL, form(fields))).toEqual({
      ok: false,
      code: 'SLOT_NOT_FOUND',
      refresh: true,
      banner: { tone: 'error', title: 'Slot não encontrado.', detail: MAP },
      href: `/admin/slots?date=${DAY}&resource=${H3}&start=14:00&end=16:00`,
      feedbackKey: `new:${H3}:14:00-16:00`,
    });
  });

  it('rede: o mesmo banner com o texto de rede, sem reler', async () => {
    revalidatePath.mockClear();
    fail(0, 'NETWORK_ERROR', 'x');
    expect(await removeSlotAction(INITIAL, form(fields))).toMatchObject({
      ok: false,
      refresh: false,
      banner: { title: 'Não foi possível falar com o servidor.' },
    });
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});

describe('confirmRequestAction: pedido já resolvido por outra pessoa (Foco de revisão 3)', () => {
  it('409: banner do mapeamento existente e o board relido', async () => {
    revalidatePath.mockClear();
    fail(409, 'SLOT_ALREADY_BOOKED', 'Outra reserva já ocupa este horário.');
    expect(await confirmRequestAction(INITIAL, form(reservationFields))).toEqual({
      ok: false,
      code: 'SLOT_ALREADY_BOOKED',
      refresh: true,
      banner: { tone: 'error', title: 'Outra reserva já ocupa este horário.', detail: MAP },
    });
    expect(revalidatePath).toHaveBeenCalledWith('/admin/slots');
    expect(revalidatePath).toHaveBeenCalledWith(`/reservations/${RESV}`);
  });

  it('422 (pedido recusado nesse meio-tempo): banner e releitura', async () => {
    revalidatePath.mockClear();
    fail(422, 'INVALID_STATUS_TRANSITION', 'A reserva não pode ir de Cancelada para Confirmada.');
    expect(await confirmRequestAction(INITIAL, form(reservationFields))).toMatchObject({
      ok: false,
      refresh: true,
      banner: { title: 'A reserva não pode ir de Cancelada para Confirmada.', detail: MAP },
    });
    expect(revalidatePath).toHaveBeenCalledWith('/admin/slots');
  });
});

describe('AGENT forçando uma action do painel', () => {
  it('a action só exige sessão; a API recusa com 403 e o painel mostra o banner', async () => {
    session.role = 'AGENT';
    revalidatePath.mockClear();
    fail(403, 'FORBIDDEN_ACTION', 'Seu papel não permite esta ação.');
    expect(await checkInAction(INITIAL, form(reservationFields))).toEqual({
      ok: false,
      code: 'FORBIDDEN_ACTION',
      refresh: false,
      banner: { tone: 'error', title: 'Seu papel não permite esta ação.' },
    });
    expect(apiFetchMock).toHaveBeenLastCalledWith(
      `/reservations/${RESV}/checkin`,
      expect.objectContaining({ accessToken: 'at.jwt' }),
    );
    expect(revalidatePath).not.toHaveBeenCalled();
    session.role = 'ADMIN';
  });
});
