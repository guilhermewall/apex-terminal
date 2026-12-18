import { describe, expect, it } from 'vitest';
import { saoPauloToday } from '@/lib/format/datetime';
import {
  addDays,
  clampPage,
  invalidParamsFallback,
  listHref,
  pageItems,
  parseListParams,
  patchListSearch,
  weekOf,
} from './list-query';

const TODAY = '2026-12-17';

describe('parseListParams', () => {
  it('página absurda (além de 10.000) cai na página 1; 10.000 ainda vale', () => {
    expect(parseListParams({ page: '10001' }, TODAY).page).toBe(1);
    expect(parseListParams({ page: '999999999999999' }, TODAY).page).toBe(1);
    expect(parseListParams({ page: '10000' }, TODAY).page).toBe(10_000);
  });

  it('sem parâmetros: hoje em São Paulo, todas as situações, página 1', () => {
    expect(parseListParams({}, TODAY)).toEqual({ date: TODAY, page: 1 });
  });

  it('lê status, data e página válidos', () => {
    expect(parseListParams({ status: 'PENDING', date: '2026-12-20', page: '3' }, TODAY)).toEqual({
      status: 'PENDING',
      date: '2026-12-20',
      page: 3,
    });
  });

  it('valores inválidos caem no padrão em silêncio, campo a campo', () => {
    expect(parseListParams({ status: 'BOGUS', date: '2026-02-30', page: 'abc' }, TODAY)).toEqual({
      date: TODAY,
      page: 1,
    });
    expect(parseListParams({ status: 'pending', page: '0' }, TODAY)).toEqual({
      date: TODAY,
      page: 1,
    });
    expect(parseListParams({ page: '-2' }, TODAY)).toEqual({ date: TODAY, page: 1 });
    expect(parseListParams({ page: '1.5' }, TODAY)).toEqual({ date: TODAY, page: 1 });
    // Um inválido não derruba os válidos ao lado.
    expect(parseListParams({ status: 'CONFIRMED', date: '17/12/2026' }, TODAY)).toEqual({
      status: 'CONFIRMED',
      date: TODAY,
      page: 1,
    });
  });

  it('parâmetro repetido: vale o primeiro', () => {
    expect(parseListParams({ status: ['CANCELLED', 'PENDING'], page: ['2', '9'] }, TODAY)).toEqual({
      status: 'CANCELLED',
      date: TODAY,
      page: 2,
    });
  });

  it('página absurda não vira número inseguro', () => {
    expect(parseListParams({ page: '99999999999999999999' }, TODAY).page).toBe(1);
  });

  it('ignora slotId, pageSize e parâmetros desconhecidos', () => {
    expect(parseListParams({ pageSize: '50', slotId: 'x', foo: 'bar' }, TODAY)).toEqual({
      date: TODAY,
      page: 1,
    });
  });
});

describe('patchListSearch', () => {
  it('trocar o status grava o status e volta para a página 1', () => {
    const next = patchListSearch(new URLSearchParams('date=2026-12-20&page=3'), {
      status: 'PENDING',
    });
    expect(next.get('status')).toBe('PENDING');
    expect(next.get('date')).toBe('2026-12-20');
    expect(next.has('page')).toBe(false);
  });

  it('limpar o status remove o parâmetro', () => {
    const next = patchListSearch(new URLSearchParams('status=PENDING&page=2'), { status: null });
    expect(next.toString()).toBe('');
  });

  it('trocar a data volta para a página 1; limpar a data remove o parâmetro', () => {
    expect(
      patchListSearch(new URLSearchParams('status=PENDING&page=2'), {
        date: '2026-12-18',
      }).toString(),
    ).toBe('status=PENDING&date=2026-12-18');
    expect(patchListSearch(new URLSearchParams('date=2026-12-18'), { date: null }).toString()).toBe(
      '',
    );
  });

  it('mudar de página mantém os filtros; página 1 sai da URL', () => {
    expect(patchListSearch(new URLSearchParams('status=PENDING'), { page: 2 }).toString()).toBe(
      'status=PENDING&page=2',
    );
    expect(patchListSearch(new URLSearchParams('page=4'), { page: 1 }).toString()).toBe('');
  });

  it('não altera o objeto recebido', () => {
    const current = new URLSearchParams('page=2');
    patchListSearch(current, { status: 'PENDING' });
    expect(current.toString()).toBe('page=2');
  });
});

describe('listHref', () => {
  it('ida e volta: o que se serializa é o que se lê', () => {
    const state = { status: 'CHECKED_IN' as const, date: '2026-12-19', page: 2 };
    const href = listHref(state);
    expect(href).toBe('/reservations?status=CHECKED_IN&date=2026-12-19&page=2');
    const params = Object.fromEntries(new URL(href, 'http://x').searchParams);
    expect(parseListParams(params, TODAY)).toEqual(state);
  });

  it('omite a página 1 e o status ausente', () => {
    expect(listHref({ date: '2026-12-19', page: 1 })).toBe('/reservations?date=2026-12-19');
  });
});

describe('clampPage', () => {
  it('dentro dos limites: nada a corrigir', () => {
    expect(clampPage(1, 0)).toBeNull();
    expect(clampPage(1, 1)).toBeNull();
    expect(clampPage(3, 4)).toBeNull();
  });

  it('além da última página: vai para a última', () => {
    expect(clampPage(9, 4)).toBe(4);
  });

  it('lista vazia: qualquer página além da 1 volta para a 1', () => {
    expect(clampPage(5, 0)).toBe(1);
  });
});

describe('pageItems', () => {
  it('até 7 páginas: todas', () => {
    expect(pageItems(1, 4)).toEqual([1, 2, 3, 4]);
    expect(pageItems(4, 7)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it('muitas páginas: primeira, vizinhas da atual, última, com reticências', () => {
    expect(pageItems(1, 20)).toEqual([1, 2, 3, 4, 5, 'gap', 20]);
    expect(pageItems(10, 20)).toEqual([1, 'gap', 9, 10, 11, 'gap', 20]);
    expect(pageItems(20, 20)).toEqual([1, 'gap', 16, 17, 18, 19, 20]);
  });
});

describe('dias (calendário, sem fuso)', () => {
  it('addDays atravessa mês e ano', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28');
    expect(addDays('2026-12-17', 0)).toBe('2026-12-17');
  });

  it('weekOf: a semana de segunda a domingo que contém o dia', () => {
    expect(weekOf('2026-12-17')).toEqual([
      '2026-12-14',
      '2026-12-15',
      '2026-12-16',
      '2026-12-17',
      '2026-12-18',
      '2026-12-19',
      '2026-12-20',
    ]);
    // Domingo pertence à semana que começou na segunda anterior.
    expect(weekOf('2026-12-20')[0]).toBe('2026-12-14');
    // Segunda começa a própria semana.
    expect(weekOf('2026-12-21')[0]).toBe('2026-12-21');
  });

  it('perto da meia-noite: a semana é a do dia de São Paulo, não a do UTC', () => {
    // 21/12 02:30Z ainda é domingo, 20/12, 23:30 em São Paulo: semana de 14 a 20.
    const sunday = saoPauloToday(new Date('2026-12-21T02:30:00Z'));
    expect(sunday).toBe('2026-12-20');
    expect(weekOf(sunday)[0]).toBe('2026-12-14');
    // 03:00Z é meia-noite em São Paulo: segunda, nova semana.
    expect(weekOf(saoPauloToday(new Date('2026-12-21T03:00:00Z')))[0]).toBe('2026-12-21');
  });
});

describe('invalidParamsFallback', () => {
  it('a API recusou os filtros: volta para a listagem padrão', () => {
    expect(invalidParamsFallback({ status: 'PENDING', date: '2026-12-20', page: 3 }, TODAY)).toBe(
      '/reservations',
    );
    expect(invalidParamsFallback({ date: '2026-12-20', page: 1 }, TODAY)).toBe('/reservations');
  });

  it('já está no padrão: não há para onde ir (evita laço de redirect)', () => {
    expect(invalidParamsFallback({ date: TODAY, page: 1 }, TODAY)).toBeNull();
  });
});
