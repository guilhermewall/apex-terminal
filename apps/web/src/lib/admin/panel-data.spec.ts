import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RESERVATION } from '@/lib/reservations/detail.fixtures';
import { board, DAY, H3, S_CHECKIN, S_COMPLETED, S_H3_FREE, S_PENDING } from './board.fixtures';

const apiFetch = vi.fn();
vi.mock('@/lib/api/server', () => ({ apiFetch: (...args: unknown[]) => apiFetch(...args) }));

import { loadPanel } from './panel-data';

// 17/12/2026 14:52 em São Paulo
const now = new Date('2026-12-17T17:52:00Z');
const session = { accessToken: 'tok' };

beforeEach(() => {
  apiFetch.mockReset();
});

describe('loadPanel', () => {
  it('sem seleção e novo slot: nada vai à API', async () => {
    expect(await loadPanel({ kind: 'none' }, board, session, { now })).toMatchObject({
      kind: 'new',
    });
    expect(
      await loadPanel(
        { kind: 'new', resourceId: H3, start: '15:00', end: '17:00' },
        board,
        session,
        { now },
      ),
    ).toMatchObject({ kind: 'new', resourceId: H3, start: '15:00', end: '17:00' });
    expect(apiFetch).not.toHaveBeenCalled();
  });

  it('slot livre: tudo vem do board', async () => {
    const model = await loadPanel({ kind: 'slot', slotId: S_H3_FREE }, board, session, { now });
    expect(model).toMatchObject({ kind: 'free', createdBy: 'Paulo Reis, 10 dez às 09:12' });
    expect(apiFetch).not.toHaveBeenCalled();
  });

  it('pendente: lista os pedidos do slot com o token e sem cache', async () => {
    apiFetch.mockResolvedValue({
      data: [{ ...RESERVATION, code: 'APX-5K1M' }],
      meta: { page: 1, pageSize: 50, total: 1, totalPages: 1 },
    });
    const model = await loadPanel({ kind: 'slot', slotId: S_PENDING }, board, session, { now });
    expect(model).toMatchObject({ kind: 'pending', title: '1 pedido para este horário' });
    const [path, options] = apiFetch.mock.calls[0]!;
    expect(path).toBe(`/reservations?slotId=${S_PENDING}&status=PENDING&pageSize=50`);
    expect(options).toMatchObject({ accessToken: 'tok', cache: 'no-store' });
  });

  it('com reserva: lê a reserva pelo reservationId do board', async () => {
    apiFetch.mockResolvedValue({ ...RESERVATION, id: 'r14', status: 'CHECKED_IN' });
    const model = await loadPanel({ kind: 'slot', slotId: S_CHECKIN }, board, session, { now });
    expect(model).toMatchObject({ kind: 'reservation', quickAction: 'complete' });
    const [path, options] = apiFetch.mock.calls[0]!;
    expect(path).toBe('/reservations/r14');
    expect(options).toMatchObject({ accessToken: 'tok', cache: 'no-store' });
  });

  it('concluída: só leitura', async () => {
    apiFetch.mockResolvedValue({ ...RESERVATION, id: 'r1', status: 'COMPLETED' });
    const model = await loadPanel({ kind: 'slot', slotId: S_COMPLETED }, board, session, { now });
    expect(model).toMatchObject({ kind: 'readOnly' });
    expect(apiFetch.mock.calls[0]![0]).toBe('/reservations/r1');
  });

  it('cancelado (R12): lê a cancelada mais recente e mostra o resumo só leitura', async () => {
    const cancelled = {
      ...board,
      resources: board.resources.map((entry) => ({
        ...entry,
        slots: entry.slots.map((s) =>
          s.id === S_COMPLETED ? { ...s, status: 'CANCELLED' as const, reservationId: 'r7' } : s,
        ),
      })),
    };
    apiFetch.mockResolvedValue({
      ...RESERVATION,
      id: 'r7',
      code: 'APX-8R6N',
      status: 'CANCELLED',
      partySize: 4,
      passenger: { ...RESERVATION.passenger, fullName: 'Fernando Lobo' },
    });
    const model = await loadPanel({ kind: 'slot', slotId: S_COMPLETED }, cancelled, session, {
      now,
    });
    expect(apiFetch.mock.calls[0]![0]).toBe('/reservations/r7');
    expect(model).toMatchObject({
      kind: 'readOnly',
      header: { label: 'Cancelada', tone: 'cancelled' },
      reservation: { passengerName: 'Fernando Lobo', pax: '4 pessoas', code: 'APX-8R6N' },
      note: 'Reserva cancelada. O horário volta a aceitar pedidos.',
    });
  });

  it('slot com status de reserva mas sem reservationId: aviso legível, sem chamar a API', async () => {
    const odd = {
      ...board,
      resources: board.resources.map((entry) => ({
        ...entry,
        slots: entry.slots.map((s) => (s.id === S_CHECKIN ? { ...s, reservationId: null } : s)),
      })),
    };
    const model = await loadPanel({ kind: 'slot', slotId: S_CHECKIN }, odd, session, { now });
    expect(model).toMatchObject({
      kind: 'unavailable',
      title: 'Não encontramos a reserva deste slot.',
    });
    expect(apiFetch).not.toHaveBeenCalled();
  });

  it('slot fora do board (a página já reconcilia): painel de novo slot', async () => {
    const model = await loadPanel(
      { kind: 'slot', slotId: '11111111-2222-4333-8444-555555555555' },
      board,
      session,
      { now },
    );
    expect(model).toMatchObject({ kind: 'new', date: DAY });
  });
});
