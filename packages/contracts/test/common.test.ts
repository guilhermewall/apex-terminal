import { describe, expect, it } from 'vitest';
import {
  ErrorCode,
  errorResponseSchema,
  listReservationsQuery,
  listSlotsQuery,
  LOCAL_DATE_YEARS,
  localDate,
  paginated,
  paginationQuery,
  slotBoardQuery,
} from '../src';
import { z } from 'zod';

describe('paginationQuery', () => {
  it('aplica defaults page=1 pageSize=10 e recusa pageSize=51', () => {
    expect(paginationQuery.parse({})).toEqual({ page: 1, pageSize: 10 });
    expect(paginationQuery.parse({ page: '3', pageSize: '50' })).toEqual({ page: 3, pageSize: 50 });
    expect(paginationQuery.safeParse({ pageSize: '51' }).success).toBe(false);
    expect(paginationQuery.safeParse({ page: '0' }).success).toBe(false);
  });
});

describe('paginated', () => {
  it('descreve data e meta', () => {
    const schema = paginated(z.object({ id: z.string() }));
    const value = { data: [], meta: { page: 99, pageSize: 10, total: 3, totalPages: 1 } };
    expect(schema.parse(value)).toEqual(value);
  });
});

describe('listReservationsQuery', () => {
  it('estende a paginação com filtros opcionais', () => {
    expect(listReservationsQuery.parse({ status: 'PENDING', date: '2026-12-17' })).toMatchObject({
      page: 1,
      status: 'PENDING',
    });
    expect(listReservationsQuery.safeParse({ date: '17/12/2026' }).success).toBe(false);
  });
});

describe('ErrorCode', () => {
  it('mapeia cada chave para a string idêntica', () => {
    for (const [key, value] of Object.entries(ErrorCode)) expect(value).toBe(key);
    expect(ErrorCode.SLOT_OVERLAP).toBe('SLOT_OVERLAP');
    expect(Object.keys(ErrorCode)).toHaveLength(27);
  });
});

describe('localDate', () => {
  it('aceita datas reais, inclusive 29 de fevereiro em ano bissexto', () => {
    expect(localDate.safeParse('2026-12-17').success).toBe(true);
    expect(localDate.safeParse('2028-02-29').success).toBe(true);
  });

  it('recusa datas impossíveis com mensagem em pt-BR', () => {
    for (const value of ['2026-02-30', '2027-02-29', '2026-13-01', '2026-00-10', '2026-04-31']) {
      const result = localDate.safeParse(value);
      expect(result.success, value).toBe(false);
      if (!result.success) expect(result.error.issues[0]?.message).toBe('Informe uma data válida.');
    }
  });

  it('recusa formato fora de AAAA-MM-DD', () => {
    expect(localDate.safeParse('17/12/2026').success).toBe(false);
    expect(localDate.safeParse('2026-1-5').success).toBe(false);
  });

  it('só aceita anos de 2000 a 2099 (dia+1 de 9999-12-31 estoura o timestamp do Postgres)', () => {
    expect(LOCAL_DATE_YEARS).toEqual({ min: 2000, max: 2099 });
    for (const value of ['2000-01-01', '2099-12-31']) {
      expect(localDate.safeParse(value).success, value).toBe(true);
    }
    for (const value of ['1999-12-31', '2100-01-01', '9999-12-31']) {
      const result = localDate.safeParse(value);
      expect(result.success, value).toBe(false);
      if (!result.success) {
        expect(result.error.issues[0]?.message).toBe('Informe uma data entre 2000 e 2099.');
      }
    }
    expect(listSlotsQuery.safeParse({ date: '9999-12-31' }).success).toBe(false);
    expect(slotBoardQuery.safeParse({ date: '9999-12-31' }).success).toBe(false);
    expect(listReservationsQuery.safeParse({ date: '9999-12-31' }).success).toBe(false);
  });

  it('vale para os filtros de slots e do painel', () => {
    expect(listSlotsQuery.safeParse({ date: '2026-02-30' }).success).toBe(false);
    expect(slotBoardQuery.safeParse({ date: '2026-02-30' }).success).toBe(false);
    expect(listReservationsQuery.safeParse({ date: '2026-02-30' }).success).toBe(false);
  });
});

describe('errorResponseSchema', () => {
  it('aceita só códigos do catálogo em `code`', () => {
    const base = { statusCode: 409, message: 'x' };
    expect(errorResponseSchema.safeParse({ ...base, code: 'SLOT_ALREADY_BOOKED' }).success).toBe(
      true,
    );
    expect(errorResponseSchema.safeParse({ ...base, code: 'NAO_EXISTE' }).success).toBe(false);
  });
});
