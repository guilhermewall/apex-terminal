import { describe, expect, it } from 'vitest';
import { ErrorCode, listReservationsQuery, paginated, paginationQuery } from '../src';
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
    expect(Object.keys(ErrorCode)).toHaveLength(25);
  });
});
