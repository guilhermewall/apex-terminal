import { describe, expect, it } from 'vitest';
import {
  boardPosition,
  buildBoardView,
  proposalOverlay,
  toProposalBoard,
  validateProposal,
} from './board';
import {
  at,
  AURORA,
  board,
  DAY,
  H3,
  S_CHECKIN,
  S_H3_FREE,
  S_LATE,
  S_PENDING,
} from './board.fixtures';

describe('boardPosition (eixo 06:00–24:00 de São Paulo)', () => {
  it('21:15–21:45', () => {
    const pos = boardPosition(at('21:15'), at('21:45'), DAY)!;
    expect(pos.leftPct).toBeCloseTo((15.25 / 18) * 100, 10);
    expect(pos.widthPct).toBeCloseTo((0.5 / 18) * 100, 10);
  });

  it('23:00 até 00:30 do dia seguinte é cortado em 100%', () => {
    const pos = boardPosition(at('23:00'), at('00:30', true), DAY)!;
    expect(pos.leftPct).toBeCloseTo((17 / 18) * 100, 10);
    expect(pos.leftPct + pos.widthPct).toBeCloseTo(100, 10);
  });

  it('05:00–07:00 começa em 0', () => {
    const pos = boardPosition(at('05:00'), at('07:00'), DAY)!;
    expect(pos.leftPct).toBe(0);
    expect(pos.widthPct).toBeCloseTo((1 / 18) * 100, 10);
  });

  it('00:30–05:00 fica fora do eixo: null', () => {
    expect(boardPosition(at('00:30'), at('05:00'), DAY)).toBeNull();
  });

  it('um slot inteiro no dia seguinte também fica fora', () => {
    expect(boardPosition(at('01:00', true), at('02:00', true), DAY)).toBeNull();
  });

  it('não depende do fuso da máquina (o instante é o mesmo, a leitura é em São Paulo)', () => {
    // 2026-12-17T12:00Z = 09:00 em SP
    const pos = boardPosition('2026-12-17T12:00:00.000Z', '2026-12-17T13:00:00.000Z', DAY)!;
    expect(pos.leftPct).toBeCloseTo((3 / 18) * 100, 10);
  });
});

describe('validateProposal', () => {
  it('horário livre no recurso: ok', () => {
    expect(validateProposal(board, H3, '16:00', '17:00')).toEqual({ ok: true });
  });

  it('janela semiaberta: terminar quando outro começa não sobrepõe', () => {
    expect(validateProposal(board, H3, '13:00', '14:00')).toEqual({ ok: true });
  });

  it('janela semiaberta: começar exatamente quando outro termina não sobrepõe', () => {
    // check-in do Hangar 3 vai até 13:00; o livre começa 14:00
    expect(validateProposal(board, H3, '13:00', '13:30')).toEqual({ ok: true });
    // o livre do Hangar 3 termina 16:00
    expect(validateProposal(board, H3, '16:00', '16:30')).toEqual({ ok: true });
  });

  it('fim antes ou igual ao início: END_NOT_AFTER_START', () => {
    expect(validateProposal(board, H3, '17:00', '15:00')).toEqual({
      ok: false,
      reason: 'END_NOT_AFTER_START',
    });
    expect(validateProposal(board, H3, '15:00', '15:00')).toMatchObject({
      reason: 'END_NOT_AFTER_START',
    });
  });

  it('horário mal formado (campo vazio do formulário): INVALID_TIME', () => {
    expect(validateProposal(board, H3, '', '17:00')).toEqual({ ok: false, reason: 'INVALID_TIME' });
    expect(validateProposal(board, H3, '15:00', '25:00')).toMatchObject({
      reason: 'INVALID_TIME',
    });
  });

  it('recurso fora do board: UNKNOWN_RESOURCE', () => {
    expect(validateProposal(board, 'x', '15:00', '16:00')).toEqual({
      ok: false,
      reason: 'UNKNOWN_RESOURCE',
    });
  });

  it('sobreposição: OVERLAP com o slot que conflita e o nome do recurso', () => {
    expect(validateProposal(board, H3, '15:00', '17:00')).toEqual({
      ok: false,
      reason: 'OVERLAP',
      resourceName: 'Hangar 3',
      resourceType: 'HANGAR',
      clash: { slotId: S_H3_FREE, start: '14:00', end: '16:00' },
    });
  });

  it('sobreposição com um slot que atravessa a meia-noite', () => {
    expect(validateProposal(board, H3, '23:30', '23:59')).toMatchObject({
      reason: 'OVERLAP',
      clash: { slotId: S_LATE, start: '23:00', end: '00:30' },
    });
  });

  it('só os slots do mesmo recurso contam', () => {
    expect(validateProposal(board, AURORA, '11:00', '12:00')).toEqual({ ok: true });
  });

  it('com `now`: começar agora ou antes é IN_PAST (a API recusaria com SLOT_IN_PAST)', () => {
    const now = new Date(at('14:52'));
    expect(validateProposal(board, H3, '14:00', '14:30', now)).toEqual({
      ok: false,
      reason: 'IN_PAST',
    });
    expect(validateProposal(board, H3, '16:00', '17:00', now)).toEqual({ ok: true });
    // começar exatamente agora também é passado (a API exige startsAt > now)
    expect(validateProposal(board, H3, '17:00', '17:30', new Date(at('17:00')))).toEqual({
      ok: false,
      reason: 'IN_PAST',
    });
    // um minuto depois de agora já vale
    expect(validateProposal(board, H3, '17:01', '17:30', new Date(at('17:00')))).toEqual({
      ok: true,
    });
    // Outro dia, depois: tudo no futuro.
    expect(validateProposal({ ...board, date: '2026-12-18' }, H3, '06:00', '07:00', now)).toEqual({
      ok: true,
    });
  });
});

describe('buildBoardView', () => {
  it('uma trilha por recurso, com as 18 células de hora', () => {
    const view = buildBoardView(board, { kind: 'none' });
    expect(view.tracks.map((t) => t.name)).toEqual(['Sala VIP Aurora', 'Hangar 3']);
    const cells = view.tracks[1]!.cells;
    expect(cells).toHaveLength(18);
    expect(cells[0]).toMatchObject({
      aria: 'Novo slot em Hangar 3 às 06:00',
      href: `/admin/slots?date=${DAY}&resource=${H3}&start=06:00&end=07:00`,
    });
    expect(cells[17]).toMatchObject({
      aria: 'Novo slot em Hangar 3 às 23:00',
      href: `/admin/slots?date=${DAY}&resource=${H3}&start=23:00&end=23:59`,
    });
    // fio da grade mais forte a cada 3 h (a borda direita da 3ª, 6ª, ... célula)
    expect(cells.map((c) => c.strongLine)).toEqual(
      Array.from({ length: 18 }, (_, i) => i % 3 === 2),
    );
  });

  it('aria do bloco como no protótipo, sem o código (o board não traz o código da reserva)', () => {
    const view = buildBoardView(board, { kind: 'none' });
    const [checkin] = view.tracks[1]!.blocks;
    expect(checkin).toMatchObject({
      aria: 'Hangar 3, 11:00 às 13:00, check-in feito',
      label: '',
      status: 'CHECKED_IN',
      selected: false,
      href: `/admin/slots?date=${DAY}&slot=${S_CHECKIN}`,
    });
  });

  it('pendente: o número de pedidos é o rótulo do bloco e entra no aria', () => {
    const view = buildBoardView(board, { kind: 'none' });
    const pending = view.tracks[0]!.blocks.find((b) => b.id === S_PENDING)!;
    expect(pending.label).toBe('3');
    expect(pending.aria).toBe('Sala VIP Aurora, 15:00 às 16:00, pendente, 3 pedidos');
    const late = view.tracks[1]!.blocks.find((b) => b.id === S_LATE)!;
    expect(late.aria).toBe('Hangar 3, 23:00 às 00:30, pendente, 1 pedido');
    expect(late.leftPct + late.widthPct).toBeCloseTo(100, 10);
  });

  it('o bloco selecionado fica marcado e o recurso dele vira o foco da lista', () => {
    const view = buildBoardView(board, { kind: 'slot', slotId: S_H3_FREE });
    expect(view.tracks[1]!.blocks.find((b) => b.id === S_H3_FREE)!.selected).toBe(true);
    expect(view.tracks.map((t) => t.focused)).toEqual([false, true]);
    expect(view.focus!.name).toBe('Hangar 3');
    expect(view.focus!.items.map((i) => [i.start, i.end, i.selected])).toEqual([
      ['11:00', '13:00', false],
      ['14:00', '16:00', true],
      ['23:00', '00:30', false],
    ]);
  });

  it('lista do recurso em foco com os textos do protótipo', () => {
    const view = buildBoardView(board, { kind: 'none' });
    expect(view.focus!.name).toBe('Sala VIP Aurora');
    expect(view.focus!.items).toEqual([
      expect.objectContaining({
        state: 'Concluída',
        mobileSub: null,
        verAria: 'Ver slot das 09:00 às 10:00',
        aria: 'Sala VIP Aurora, 09:00 às 10:00, concluída',
      }),
      expect.objectContaining({ state: 'Livre', mobileSub: 'Sem pedidos' }),
      expect.objectContaining({
        state: 'Pendente, 3 pedidos',
        mobileSub: '3 pedidos disputando',
        href: `/admin/slots?date=${DAY}&slot=${S_PENDING}`,
      }),
    ]);
  });

  it('sem seleção: foco no recurso pedido na URL (chip do celular), senão no primeiro', () => {
    expect(buildBoardView(board, { kind: 'none' }).focus!.resourceId).toBe(AURORA);
    expect(buildBoardView(board, { kind: 'none' }, { focusResourceId: H3 }).focus!.resourceId).toBe(
      H3,
    );
    // Um foco que o board não tem cai no primeiro.
    expect(
      buildBoardView(board, { kind: 'none' }, { focusResourceId: 'x' }).focus!.resourceId,
    ).toBe(AURORA);
  });

  it('chips do celular: um por recurso, o em foco pressionado, sem seleção', () => {
    const view = buildBoardView(board, { kind: 'slot', slotId: S_PENDING });
    expect(view.chips).toEqual([
      {
        resourceId: AURORA,
        name: 'Sala VIP Aurora',
        on: true,
        href: `/admin/slots?date=${DAY}&resource=${AURORA}`,
      },
      {
        resourceId: H3,
        name: 'Hangar 3',
        on: false,
        href: `/admin/slots?date=${DAY}&resource=${H3}`,
      },
    ]);
  });

  it('novo slot: o recurso da proposta vira o foco da lista (o nulo é o primeiro)', () => {
    const at16 = { kind: 'new', start: '16:00', end: '18:00' } as const;
    expect(buildBoardView(board, { ...at16, resourceId: H3 }).focus!.resourceId).toBe(H3);
    expect(buildBoardView(board, { ...at16, resourceId: null }).focus!.resourceId).toBe(AURORA);
  });

  it('leva o recorte do board para o navegador: só recurso e janelas dos slots', () => {
    const view = buildBoardView(board, { kind: 'none' });
    expect(view.proposalBoard).toEqual(toProposalBoard(board));
    expect(view.proposalBoard.resources[1]!.resource).toEqual({
      id: H3,
      name: 'Hangar 3',
      type: 'HANGAR',
    });
    expect(view.proposalBoard.resources[1]!.slots[0]).toEqual({
      id: S_CHECKIN,
      startsAt: at('11:00'),
      endsAt: at('13:00'),
    });
  });

  it('o celular abre o novo slot no recurso em foco, na primeira hora livre (futura, com now)', () => {
    expect(buildBoardView(board, { kind: 'none' }).focus!.newHref).toBe(
      `/admin/slots?date=${DAY}&resource=${AURORA}&start=06:00&end=07:00`,
    );
    const view = buildBoardView(
      board,
      { kind: 'none' },
      { focusResourceId: H3, now: new Date(at('10:20')) },
    );
    // 11:00–13:00 ocupado; 13:00 é a primeira hora cheia livre depois de agora
    expect(view.focus!.newHref).toBe(
      `/admin/slots?date=${DAY}&resource=${H3}&start=13:00&end=14:00`,
    );
  });

  it('board sem recursos: sem trilhas nem foco', () => {
    const view = buildBoardView({ date: DAY, resources: [] }, { kind: 'none' });
    expect(view.tracks).toEqual([]);
    expect(view.focus).toBeNull();
  });

  it('dia curto do título da lista ("17 dez") e data do board', () => {
    const view = buildBoardView(board, { kind: 'none' });
    expect(view.date).toBe(DAY);
    expect(view.dayShort).toBe('17 dez');
  });
});

describe('proposalOverlay (proposta tracejada do mapa, AdminSlots.dc.html:290-291)', () => {
  it('sem seleção de novo slot: nada', () => {
    expect(proposalOverlay(board, { kind: 'none' })).toBeNull();
    expect(proposalOverlay(board, { kind: 'slot', slotId: S_PENDING })).toBeNull();
  });

  it('novo slot válido: proposta verde na trilha do recurso, sem conflito', () => {
    const overlay = proposalOverlay(board, {
      kind: 'new',
      resourceId: H3,
      start: '16:00',
      end: '18:00',
    })!;
    expect(overlay.resourceId).toBe(H3);
    expect(overlay.clash).toBeNull();
    expect(overlay.proposal).toMatchObject({
      valid: true,
      aria: 'Novo slot proposto, 16:00 às 18:00',
    });
    expect(overlay.proposal!.leftPct).toBeCloseTo((10 / 18) * 100, 10);
    expect(overlay.proposal!.widthPct).toBeCloseTo((2 / 18) * 100, 10);
  });

  it('novo slot que sobrepõe: proposta vermelha e a posição do slot em conflito', () => {
    const overlay = proposalOverlay(board, {
      kind: 'new',
      resourceId: H3,
      start: '15:00',
      end: '17:00',
    })!;
    expect(overlay.proposal!.valid).toBe(false);
    expect(overlay.clash!.slotId).toBe(S_H3_FREE);
    expect(overlay.clash!.leftPct).toBeCloseTo((8 / 18) * 100, 10);
    expect(overlay.clash!.widthPct).toBeCloseTo((2 / 18) * 100, 10);
  });

  it('novo slot no passado (com now): proposta vermelha', () => {
    const overlay = proposalOverlay(
      board,
      { kind: 'new', resourceId: H3, start: '07:00', end: '08:00' },
      new Date(at('14:52')),
    )!;
    expect(overlay.proposal!.valid).toBe(false);
    expect(overlay.clash).toBeNull();
  });

  it('fim antes do início ou horário vazio: sem largura para desenhar', () => {
    const sel = { kind: 'new', resourceId: H3 } as const;
    expect(proposalOverlay(board, { ...sel, start: '17:00', end: '15:00' })!.proposal).toBeNull();
    expect(proposalOverlay(board, { ...sel, start: '', end: '15:00' })!.proposal).toBeNull();
  });

  it('recurso nulo: o primeiro do board; recurso fora do board: nada', () => {
    const sel = { kind: 'new', start: '10:00', end: '11:00' } as const;
    expect(proposalOverlay(board, { ...sel, resourceId: null })!.resourceId).toBe(AURORA);
    expect(proposalOverlay(board, { ...sel, resourceId: 'x' })).toBeNull();
  });

  it('funciona com o recorte do navegador', () => {
    const overlay = proposalOverlay(toProposalBoard(board), {
      kind: 'new',
      resourceId: H3,
      start: '15:00',
      end: '17:00',
    })!;
    expect(overlay.clash!.slotId).toBe(S_H3_FREE);
  });
});
