import { describe, expect, it } from 'vitest';
import { cancelReservationBody, createReservationBody, createSlotBody } from '../src';

const passenger = {
  fullName: 'Maria Souza',
  document: '52998224725',
  email: 'maria@example.com',
};
const slotId = '0b4f3c1e-6a52-4f0e-9a3f-2f4f4e6f9a11';

describe('createReservationBody', () => {
  it('recusa partySize 0 e 51', () => {
    expect(createReservationBody.safeParse({ slotId, passenger, partySize: 0 }).success).toBe(
      false,
    );
    expect(createReservationBody.safeParse({ slotId, passenger, partySize: 51 }).success).toBe(
      false,
    );
  });

  it('aceita partySize entre 1 e 50 e omitido', () => {
    expect(createReservationBody.safeParse({ slotId, passenger, partySize: 1 }).success).toBe(true);
    expect(createReservationBody.safeParse({ slotId, passenger, partySize: 50 }).success).toBe(
      true,
    );
    expect(createReservationBody.safeParse({ slotId, passenger }).success).toBe(true);
  });
});

describe('createSlotBody', () => {
  it('recusa fim antes do início com o campo endsAt', () => {
    const result = createSlotBody.safeParse({
      resourceId: slotId,
      startsAt: '2026-12-17T14:00:00.000Z',
      endsAt: '2026-12-17T13:00:00.000Z',
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.path).toEqual(['endsAt']);
      expect(result.error.issues[0]?.message).toBe('O fim precisa ser depois do início.');
    }
  });

  it('aceita fim depois do início', () => {
    const result = createSlotBody.safeParse({
      resourceId: slotId,
      startsAt: '2026-12-17T13:00:00.000Z',
      endsAt: '2026-12-17T14:00:00.000Z',
    });
    expect(result.success).toBe(true);
  });
});

describe('cancelReservationBody', () => {
  it('aceita corpo vazio e normaliza o motivo: trim, e em branco vira ausente', () => {
    expect(cancelReservationBody.parse({})).toEqual({});
    expect(cancelReservationBody.parse({ reason: '  Passageiro desistiu  ' })).toEqual({
      reason: 'Passageiro desistiu',
    });
    expect(cancelReservationBody.parse({ reason: '   ' }).reason).toBeUndefined();
  });

  it('limita o motivo a 300 caracteres (já sem os espaços das pontas)', () => {
    expect(cancelReservationBody.safeParse({ reason: ` ${'x'.repeat(300)} ` }).success).toBe(true);
    expect(cancelReservationBody.safeParse({ reason: 'x'.repeat(301) }).success).toBe(false);
  });
});
