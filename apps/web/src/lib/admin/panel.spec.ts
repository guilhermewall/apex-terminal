import type { ReservationResponse } from '@apex/contracts';
import { describe, expect, it } from 'vitest';
import { RESERVATION } from '@/lib/reservations/detail.fixtures';
import {
  AURORA,
  board,
  DAY,
  H3,
  S_CHECKIN,
  S_COMPLETED,
  S_FREE,
  S_H3_FREE,
  S_PENDING,
} from './board.fixtures';
import { toProposalBoard } from './board';
import {
  freePanel,
  newPanel,
  panelWithNotice,
  paxLabel,
  pendingPanel,
  reservationPanel,
  selectionKey,
  slotContext,
  unavailablePanel,
} from './panel';

// 17/12/2026 14:52 em São Paulo
const now = new Date('2026-12-17T17:52:00Z');
const ctx = (slotId: string) => {
  const found = slotContext(board, slotId, now);
  if (!found) throw new Error('slot fora do board');
  return found;
};

const request = ({
  name,
  ...over
}: Partial<ReservationResponse> & { name?: string }): ReservationResponse => {
  const passenger = over.passenger ?? RESERVATION.passenger;
  return {
    ...RESERVATION,
    ...over,
    passenger: { ...passenger, fullName: name ?? passenger.fullName },
  };
};

describe('selectionKey', () => {
  it('identidade da seleção, sem a data', () => {
    expect(selectionKey({ kind: 'none' })).toBe('none');
    expect(selectionKey({ kind: 'slot', slotId: 'x' })).toBe('slot:x');
    expect(selectionKey({ kind: 'new', resourceId: 'r', start: '10:00', end: '11:00' })).toBe(
      'new:r:10:00-11:00',
    );
    expect(selectionKey({ kind: 'new', resourceId: null, start: '10:00', end: '11:00' })).toBe(
      'new::10:00-11:00',
    );
  });
});

describe('slotContext', () => {
  it('acha o slot e o recurso no board; null fora dele', () => {
    const found = ctx(S_H3_FREE);
    expect(found.resource.name).toBe('Hangar 3');
    expect(found.slot.id).toBe(S_H3_FREE);
    expect(slotContext(board, '11111111-2222-4333-8444-555555555555', now)).toBeNull();
  });
});

describe('newPanel', () => {
  it('novo slot da URL: recurso, data e horários pré-preenchidos', () => {
    const model = newPanel(
      board,
      { kind: 'new', resourceId: H3, start: '15:00', end: '17:00' },
      { now },
    );
    expect(model).toEqual({
      kind: 'new',
      date: DAY,
      resourceId: H3,
      resourceName: 'Hangar 3',
      start: '15:00',
      end: '17:00',
      resources: [
        { id: AURORA, name: 'Sala VIP Aurora' },
        { id: H3, name: 'Hangar 3' },
      ],
      board: toProposalBoard(board),
      now: now.toISOString(),
    });
  });

  it('novo slot sem recurso: o primeiro do board (como o mapa)', () => {
    const model = newPanel(
      board,
      { kind: 'new', resourceId: null, start: '10:00', end: '11:00' },
      { now },
    );
    expect(model).toMatchObject({ resourceId: AURORA, resourceName: 'Sala VIP Aurora' });
  });

  it('sem seleção (desktop): o recurso em foco na primeira hora cheia livre e futura', () => {
    const model = newPanel(board, { kind: 'none' }, { focusResourceId: H3, now });
    // 14:52 agora; 15:00–16:00 cruza o slot livre das 14:00–16:00 do Hangar 3
    expect(model).toMatchObject({ resourceId: H3, start: '16:00', end: '17:00' });
  });

  it('sem seleção e sem foco: o primeiro recurso', () => {
    expect(newPanel(board, { kind: 'none' }, { now })).toMatchObject({ resourceId: AURORA });
  });

  it('board sem recursos: nenhum recurso, sem quebrar', () => {
    expect(newPanel({ date: DAY, resources: [] }, { kind: 'none' }, { now })).toMatchObject({
      kind: 'new',
      resourceId: null,
      resourceName: null,
      resources: [],
    });
  });
});

describe('freePanel', () => {
  it('"Slot livre", capacidade, data, criador e o link de criar reserva', () => {
    const model = freePanel(ctx(S_H3_FREE));
    expect(model).toEqual({
      kind: 'free',
      slotId: S_H3_FREE,
      date: DAY,
      resourceId: H3,
      header: {
        label: 'Slot livre',
        tone: 'free',
        resourceName: 'Hangar 3',
        start: '14:00',
        end: '16:00',
        newSlotHref: `/admin/slots?date=${DAY}&resource=${H3}&start=16:00&end=17:00`,
      },
      capacity: '1 aeronave, até Global 7500',
      day: 'Qui, 17 dez',
      createdBy: 'Paulo Reis, 10 dez às 09:12',
      createReservationHref: `/reservations/new?slotId=${S_H3_FREE}`,
    });
  });

  it('capacidade em pessoas na sala', () => {
    expect(freePanel(ctx(S_FREE)).capacity).toBe('Até 12 pessoas');
  });
});

describe('paxLabel', () => {
  it('pessoas, aeronave no hangar, ou nada', () => {
    expect(paxLabel(4, 'VIP_LOUNGE', null)).toBe('4 pessoas');
    expect(paxLabel(1, 'GATE', 'PR-X')).toBe('1 pessoa');
    expect(paxLabel(null, 'HANGAR', 'PR-CHR')).toBe('Aeronave PR-CHR');
    expect(paxLabel(null, 'FUEL', null)).toBeNull();
  });
});

describe('pendingPanel', () => {
  it('título no plural e uma linha por pedido (nome, pessoas, código, hora do pedido)', () => {
    const items = [
      request({
        id: 'q1',
        code: 'APX-5K1M',
        partySize: 4,
        createdAt: '2026-12-16T21:02:00.000Z',
        name: 'Otávio Mendes',
      }),
      request({
        id: 'q2',
        code: 'APX-7T3P',
        partySize: 10,
        createdAt: '2026-12-16T22:40:00.000Z',
        name: 'Camila Duarte',
      }),
    ];
    const model = pendingPanel(ctx(S_PENDING), { items, total: 2 });
    expect(model.kind).toBe('pending');
    expect(model.header).toMatchObject({ label: 'Pendente', tone: 'pending' });
    expect(model.title).toBe('2 pedidos para este horário');
    expect(model.requests).toEqual([
      {
        id: 'q1',
        name: 'Otávio Mendes',
        pax: '4 pessoas',
        code: 'APX-5K1M',
        requestedAt: '16 dez, 18:02',
        expired: false,
      },
      {
        id: 'q2',
        name: 'Camila Duarte',
        pax: '10 pessoas',
        code: 'APX-7T3P',
        requestedAt: '16 dez, 19:40',
        expired: false,
      },
    ]);
    expect(model.note).toBe(
      'Cada slot aceita uma reserva confirmada: confirmar um pedido recusa os outros por conflito.',
    );
  });

  it('pedidos vencidos (isExpired da API: o slot já começou): marcados, e a regra vira o aviso de leitura', () => {
    const items = [
      request({ id: 'q1', code: 'APX-EXP2', isExpired: true }),
      request({ id: 'q2', code: 'APX-EXP3', isExpired: true }),
    ];
    const model = pendingPanel(ctx(S_PENDING), { items, total: 2 });
    expect(model.requests.map((r) => r.expired)).toEqual([true, true]);
    expect(model.title).toBe('2 pedidos para este horário');
    expect(model.note).toBe(
      'Este horário já começou: os pedidos expiraram e não podem mais ser confirmados.',
    );
  });

  it('só parte dos pedidos vencida: cada um com a sua marca, e a regra de conflito continua', () => {
    const items = [request({ id: 'q1', isExpired: true }), request({ id: 'q2', isExpired: false })];
    const model = pendingPanel(ctx(S_PENDING), { items, total: 2 });
    expect(model.requests.map((r) => r.expired)).toEqual([true, false]);
    expect(model.note).toBe(
      'Cada slot aceita uma reserva confirmada: confirmar um pedido recusa os outros por conflito.',
    );
  });

  it('singular; hangar mostra a aeronave', () => {
    const items = [
      request({
        id: 'q1',
        partySize: null,
        resource: { ...RESERVATION.resource, type: 'HANGAR' },
        passenger: { ...RESERVATION.passenger, aircraftRegistration: 'PR-CHR' },
      }),
    ];
    const model = pendingPanel(ctx(S_PENDING), { items, total: 1 });
    expect(model.title).toBe('1 pedido para este horário');
    expect(model.requests[0]?.pax).toBe('Aeronave PR-CHR');
  });

  it('o título conta o total da API, mesmo além da página', () => {
    expect(pendingPanel(ctx(S_PENDING), { items: [request({})], total: 60 }).title).toBe(
      '60 pedidos para este horário',
    );
  });

  it('nenhum pedido (resolvidos agora há pouco): título próprio, lista vazia', () => {
    const model = pendingPanel(ctx(S_PENDING), { items: [], total: 0 });
    expect(model.title).toBe('Nenhum pedido pendente neste horário');
    expect(model.requests).toEqual([]);
  });
});

describe('reservationPanel', () => {
  const r = (status: ReservationResponse['status'], over: Partial<ReservationResponse> = {}) =>
    request({ id: 'res-1', code: 'APX-3M8D', status, name: 'Ricardo Tavares', ...over });

  it('confirmada: resumo, ação rápida de check-in e o link da reserva completa', () => {
    const model = reservationPanel(ctx(S_CHECKIN), r('CONFIRMED', { partySize: 8 }));
    expect(model).toEqual({
      kind: 'reservation',
      slotId: S_CHECKIN,
      date: DAY,
      header: expect.objectContaining({
        label: 'Confirmada',
        tone: 'confirmed',
        resourceName: 'Hangar 3',
        start: '11:00',
        end: '13:00',
      }),
      reservation: {
        id: 'res-1',
        code: 'APX-3M8D',
        passengerName: 'Ricardo Tavares',
        pax: '8 pessoas',
        href: '/reservations/res-1',
      },
      quickAction: 'check-in',
    });
  });

  it('check-in feito: ação rápida de concluir; aeronave no hangar', () => {
    const model = reservationPanel(
      ctx(S_CHECKIN),
      r('CHECKED_IN', {
        partySize: null,
        resource: { ...RESERVATION.resource, type: 'HANGAR' },
        passenger: {
          ...RESERVATION.passenger,
          fullName: 'Ricardo Tavares',
          aircraftRegistration: 'PS-RTV',
        },
      }),
    );
    expect(model).toMatchObject({
      kind: 'reservation',
      header: { label: 'Check-in feito', tone: 'checked-in' },
      quickAction: 'complete',
      reservation: { pax: 'Aeronave PS-RTV' },
    });
  });

  it('sem pessoas nem aeronave: travessão', () => {
    const model = reservationPanel(
      ctx(S_CHECKIN),
      r('CONFIRMED', {
        partySize: null,
        passenger: { ...RESERVATION.passenger, aircraftRegistration: null },
      }),
    );
    expect(model).toMatchObject({ reservation: { pax: '—' } });
  });

  it('concluída: só leitura com a nota do protótipo', () => {
    expect(reservationPanel(ctx(S_COMPLETED), r('COMPLETED'))).toMatchObject({
      kind: 'readOnly',
      header: { label: 'Concluída', tone: 'completed' },
      note: 'Atendimento concluído. Esta reserva não aceita mais mudanças.',
    });
  });

  it('cancelada: só leitura com a nota do protótipo', () => {
    expect(reservationPanel(ctx(S_COMPLETED), r('CANCELLED'))).toMatchObject({
      kind: 'readOnly',
      header: { label: 'Cancelada', tone: 'cancelled' },
      note: 'Reserva cancelada. O horário volta a aceitar pedidos.',
    });
  });

  it('pendente (o board ficou para trás): resumo sem ação rápida', () => {
    expect(reservationPanel(ctx(S_CHECKIN), r('PENDING'))).toMatchObject({
      kind: 'reservation',
      quickAction: null,
    });
  });
});

describe('unavailablePanel', () => {
  it('rede: aviso com "Tentar novamente" para a mesma seleção', () => {
    expect(unavailablePanel(ctx(S_PENDING), 'network')).toMatchObject({
      kind: 'unavailable',
      slotId: S_PENDING,
      header: { label: 'Pendente', resourceName: 'Sala VIP Aurora' },
      title: 'Não foi possível carregar os detalhes deste slot.',
      detail: 'Tente de novo em alguns segundos.',
      retryLabel: 'Tentar novamente',
      retryHref: `/admin/slots?date=${DAY}&slot=${S_PENDING}`,
    });
  });

  it('reserva não encontrada: mensagem legível', () => {
    expect(unavailablePanel(ctx(S_CHECKIN), 'not-found')).toMatchObject({
      title: 'Não encontramos a reserva deste slot.',
      detail: 'Ela pode ter mudado agora há pouco. Atualize o mapa para ver a situação atual.',
      retryLabel: 'Atualizar',
    });
  });
});

describe('pendingPanel: o dia do slot (campo escondido do Confirmar)', () => {
  it('leva a data do board', () => {
    expect(pendingPanel(ctx(S_PENDING), { items: [], total: 0 }).date).toBe(DAY);
  });
});

describe('panelWithNotice (aviso de sucesso que veio pela URL)', () => {
  const removedHere = newPanel(
    board,
    { kind: 'new', resourceId: H3, start: '14:00', end: '16:00' },
    { now },
  );

  it('removido: a nota verde no painel de novo slot, com o recurso e o horário dele', () => {
    expect(panelWithNotice(removedHere, { kind: 'removed' }, board)).toMatchObject({
      notice: 'Slot das 14:00 às 16:00 removido do Hangar 3.',
    });
    const lounge = newPanel(
      board,
      { kind: 'new', resourceId: AURORA, start: '13:00', end: '14:00' },
      { now },
    );
    expect(panelWithNotice(lounge, { kind: 'removed' }, board)).toMatchObject({
      notice: 'Slot das 13:00 às 14:00 removido da Sala VIP Aurora.',
    });
  });

  it('confirmado: o aviso azul com o código da reserva e os recusados', () => {
    const confirmed = reservationPanel(
      ctx(S_CHECKIN),
      request({ code: 'APX-5K1M', status: 'CONFIRMED' }),
    );
    expect(panelWithNotice(confirmed, { kind: 'confirmed', rejected: 2 }, board)).toMatchObject({
      notice: 'Reserva APX-5K1M confirmada. 2 pedidos recusados por conflito de horário.',
    });
    expect(panelWithNotice(confirmed, { kind: 'confirmed', rejected: 1 }, board)).toMatchObject({
      notice: 'Reserva APX-5K1M confirmada. 1 pedido recusado por conflito de horário.',
    });
    expect(panelWithNotice(confirmed, { kind: 'confirmed', rejected: 0 }, board)).toMatchObject({
      notice: 'Reserva APX-5K1M confirmada.',
    });
  });

  it('aviso que não combina com o painel (URL velha ou montada à mão): ignorado', () => {
    const checkedIn = reservationPanel(ctx(S_CHECKIN), request({ status: 'CHECKED_IN' }));
    expect(panelWithNotice(checkedIn, { kind: 'confirmed', rejected: 0 }, board)).toBe(checkedIn);
    expect(panelWithNotice(removedHere, { kind: 'confirmed', rejected: 0 }, board)).toBe(
      removedHere,
    );
    expect(panelWithNotice(removedHere, null, board)).toBe(removedHere);
    const free = freePanel(ctx(S_H3_FREE));
    expect(panelWithNotice(free, { kind: 'removed' }, board)).toBe(free);
  });
});
