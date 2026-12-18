import { describe, expect, it } from 'vitest';
import { validateProposal } from './board';
import { at, AURORA, board, H3, S_H3_FREE } from './board.fixtures';
import {
  FREE_TIME_MESSAGE,
  proposalMessage,
  readCreateSlot,
  readReservationTarget,
  readSlotTarget,
  REMOVE_BLOCKED,
  removedNotice,
} from './mutations';

const SLOT = 'b0000000-0000-4000-8000-000000000015';
const RESV = 'c0000000-0000-4000-8000-000000000001';

const form = (fields: Record<string, string>) => {
  const data = new FormData();
  for (const [k, v] of Object.entries(fields)) data.set(k, v);
  return data;
};

describe('proposalMessage (AdminSlots.dc.html:274; Mobile :228)', () => {
  it('válido: nenhuma mensagem', () => {
    expect(proposalMessage({ ok: true })).toBeNull();
  });

  it('fim antes do início: a frase literal do protótipo', () => {
    expect(proposalMessage(validateProposal(board, H3, '17:00', '15:00'))).toBe(
      'O fim precisa ser depois do início.',
    );
  });

  it('sobreposição: "O" para hangar, com o horário do slot em conflito', () => {
    expect(proposalMessage(validateProposal(board, H3, '15:00', '17:00'))).toBe(
      'O Hangar 3 já tem um slot das 14:00 às 16:00 que sobrepõe este horário.',
    );
  });

  it('sobreposição: "A" para a sala VIP', () => {
    expect(proposalMessage(validateProposal(board, AURORA, '15:30', '16:30'))).toBe(
      'A Sala VIP Aurora já tem um slot das 15:00 às 16:00 que sobrepõe este horário.',
    );
  });

  it('motivos sem frase no protótipo: textos curtos no mesmo tom', () => {
    expect(proposalMessage({ ok: false, reason: 'INVALID_TIME' })).toBe(
      'Preencha o início e o fim do horário.',
    );
    expect(proposalMessage({ ok: false, reason: 'UNKNOWN_RESOURCE' })).toBe(
      'Escolha um recurso da lista.',
    );
    expect(proposalMessage({ ok: false, reason: 'IN_PAST' })).toBe(
      'Este horário já passou. Escolha um início depois de agora.',
    );
  });

  it('"Horário livre neste recurso" (:140)', () => {
    expect(FREE_TIME_MESSAGE('15:00', '17:00')).toBe(
      'Horário livre neste recurso: 15:00 às 17:00.',
    );
  });
});

describe('textos da remoção (AdminSlots.dc.html:164, :328)', () => {
  it('nota verde: "da" para a sala, "do" para os demais', () => {
    expect(
      removedNotice({
        start: '13:00',
        end: '14:00',
        resourceName: 'Sala VIP Aurora',
        resourceType: 'VIP_LOUNGE',
      }),
    ).toBe('Slot das 13:00 às 14:00 removido da Sala VIP Aurora.');
    expect(
      removedNotice({
        start: '14:00',
        end: '16:00',
        resourceName: 'Hangar 3',
        resourceType: 'HANGAR',
      }),
    ).toBe('Slot das 14:00 às 16:00 removido do Hangar 3.');
  });

  it('falha com reservas ativas: o banner literal do tweak removerFalha', () => {
    expect(REMOVE_BLOCKED).toBe('Este slot tem reservas ativas e não pode ser removido.');
  });
});

describe('readCreateSlot (corpo de POST /slots)', () => {
  const valid = { date: '2026-12-17', resourceId: H3, start: '16:00', end: '23:59' };

  it('HH:MM de São Paulo vira ISO; 23:59 cai às 02:59Z do dia seguinte', () => {
    expect(readCreateSlot(form(valid))).toEqual({
      ok: true,
      date: '2026-12-17',
      selection: { kind: 'new', resourceId: H3, start: '16:00', end: '23:59' },
      body: {
        resourceId: H3,
        startsAt: at('16:00'),
        endsAt: '2026-12-18T02:59:00.000Z',
      },
    });
  });

  it('fim antes do início: a frase do protótipo', () => {
    expect(readCreateSlot(form({ ...valid, start: '17:00', end: '15:00' }))).toMatchObject({
      ok: false,
      message: 'O fim precisa ser depois do início.',
    });
  });

  it('horário vazio ou fora de HH:MM, recurso ou data inválidos', () => {
    expect(readCreateSlot(form({ ...valid, start: '' }))).toMatchObject({
      ok: false,
      message: 'Preencha o início e o fim do horário.',
    });
    expect(readCreateSlot(form({ ...valid, end: '24:00' }))).toMatchObject({ ok: false });
    expect(readCreateSlot(form({ ...valid, resourceId: 'h3' }))).toMatchObject({
      ok: false,
      message: 'Escolha um recurso da lista.',
    });
    expect(readCreateSlot(form({ ...valid, date: '2026-02-30' }))).toMatchObject({
      ok: false,
      message: 'Escolha uma data válida.',
    });
    expect(readCreateSlot(form({ ...valid, date: '1999-12-31' }))).toMatchObject({ ok: false });
  });
});

describe('readSlotTarget e readReservationTarget (campos escondidos dos botões)', () => {
  it('remover: slot, dia, recurso e horário do slot (para voltar ao novo slot)', () => {
    expect(
      readSlotTarget(
        form({ date: '2026-12-17', slotId: SLOT, resourceId: H3, start: '14:00', end: '16:00' }),
      ),
    ).toEqual({
      ok: true,
      date: '2026-12-17',
      slotId: SLOT,
      resourceId: H3,
      start: '14:00',
      end: '16:00',
    });
    expect(readSlotTarget(form({ date: '2026-12-17', slotId: 's15' }))).toMatchObject({
      ok: false,
    });
    expect(S_H3_FREE).toBe(SLOT);
  });

  it('reserva: dia, slot e reserva', () => {
    expect(
      readReservationTarget(form({ date: '2026-12-17', slotId: SLOT, reservationId: RESV })),
    ).toEqual({ ok: true, date: '2026-12-17', slotId: SLOT, reservationId: RESV });
    expect(
      readReservationTarget(form({ date: 'x', slotId: SLOT, reservationId: RESV })),
    ).toMatchObject({
      ok: false,
      message: 'Não encontramos este slot. Atualize o mapa e tente de novo.',
    });
  });
});
