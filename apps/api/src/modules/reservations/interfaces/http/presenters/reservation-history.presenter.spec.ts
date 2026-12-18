import { reservationHistoryResponse } from '@apex/contracts';
import { describe, expect, it } from 'vitest';
import { ReservationHistoryPresenter } from './reservation-history.presenter';

describe('ReservationHistoryPresenter', () => {
  it('mantém a ordem, converte datas para ISO e usa ator nulo nas ações do sistema', () => {
    const out = ReservationHistoryPresenter.toHttp([
      {
        id: 'h1',
        fromStatus: null,
        toStatus: 'PENDING',
        actor: { id: 'u1', name: 'Marina Alves' },
        actorKind: 'USER',
        reason: null,
        occurredAt: new Date('2026-12-17T12:00:00Z'),
      },
      {
        id: 'h2',
        fromStatus: 'PENDING',
        toStatus: 'CANCELLED',
        actor: null,
        actorKind: 'SYSTEM',
        reason: 'Conflito: slot confirmado para APX-ABCD',
        occurredAt: new Date('2026-12-17T13:00:00Z'),
      },
    ]);

    expect(reservationHistoryResponse.safeParse(out).success).toBe(true);
    expect(out.items.map((i) => i.id)).toEqual(['h1', 'h2']);
    expect(out.items[0]).toMatchObject({
      actor: { id: 'u1', name: 'Marina Alves' },
      occurredAt: '2026-12-17T12:00:00.000Z',
    });
    expect(out.items[1]).toMatchObject({ actor: null, actorKind: 'SYSTEM' });
  });

  it('lista vazia vira items []', () => {
    expect(ReservationHistoryPresenter.toHttp([])).toEqual({ items: [] });
  });
});
