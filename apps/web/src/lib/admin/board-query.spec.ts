import type { SlotBoardResponse } from '@apex/contracts';
import { describe, expect, it } from 'vitest';
import {
  boardHref,
  noteHref,
  rawHref,
  rawTimes,
  sameBoardHref,
  parseBoardNote,
  parseBoardQuery,
  reconcileSelection,
} from './board-query';

// 17/12/2026 14:52 em São Paulo
const now = new Date('2026-12-17T17:52:00Z');
const SLOT = '7d0c1f7e-4c2a-4b8e-9a51-2f0d3c4b5a61';
const RES = '0b6f2a8e-1d3c-4e5f-8a9b-0c1d2e3f4a5b';

describe('parseBoardQuery', () => {
  it('sem parâmetros: hoje em São Paulo e nenhuma seleção', () => {
    expect(parseBoardQuery({}, now)).toEqual({
      date: '2026-12-17',
      selection: { kind: 'none' },
      focusResourceId: null,
    });
  });

  it('hoje é o dia de São Paulo, não o UTC (23:30 de 17/12 em SP já é 18/12 em UTC)', () => {
    expect(parseBoardQuery({}, new Date('2026-12-18T02:30:00Z')).date).toBe('2026-12-17');
  });

  it.each(['abc', '2026-02-30', '2026-13-01', '17/12/2026', '', '9999-12-31', '1999-12-31'])(
    'date=%j vira hoje',
    (date) => {
      expect(parseBoardQuery({ date }, now).date).toBe('2026-12-17');
    },
  );

  it('date válida e slot UUID: seleção do slot', () => {
    expect(parseBoardQuery({ date: '2026-12-20', slot: SLOT }, now)).toEqual({
      date: '2026-12-20',
      selection: { kind: 'slot', slotId: SLOT },
      focusResourceId: null,
    });
  });

  it('slot que não é UUID vira none', () => {
    expect(parseBoardQuery({ slot: 's3' }, now).selection).toEqual({ kind: 'none' });
    expect(parseBoardQuery({ slot: "1' or 1=1" }, now).selection).toEqual({ kind: 'none' });
  });

  it('slot ganha de resource/start/end quando os dois vêm', () => {
    const q = parseBoardQuery({ slot: SLOT, resource: RES, start: '10:00', end: '11:00' }, now);
    expect(q.selection).toEqual({ kind: 'slot', slotId: SLOT });
  });

  it('resource + start + end: novo slot', () => {
    expect(parseBoardQuery({ resource: RES, start: '15:00', end: '17:00' }, now)).toEqual({
      date: '2026-12-17',
      selection: { kind: 'new', resourceId: RES, start: '15:00', end: '17:00' },
      focusResourceId: RES,
    });
  });

  it('start e end sem resource: novo slot sem recurso (o painel escolhe o primeiro)', () => {
    expect(parseBoardQuery({ start: '09:00', end: '10:00' }, now).selection).toEqual({
      kind: 'new',
      resourceId: null,
      start: '09:00',
      end: '10:00',
    });
  });

  it('a última célula vai até 23:59', () => {
    expect(parseBoardQuery({ resource: RES, start: '23:00', end: '23:59' }, now).selection).toEqual(
      { kind: 'new', resourceId: RES, start: '23:00', end: '23:59' },
    );
  });

  it.each([
    ['17:00', '15:00'],
    ['15:00', '15:00'],
  ])('start %s >= end %s vira none', (start, end) => {
    expect(parseBoardQuery({ resource: RES, start, end }, now).selection).toEqual({ kind: 'none' });
  });

  it.each([
    ['24:00', '24:30'],
    ['9:00', '10:00'],
    ['09:60', '10:00'],
    ['09:00', ''],
    ['abc', '10:00'],
  ])('horário inválido (%j, %j) vira none', (start, end) => {
    expect(parseBoardQuery({ resource: RES, start, end }, now).selection).toEqual({ kind: 'none' });
  });

  it('resource que não é UUID: nenhuma seleção nem foco', () => {
    expect(parseBoardQuery({ resource: 'h3', start: '10:00', end: '11:00' }, now)).toEqual({
      date: '2026-12-17',
      selection: { kind: 'none' },
      focusResourceId: null,
    });
  });

  it('resource sozinho é só o recurso em foco (os chips do celular)', () => {
    expect(parseBoardQuery({ resource: RES }, now)).toEqual({
      date: '2026-12-17',
      selection: { kind: 'none' },
      focusResourceId: RES,
    });
  });

  it('parâmetro repetido: vale o primeiro', () => {
    expect(parseBoardQuery({ date: ['2026-12-20', 'abc'], slot: [SLOT] }, now)).toMatchObject({
      date: '2026-12-20',
      selection: { kind: 'slot', slotId: SLOT },
    });
  });
});

const slot = (id: string) => ({
  id,
  startsAt: '2026-12-17T14:00:00.000Z',
  endsAt: '2026-12-17T15:00:00.000Z',
  status: 'FREE' as const,
  pendingCount: 0,
  reservationId: null,
  createdAt: '2026-12-10T12:12:00.000Z',
  createdBy: { id: 'u1', name: 'Paulo Reis' },
});

const board: SlotBoardResponse = {
  date: '2026-12-17',
  resources: [
    {
      resource: {
        id: RES,
        slug: 'hangar-3',
        name: 'Hangar 3',
        type: 'HANGAR',
        capacity: null,
        capacityLabel: '1 aeronave, até Global 7500',
        location: 'Pátio sul',
        description: '',
        amenities: [],
        coverImage: '',
        gallery: [],
      },
      slots: [slot(SLOT)],
    },
  ],
};

describe('reconcileSelection', () => {
  it('slot que está no board do dia continua selecionado', () => {
    const selection = { kind: 'slot', slotId: SLOT } as const;
    expect(reconcileSelection(selection, board)).toEqual(selection);
  });

  it('slot de outro dia (ou removido) vira none', () => {
    const other = '11111111-2222-4333-8444-555555555555';
    expect(reconcileSelection({ kind: 'slot', slotId: other }, board)).toEqual({ kind: 'none' });
  });

  it('novo slot num recurso que não está no board vira none', () => {
    const other = '11111111-2222-4333-8444-555555555555';
    const selection = { kind: 'new', resourceId: other, start: '10:00', end: '11:00' } as const;
    expect(reconcileSelection(selection, board)).toEqual({ kind: 'none' });
  });

  it('novo slot num recurso do board, ou sem recurso, continua', () => {
    const known = { kind: 'new', resourceId: RES, start: '10:00', end: '11:00' } as const;
    const unset = { kind: 'new', resourceId: null, start: '10:00', end: '11:00' } as const;
    expect(reconcileSelection(known, board)).toEqual(known);
    expect(reconcileSelection(unset, board)).toEqual(unset);
  });
});

describe('boardHref', () => {
  it('slot: data e slot', () => {
    expect(boardHref('2026-12-17', { kind: 'slot', slotId: SLOT })).toBe(
      `/admin/slots?date=2026-12-17&slot=${SLOT}`,
    );
  });

  it('novo: recurso, início e fim (com os dois-pontos legíveis)', () => {
    expect(
      boardHref('2026-12-17', { kind: 'new', resourceId: RES, start: '15:00', end: '16:00' }),
    ).toBe(`/admin/slots?date=2026-12-17&resource=${RES}&start=15:00&end=16:00`);
  });

  it('nenhuma seleção, com ou sem recurso em foco', () => {
    expect(boardHref('2026-12-17', { kind: 'none' })).toBe('/admin/slots?date=2026-12-17');
    expect(boardHref('2026-12-17', { kind: 'none' }, RES)).toBe(
      `/admin/slots?date=2026-12-17&resource=${RES}`,
    );
  });

  it('o que boardHref escreve, parseBoardQuery lê de volta', () => {
    const selection = { kind: 'new', resourceId: RES, start: '23:00', end: '23:59' } as const;
    const params = Object.fromEntries(
      new URL(boardHref('2026-12-18', selection), 'http://x').searchParams,
    );
    expect(parseBoardQuery(params, now)).toEqual({
      date: '2026-12-18',
      selection,
      focusResourceId: RES,
    });
  });
});

describe('parseBoardNote (aviso efêmero depois de uma mutação)', () => {
  const NEW = { kind: 'new', resourceId: RES, start: '14:00', end: '16:00' } as const;
  const SLOT_SEL = { kind: 'slot', slotId: SLOT } as const;

  it('note=removed só vale com o painel de novo slot', () => {
    expect(parseBoardNote({ note: 'removed' }, NEW)).toEqual({ kind: 'removed' });
    expect(parseBoardNote({ note: 'removed' }, SLOT_SEL)).toBeNull();
    expect(parseBoardNote({ note: 'removed' }, { kind: 'none' })).toBeNull();
  });

  it('note=confirmed só vale com um slot, com o nº de recusados (inválido vira 0)', () => {
    expect(parseBoardNote({ note: 'confirmed', rejected: '2' }, SLOT_SEL)).toEqual({
      kind: 'confirmed',
      rejected: 2,
    });
    expect(parseBoardNote({ note: 'confirmed' }, SLOT_SEL)).toEqual({
      kind: 'confirmed',
      rejected: 0,
    });
    for (const rejected of ['-1', 'abc', '1.5', '1000']) {
      expect(parseBoardNote({ note: 'confirmed', rejected }, SLOT_SEL)).toEqual({
        kind: 'confirmed',
        rejected: 0,
      });
    }
    expect(parseBoardNote({ note: 'confirmed' }, NEW)).toBeNull();
  });

  it('sem note ou note desconhecida: nada', () => {
    expect(parseBoardNote({}, NEW)).toBeNull();
    expect(parseBoardNote({ note: '<script>' }, SLOT_SEL)).toBeNull();
  });
});

describe('noteHref', () => {
  it('acrescenta o aviso ao endereço do estado', () => {
    const href = boardHref('2026-12-17', { kind: 'slot', slotId: SLOT });
    expect(noteHref(href, { kind: 'confirmed', rejected: 2 })).toBe(
      `${href}&note=confirmed&rejected=2`,
    );
    expect(noteHref(href, { kind: 'removed' })).toBe(`${href}&note=removed`);
  });
});

describe('sameBoardHref', () => {
  it('mesmo estado com outra ordem ou ":" codificado: igual', () => {
    expect(
      sameBoardHref(
        '/admin/slots?date=2026-12-17&resource=r&start=15:00&end=16:00',
        '/admin/slots?start=15%3A00&end=16%3A00&date=2026-12-17&resource=r',
      ),
    ).toBe(true);
  });

  it('com e sem o aviso, ou outro slot: diferente', () => {
    const href = boardHref('2026-12-17', { kind: 'slot', slotId: SLOT });
    expect(sameBoardHref(href, noteHref(href, { kind: 'removed' }))).toBe(false);
    expect(sameBoardHref(href, '/admin/slots?date=2026-12-17&slot=x')).toBe(false);
  });
});

describe('rawTimes', () => {
  it('o início e o fim como vieram, inclusive inválidos; ausentes viram null', () => {
    expect(rawTimes({ start: '17:00', end: '15:00' })).toEqual({ start: '17:00', end: '15:00' });
    expect(rawTimes({ start: ['09:00', 'x'] })).toEqual({ start: '09:00', end: null });
    expect(rawTimes({})).toEqual({ start: null, end: null });
  });
});

describe('rawHref', () => {
  it('o endereço como a página leu, com o aviso; o mesmo estado da action pelo sameBoardHref', () => {
    const href = rawHref({ date: '2026-12-17', slot: SLOT, note: 'confirmed', rejected: '2' });
    expect(
      sameBoardHref(
        href,
        noteHref(boardHref('2026-12-17', { kind: 'slot', slotId: SLOT }), {
          kind: 'confirmed',
          rejected: 2,
        }),
      ),
    ).toBe(true);
    expect(rawHref({})).toBe('/admin/slots');
  });
});
