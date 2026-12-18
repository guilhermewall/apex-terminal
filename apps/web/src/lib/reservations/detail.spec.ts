import type { ReservationHistoryResponse } from '@apex/contracts';
import { describe, expect, it } from 'vitest';
import {
  cancelDialogCopy,
  describeActionFailure,
  readCancelReason,
  readOnlyNote,
  confirmedNotice,
  rejectedNotice,
  showActionBar,
  toDetailView,
  toHistoryItems,
} from './detail';
import { RESERVATION } from './detail.fixtures';

type HistoryItemIn = ReservationHistoryResponse['items'][number];

const entry = (over: Partial<HistoryItemIn>): HistoryItemIn => ({
  id: 'h-x',
  fromStatus: null,
  toStatus: 'PENDING',
  actor: { id: 'u-ma', name: 'Marina Alves' },
  actorKind: 'USER',
  reason: null,
  occurredAt: '2026-12-16T21:02:00.000Z',
  ...over,
});

describe('toHistoryItems', () => {
  const created = entry({ id: 'h-1' });
  const confirmed = entry({
    id: 'h-2',
    fromStatus: 'PENDING',
    toStatus: 'CONFIRMED',
    actor: { id: 'u-pr', name: 'Paulo Reis' },
    occurredAt: '2026-12-16T21:40:00.000Z',
  });

  it('títulos do protótipo, quem fez e quando (dia e hora de São Paulo)', () => {
    const [last, first] = toHistoryItems([created, confirmed]);
    expect(first).toMatchObject({
      title: 'Reserva criada',
      transition: null,
      meta: 'Marina Alves, 16 dez às 18:02',
      tone: 'pending',
    });
    expect(last).toMatchObject({
      title: 'Confirmada',
      transition: 'de Pendente para Confirmada',
      meta: 'Paulo Reis, 16 dez às 18:40',
      tone: 'confirmed',
      reason: null,
    });
  });

  it('a mais recente em cima, como no protótipo, mesmo que a API mande em outra ordem', () => {
    const checkedIn = entry({
      id: 'h-3',
      fromStatus: 'CONFIRMED',
      toStatus: 'CHECKED_IN',
      occurredAt: '2026-12-17T17:12:00.000Z',
    });
    const titles = (list: HistoryItemIn[]) => toHistoryItems(list).map((item) => item.title);
    expect(titles([created, confirmed, checkedIn])).toEqual([
      'Check-in feito',
      'Confirmada',
      'Reserva criada',
    ]);
    expect(titles([checkedIn, created, confirmed])).toEqual([
      'Check-in feito',
      'Confirmada',
      'Reserva criada',
    ]);
  });

  it('empate de horário: a ordem do id decide, estável', () => {
    const a = entry({ id: 'h-a', occurredAt: '2026-12-16T21:02:00.000Z' });
    const b = entry({
      id: 'h-b',
      fromStatus: 'PENDING',
      toStatus: 'CONFIRMED',
      occurredAt: '2026-12-16T21:02:00.000Z',
    });
    expect(toHistoryItems([b, a]).map((i) => i.id)).toEqual(['h-b', 'h-a']);
  });

  it('"Sistema" quando actorKind=SYSTEM; motivo quando existe', () => {
    const [item] = toHistoryItems([
      entry({
        fromStatus: 'PENDING',
        toStatus: 'CANCELLED',
        actor: null,
        actorKind: 'SYSTEM',
        reason: 'Conflito: slot confirmado para APX-7C2D',
        occurredAt: '2026-12-17T00:15:00.000Z',
      }),
    ]);
    expect(item).toMatchObject({
      title: 'Cancelada',
      meta: 'Sistema, 16 dez às 21:15',
      reason: 'Motivo: Conflito: slot confirmado para APX-7C2D',
      tone: 'cancelled',
    });
  });

  it('demais títulos: concluída e cancelada por usuário', () => {
    const items = toHistoryItems([
      entry({ id: 'h-1', fromStatus: 'CHECKED_IN', toStatus: 'COMPLETED' }),
      entry({ id: 'h-2', fromStatus: 'PENDING', toStatus: 'CANCELLED', reason: 'Voo remarcado.' }),
    ]);
    expect(items.map((i) => i.title)).toEqual(['Cancelada', 'Atendimento concluído']);
    expect(items[0]!.reason).toBe('Motivo: Voo remarcado.');
  });

  it('ator de usuário apagado: "Usuário"', () => {
    expect(toHistoryItems([entry({ actor: null })])[0]!.meta).toBe('Usuário, 16 dez às 18:02');
  });
});

describe('toDetailView', () => {
  it('cartão e passageiro (Detail.dc.html e MobileDetail.dc.html)', () => {
    expect(toDetailView(RESERVATION)).toEqual({
      id: RESERVATION.id,
      code: 'APX-9F1A',
      status: 'PENDING',
      resourceName: 'Gate E2',
      resourceType: 'GATE',
      resourceLine: 'Gate, Terminal E',
      start: '14:30',
      end: '15:00',
      dateFull: 'Quinta, 17 de dezembro de 2026',
      dateCompact: 'Qui, 17 dez',
      people: { value: '3', of: 'de até 16' },
      passenger: {
        name: 'Beatriz Nogueira',
        document: '***.456.789-**',
        email: 'beatriz@nogueira.aero',
        aircraft: 'PR-BNG',
      },
      createdBy: 'Marina Alves',
      notes: 'Chegada prevista 14:15.',
    });
  });

  it('sem pessoas (hangar, serviço): "—"; sem matrícula ou observações: "—"', () => {
    const view = toDetailView({
      ...RESERVATION,
      partySize: null,
      notes: null,
      passenger: { ...RESERVATION.passenger, aircraftRegistration: null },
      resource: {
        ...RESERVATION.resource,
        type: 'HANGAR',
        capacity: null,
        capacityLabel: '1 aeronave',
      },
    });
    expect(view.people).toEqual({ value: '—', of: null });
    expect(view.passenger.aircraft).toBe('—');
    expect(view.notes).toBe('—');
    expect(view.resourceLine).toBe('Hangar, Terminal E');
  });

  it('pessoas sem capacidade no recurso: só o número', () => {
    const view = toDetailView({
      ...RESERVATION,
      resource: { ...RESERVATION.resource, capacity: null },
    });
    expect(view.people).toEqual({ value: '3', of: null });
  });
});

describe('faixa de ações e nota de leitura', () => {
  it('VIEWER: sem ações, com a nota de leitura do protótipo', () => {
    expect(showActionBar('VIEWER', 'PENDING')).toBe(false);
    expect(readOnlyNote('VIEWER', 'PENDING')).toBe(
      'Seu acesso é de leitura. Para confirmar, fazer check-in ou cancelar, fale com um agente do terminal.',
    );
  });

  it('concluída ou cancelada: sem ações, com a nota de imutável', () => {
    for (const status of ['COMPLETED', 'CANCELLED'] as const) {
      expect(showActionBar('AGENT', status)).toBe(false);
      expect(readOnlyNote('ADMIN', status)).toBe(
        'Reservas concluídas ou canceladas não podem mais ser alteradas.',
      );
    }
  });

  it('AGENT e ADMIN em reserva ativa: ações, sem nota', () => {
    for (const status of ['PENDING', 'CONFIRMED', 'CHECKED_IN'] as const) {
      expect(showActionBar('AGENT', status)).toBe(true);
      expect(readOnlyNote('ADMIN', status)).toBeNull();
    }
  });
});

describe('rejectedNotice', () => {
  it('aviso azul do protótipo, no plural e no singular; nada com zero', () => {
    expect(rejectedNotice('APX-9F1A', 2)).toBe(
      'Reserva APX-9F1A confirmada. 2 pedidos recusados por conflito de horário.',
    );
    expect(rejectedNotice('APX-9F1A', 1)).toBe(
      'Reserva APX-9F1A confirmada. 1 pedido recusado por conflito de horário.',
    );
    expect(rejectedNotice('APX-9F1A', 0)).toBeNull();
  });
});

describe('confirmedNotice (painel do admin, AdminSlots.dc.html:312)', () => {
  it('sempre diz o código; os recusados só quando há', () => {
    expect(confirmedNotice('APX-5K1M', 0)).toBe('Reserva APX-5K1M confirmada.');
    expect(confirmedNotice('APX-5K1M', 2)).toBe(
      'Reserva APX-5K1M confirmada. 2 pedidos recusados por conflito de horário.',
    );
  });
});

describe('cancelDialogCopy', () => {
  it('títulos por breakpoint e o texto com artigo do recurso', () => {
    expect(cancelDialogCopy(RESERVATION)).toEqual({
      title: 'Cancelar a reserva APX-9F1A?',
      titleMobile: 'Cancelar esta reserva?',
      body: 'O Gate E2 das 14:30 volta a ficar disponível e o passageiro principal recebe um e-mail. Uma reserva cancelada não pode ser reaberta.',
      bodyMobile:
        'O Gate E2 das 14:30 volta a ficar disponível. Uma reserva cancelada não pode ser reaberta.',
    });
    const lounge = cancelDialogCopy({
      ...RESERVATION,
      resource: { ...RESERVATION.resource, name: 'Sala VIP Aurora', type: 'VIP_LOUNGE' },
    });
    expect(lounge.bodyMobile).toBe(
      'A Sala VIP Aurora das 14:30 volta a ficar disponível. Uma reserva cancelada não pode ser reaberta.',
    );
  });
});

describe('readCancelReason', () => {
  const form = (reason?: string) => {
    const data = new FormData();
    if (reason !== undefined) data.set('reason', reason);
    return data;
  };

  it('opcional: vazio ou só espaços viram ausente', () => {
    expect(readCancelReason(form())).toEqual({ ok: true, body: {} });
    expect(readCancelReason(form('   '))).toEqual({ ok: true, body: {} });
  });

  it('apara as pontas', () => {
    expect(readCancelReason(form('  Voo remarcado.  '))).toEqual({
      ok: true,
      body: { reason: 'Voo remarcado.' },
    });
  });

  it('até 300 caracteres (a mensagem do contrato)', () => {
    expect(readCancelReason(form('a'.repeat(300))).ok).toBe(true);
    expect(readCancelReason(form('a'.repeat(301)))).toEqual({
      ok: false,
      error: 'O motivo pode ter no máximo 300 caracteres.',
    });
  });
});

describe('describeActionFailure', () => {
  it('401: login de sessão expirada', () => {
    expect(
      describeActionFailure({ status: 401, code: 'TOKEN_EXPIRED', message: 'Expirou.' }),
    ).toEqual({ kind: 'unauthenticated' });
  });

  it('409 SLOT_ALREADY_BOOKED: banner com a mensagem da API e a reserva relida', () => {
    expect(
      describeActionFailure({
        status: 409,
        code: 'SLOT_ALREADY_BOOKED',
        message: 'Este horário já tem uma reserva confirmada.',
      }),
    ).toEqual({
      kind: 'banner',
      refresh: true,
      banner: {
        tone: 'error',
        title: 'Este horário já tem uma reserva confirmada.',
        detail: 'A reserva abaixo já mostra a situação atual.',
      },
    });
  });

  it('422 de regra (janela de cancelamento, horário começado) também relê', () => {
    const failure = describeActionFailure({
      status: 422,
      code: 'CANCELLATION_WINDOW_CLOSED',
      message: 'Cancelamentos fecham 4 h antes do início.',
    });
    expect(failure).toMatchObject({ kind: 'banner', refresh: true });
  });

  it('403: banner com a mensagem da API, sem reler', () => {
    expect(
      describeActionFailure({
        status: 403,
        code: 'FORBIDDEN_ACTION',
        message: 'Seu papel não permite esta ação.',
      }),
    ).toEqual({
      kind: 'banner',
      refresh: false,
      banner: { tone: 'error', title: 'Seu papel não permite esta ação.' },
    });
  });

  it('rede ou 5xx: tente de novo, sem reler (a releitura falharia e derrubaria a tela)', () => {
    for (const error of [
      { status: 0, code: 'NETWORK_ERROR', message: 'x' },
      { status: 502, code: 'INTERNAL_ERROR', message: 'x' },
      { status: 200, code: 'INVALID_RESPONSE', message: 'x' },
    ]) {
      expect(describeActionFailure(error)).toEqual({
        kind: 'banner',
        refresh: false,
        banner: {
          tone: 'error',
          title: 'Não foi possível falar com o servidor.',
          detail: 'Tente de novo em alguns segundos.',
        },
      });
    }
  });
});
